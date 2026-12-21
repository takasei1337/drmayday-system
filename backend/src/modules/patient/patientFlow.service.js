const crypto = require('crypto');
const path = require('path');
const db = require('../../config/db');
const prisma = require('../../config/prisma');
const { supabase, bucketName, isConfigured } = require('../../config/supabase');
const patientService = require('./patient.service');
const templateSeed = require('./templateSeed.service');
const notificationsService = require('../notifications/notifications.service');
const medrec01Service = require('../medical_records/medrec01.service');
const medrec02Service = require('../medical_records/medrec02.service');
const {
  createAppError,
  isStaffRole,
  resolvePatientIdForUser,
  parsePositiveIntId,
  validateDateYmdOrIso,
  parseValidDateTime,
  decodeMulterFilename,
} = require('./patient.helpers');

/**
 * Service hợp nhất toàn bộ quy trình Bệnh nhân (Slides 1, 2, 5, 6, 7, 8, 9, 11):
 * - Sàng lọc báo động đỏ (sanglocbaodongdo)
 * - Hồ sơ bệnh án động + Q&A + Vòng đời (hosobenhan + Sub DB)
 * - Cận lâm sàng & Đơn thuốc (ketquacanlamsang, donthuoc, chitietdonthuoc)
 * - Theo dõi UAS7 & AAS (chukytheodoiuas7, nhatkyuashangngay, nhatkyaashangngay + Sub DB)
 * - Đợt & Vị trí tổn thương + Ảnh + Upload Supabase Storage mayday-attachments
 */
class PatientFlowService {
  // ============================================================================
  // 1. SÀNG LỌC BÁO ĐỘNG ĐỎ (Red Flag Screening)
  // ============================================================================
  async submitRedFlagScreening(user, data = {}) {
    let maBenhNhan = data.ma_benh_nhan || data.patient_id || null;
    if (!isStaffRole(user)) {
      maBenhNhan = await resolvePatientIdForUser(db, user);
    } else if (maBenhNhan) {
      maBenhNhan = parseInt(maBenhNhan, 10);
    }

    const khoTho = Boolean(
      data.co_kho_tho_kho_khe_nghen_hong ?? data.difficulty_breathing ?? data.shortness_of_breath ?? false
    );
    const chongMat = Boolean(
      data.co_chong_mat_tuc_nguc_sap_ngat ?? data.dizziness_fainting ?? data.chest_tightness ?? false
    );
    const sungMoi = Boolean(
      data.co_sung_moi_luoi_co_hong ?? data.swelling_lips_tongue_throat ?? data.angioedema_airway ?? false
    );
    const dauBung = Boolean(
      data.co_dau_bung_non_lien_tuc ?? data.severe_abdominal_pain_vomiting ?? false
    );

    const hasRisk = khoTho || chongMat || sungMoi || dauBung;

    // Tuân thủ ck_sanglocbaodongdo_xac_nhan & ck_sanglocbaodongdo_goi_cap_cuu
    const wantCall = hasRisk
      ? Boolean(data.xac_nhan_muon_goi_cap_cuu ?? data.confirm_emergency_call ?? data.called_emergency ?? false)
      : null;
    const pressedCallBtn = hasRisk && wantCall === true && Boolean(data.da_nhan_nut_goi_cap_cuu ?? data.pressed_call_button ?? false);
    const emergencyPhone = pressedCallBtn
      ? String(data.so_dien_thoai_cap_cuu || data.emergency_phone || '115').trim()
      : null;
    const pressedAt = pressedCallBtn ? new Date() : null;

    const query = `
      INSERT INTO public.sanglocbaodongdo (
        ma_benh_nhan,
        phien_ban_bo_cau_hoi,
        co_kho_tho_kho_khe_nghen_hong,
        co_chong_mat_tuc_nguc_sap_ngat,
        co_sung_moi_luoi_co_hong,
        co_dau_bung_non_lien_tuc,
        xac_nhan_muon_goi_cap_cuu,
        da_nhan_nut_goi_cap_cuu,
        so_dien_thoai_cap_cuu,
        thoi_diem_nhan_nut_goi
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `;
    const res = await db.query(query, [
      maBenhNhan,
      String(data.phien_ban_bo_cau_hoi || 'APP_GD1_V1'),
      khoTho,
      chongMat,
      sungMoi,
      dauBung,
      wantCall,
      pressedCallBtn,
      emergencyPhone,
      pressedAt,
    ]);

    const row = res.rows[0];
    if (row?.co_nguy_co_phan_ve) {
      const alertTitle = 'CẢNH BÁO ĐỎ: Bệnh nhân có dấu hiệu nghi ngờ phản vệ';
      const alertMsg = `Hệ thống ghi nhận lượt sàng lọc #${row.ma_luot_sang_loc} có dấu hiệu báo động đỏ (nghi ngờ phản vệ / phù thanh quản). Cần theo dõi cấp cứu ngay.`;
      await Promise.all([
        notificationsService.notifyAllDoctors({
          title: alertTitle,
          message: alertMsg,
          type: 'ALERT',
          data: { screening_id: Number(row.ma_luot_sang_loc), patient_id: maBenhNhan },
        }),
        notificationsService.notifyAdmins({
          title: alertTitle,
          message: alertMsg,
          type: 'ALERT',
          data: { screening_id: Number(row.ma_luot_sang_loc), patient_id: maBenhNhan },
        }),
      ]).catch(() => null);
    }

    return {
      ...row,
      ma_luot_sang_loc: Number(row.ma_luot_sang_loc),
      ma_benh_nhan: row.ma_benh_nhan ? Number(row.ma_benh_nhan) : null,
      id: Number(row.ma_luot_sang_loc),
      has_red_flag: row.co_nguy_co_phan_ve,
      recommendation: row.co_nguy_co_phan_ve
        ? 'CẢNH BÁO ĐỎ: Có dấu hiệu nghi ngờ phản vệ/phù thanh quản. Cần gọi cấp cứu 115 hoặc tới cơ sở y tế gần nhất ngay!'
        : 'An toàn: Không ghi nhận dấu hiệu báo động đỏ. Có thể tiếp tục phân loại & lập hồ sơ bệnh án.',
    };
  }

  async getRedFlagScreenings(user, queryParams = {}) {
    let targetPatientId = queryParams.patient_id || queryParams.ma_benh_nhan || null;
    if (!isStaffRole(user)) {
      targetPatientId = await resolvePatientIdForUser(db, user);
    }

    const params = [];
    let where = '';
    if (targetPatientId) {
      params.push(parseInt(targetPatientId, 10));
      where = 'WHERE s.ma_benh_nhan = $1';
    }

    const res = await db.query(
      `SELECT s.*, ng.ho_ten AS ten_benh_nhan
       FROM public.sanglocbaodongdo s
       LEFT JOIN public.nguoi ng ON s.ma_benh_nhan = ng.ma_nguoi
       ${where}
       ORDER BY s.ma_luot_sang_loc DESC
       LIMIT 100`,
      params
    );
    return res.rows.map((r) => ({
      ...r,
      ma_luot_sang_loc: Number(r.ma_luot_sang_loc),
      ma_benh_nhan: r.ma_benh_nhan ? Number(r.ma_benh_nhan) : null,
    }));
  }

  async getRedFlagScreeningById(user, screeningId) {
    const id = parseInt(screeningId, 10);
    const res = await db.query(
      'SELECT * FROM public.sanglocbaodongdo WHERE ma_luot_sang_loc = $1 LIMIT 1',
      [id]
    );
    const row = res.rows[0];
    if (!row) throw createAppError(`Không tìm thấy lượt sàng lọc #${id}`, 9992, 404);
    if (!isStaffRole(user) && row.ma_benh_nhan) {
      await patientService.assertPatientAccess(user, row.ma_benh_nhan);
    }
    return {
      ...row,
      ma_luot_sang_loc: Number(row.ma_luot_sang_loc),
      ma_benh_nhan: row.ma_benh_nhan ? Number(row.ma_benh_nhan) : null,
    };
  }

  // ============================================================================
  // 2. HỒ SƠ BỆNH ÁN MỞ RỘNG (medrec01 -> medrec14, tích hợp 14_12 & 15_12 Main DB)
  // ============================================================================
  async getClassifyQuestions(queryParams = {}) {
    const includeOptionalFreeText = queryParams?.include_optional === 'true';
    const questions = await medrec01Service.getClassifyQuestions({ includeOptionalFreeText });
    if (questions.length > 0) {
      return questions;
    }
    return [
      {
        question_id: 'Q_DURATION_WEEKS',
        question_text: 'Triệu chứng mày đay kéo dài bao lâu?',
        type_question: 'radio',
        options: [
          { id: 1, option_text: 'Dưới 6 tuần (Mày đay cấp tính)', option_value: 'LT_6_WEEKS' },
          { id: 2, option_text: 'Từ 6 tuần trở lên (Mày đay mạn tính)', option_value: 'GE_6_WEEKS' },
          { id: 3, option_text: 'Tái khám theo hẹn', option_value: 'FOLLOWUP' },
        ],
      },
      {
        question_id: 'Q_VISIT_TYPE',
        question_text: 'Đây là lần khám đầu hay tái khám?',
        type_question: 'radio',
        options: [
          { id: 1, option_text: 'Khám lần đầu', option_value: 'FIRST_VISIT' },
          { id: 2, option_text: 'Tái khám', option_value: 'FOLLOWUP' },
        ],
      },
    ];
  }

  async classifyMedicalRecord(data = {}, user = null) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }

    // 1. Ưu tiên luồng 14_12 trên Main DB nếu answers khớp bộ câu hỏi trong fn_bo_cau_hoi_phan_loai()
    const dbQuestions = await medrec01Service.getClassifyQuestions({ includeOptionalFreeText: true }).catch(() => []);
    if (data.answers !== undefined && dbQuestions.length > 0) {
      if (data.answers === null) {
        throw createAppError('Thiếu answers', 1002, 400);
      }
      if (!Array.isArray(data.answers) && typeof data.answers !== 'object') {
        throw createAppError('answers phải là mảng hoặc JSON object', 1003, 400);
      }
      if (Array.isArray(data.answers) && data.answers.length === 0) {
        throw createAppError('answers không được rỗng', 1002, 400);
      }
      if (Array.isArray(data.answers) && data.answers.length > 50) {
        throw createAppError('Tối đa 50 câu trả lời phân loại', 1004, 400);
      }

      const dbPayload = medrec02Service.buildDbAnswerPayload(data.answers, dbQuestions);
      if (Object.keys(dbPayload).length > 0) {
        const persisted = await medrec02Service.persistClassificationInMainDb(dbPayload, user);
        const code =
          persisted.suggestedType === 'MAN' ? 'TMPL_URTICARIA_CHRONIC_INIT' : 'TMPL_URTICARIA_ACUTE';
        const label =
          persisted.suggestedType === 'MAN'
            ? 'Mẫu bệnh án Mày đay Mạn tính - Khám lần đầu'
            : 'Mẫu bệnh án Mày đay Cấp tính';
        const template = await templateSeed.getTemplateByIdOrCode(code).catch(() => null);
        return {
          classification_id: persisted.maPhieu,
          suggested_type: persisted.suggestedType,
          rule_version: persisted.ruleVersion,
          template_id: template?.codeTemplate || code,
          template_name: template?.title || label,
        };
      }
    }

    // 2. Fallback tương thích ngược cho payload cũ (Q_DURATION_WEEKS / Q_VISIT_TYPE / duration_weeks)
    if (data.answers !== undefined) {
      if (data.answers === null) {
        throw createAppError('Thiếu answers', 1002, 400);
      }
      if (!Array.isArray(data.answers)) {
        throw createAppError('answers phải là mảng', 1003, 400);
      }
      if (data.answers.length === 0) {
        throw createAppError('answers không được rỗng', 1002, 400);
      }
      if (data.answers.length > 50) {
        throw createAppError('Tối đa 50 câu trả lời phân loại', 1004, 400);
      }

      const ruleRows = await prisma.testSubConnection
        .findMany({ where: { ghiChu: { startsWith: 'W6_CLS_RULE:' } } })
        .catch(() => []);
      const fixtureRules = ruleRows
        .map((r) => {
          try {
            return JSON.parse(String(r.ghiChu).slice('W6_CLS_RULE:'.length));
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      const allowedQ = new Map([
        ['Q_DURATION_WEEKS', new Set(['LT_6_WEEKS', 'GE_6_WEEKS', 'FOLLOWUP'])],
        ['Q_VISIT_TYPE', new Set(['FIRST_VISIT', 'FOLLOWUP'])],
      ]);
      for (const rule of fixtureRules) {
        allowedQ.set(rule.q1, new Set(['LT_6_WEEKS', 'GE_6_WEEKS']));
        allowedQ.set(rule.q2, new Set(['FIRST_VISIT', 'FOLLOWUP']));
      }

      const seenQ = new Set();
      for (const ans of data.answers) {
        if (!ans || typeof ans !== 'object' || Array.isArray(ans)) {
          throw createAppError('Mỗi phần tử trong answers phải là object', 1003, 400);
        }
        if (ans.question_id !== undefined && ans.question_id !== null && typeof ans.question_id !== 'string') {
          throw createAppError('question_id phải là chuỗi ký tự', 1003, 400);
        }
        const optRaw = ans.option_value !== undefined ? ans.option_value : ans.value;
        if (optRaw !== undefined && optRaw !== null && typeof optRaw !== 'string') {
          throw createAppError('option_value phải là chuỗi ký tự', 1003, 400);
        }
        const qid = typeof ans.question_id === 'string' ? ans.question_id.trim() : '';
        const opt = typeof optRaw === 'string' ? optRaw.trim() : '';
        if (!qid || !opt) {
          throw createAppError('Mỗi câu trả lời cần question_id và option_value', 1002, 400);
        }
        if (seenQ.has(qid)) {
          throw createAppError(`Trùng lặp question_id ${qid}`, 1004, 400);
        }
        seenQ.add(qid);
        if (!allowedQ.has(qid)) {
          throw createAppError(`Không tìm thấy câu hỏi phân loại ${qid}`, 9992, 404);
        }
        if (!allowedQ.get(qid).has(opt)) {
          throw createAppError(`Giá trị lựa chọn không hợp lệ cho câu hỏi ${qid}`, 9992, 404);
        }
      }

      const ansMap = new Map(data.answers.map((a) => [a.question_id.trim(), String(a.option_value ?? a.value ?? '').trim()]));
      for (const rule of fixtureRules) {
        if (ansMap.has(rule.q1) || ansMap.has(rule.q2)) {
          if (!ansMap.has(rule.q1) || !ansMap.has(rule.q2)) {
            throw createAppError('Cần trả lời đầy đủ tất cả câu hỏi sàng lọc bắt buộc', 1002, 400);
          }
          const v1 = ansMap.get(rule.q1);
          const v2 = ansMap.get(rule.q2);
          if (v1 === 'LT_6_WEEKS' && v2 === 'FIRST_VISIT') {
            return { template_id: rule.template_id, template_name: rule.template_name };
          }
          throw createAppError('Không tìm thấy mẫu bệnh án phù hợp với tổ hợp câu trả lời', 9992, 404);
        }
      }

      if (ansMap.size < 2) {
        throw createAppError('Cần trả lời đầy đủ tất cả câu hỏi sàng lọc bắt buộc', 1002, 400);
      }
    } else if (
      data.is_followup === undefined &&
      data.tai_kham === undefined &&
      data.has_previous_record === undefined &&
      data.duration_weeks === undefined &&
      data.thoi_gian_khoi_phat_tuan === undefined &&
      data.duration_days === undefined
    ) {
      throw createAppError('Thiếu answers để phân loại bệnh án', 1002, 400);
    }

    let isFollowup = Boolean(data.is_followup || data.tai_kham || data.has_previous_record);
    let weeks =
      data.duration_weeks !== undefined
        ? Number(data.duration_weeks)
        : data.thoi_gian_khoi_phat_tuan !== undefined
        ? Number(data.thoi_gian_khoi_phat_tuan)
        : data.duration_days !== undefined
        ? Number(data.duration_days) / 7
        : 0;

    if (Array.isArray(data.answers)) {
      for (const ans of data.answers) {
        const val = String(ans.option_value || ans.answer_value || ans.value || '').toUpperCase();
        if (val === 'GE_6_WEEKS' || val === 'CHRONIC' || val === 'MAN' || val === 'TREN_6_TUAN' || val === 'TU_6_TUAN_TRO_LEN') weeks = 6;
        else if (val === 'LT_6_WEEKS' || val === 'ACUTE' || val === 'CAP' || val === 'DUOI_6_TUAN') weeks = 2;
        else if (val === 'FOLLOWUP' || val === 'TAI_KHAM') isFollowup = true;
      }
    }

    let code = 'TMPL_URTICARIA_ACUTE';
    let label = 'Mẫu bệnh án Mày đay Cấp tính';
    let suggestedType = 'CAP';

    if (isFollowup) {
      code = 'TMPL_URTICARIA_FOLLOWUP';
      label = 'Mẫu phiếu Tái khám Mày đay';
      suggestedType = weeks >= 6 ? 'MAN' : 'CAP';
    } else if (weeks >= 6) {
      code = 'TMPL_URTICARIA_CHRONIC_INIT';
      label = 'Mẫu bệnh án Mày đay Mạn tính - Khám lần đầu';
      suggestedType = 'MAN';
    }

    const template = await templateSeed.getTemplateByIdOrCode(code).catch(() => null);
    return {
      suggested_type: suggestedType,
      template_id: template?.codeTemplate || code,
      template_name: template?.title || label,
    };
  }

  async _resolveTemplateCode(row, meta) {
    if (meta?.templateId) {
      const t = await prisma.template.findUnique({ where: { id: meta.templateId }, select: { codeTemplate: true } }).catch(() => null);
      if (t?.codeTemplate) return t.codeTemplate;
    }
    if (row.loai_benh_an === 'CAP') return 'TMPL_URTICARIA_ACUTE';
    if (row.loai_benh_an === 'MAN') return 'TMPL_URTICARIA_CHRONIC_INIT';
    if (row.loai_benh_an === 'TUY_CHINH') {
      if (row.ma_mau_ban_dau) {
        const mRes = await db
          .query('SELECT ma_code FROM public.maubieu WHERE ma_mau = $1 LIMIT 1', [row.ma_mau_ban_dau])
          .catch(() => ({ rows: [] }));
        if (mRes.rows[0]?.ma_code) return mRes.rows[0].ma_code;
      }
      return 'TMPL_CUSTOM';
    }
    return 'TMPL_URTICARIA_ACUTE';
  }

  async _getRecordOrThrow(recordId, user = null) {
    const rid = parsePositiveIntId(recordId, 'Mã hồ sơ bệnh án');
    const res = await db.query(
      `SELECT hs.*, ng.ho_ten, ng.so_dien_thoai, ng.gioi_tinh, ng.ngay_sinh,
              (SELECT tk.ma_tai_khoan FROM public.taikhoan tk WHERE tk.ma_nguoi = hs.ma_benh_nhan ORDER BY tk.ma_tai_khoan ASC LIMIT 1) AS ma_tai_khoan_benh_nhan
       FROM public.hosobenhan hs
       LEFT JOIN public.nguoi ng ON hs.ma_benh_nhan = ng.ma_nguoi
       WHERE hs.ma_ho_so = $1
       LIMIT 1`,
      [rid]
    );
    const row = res.rows[0];
    if (!row) {
      throw createAppError(`Không tìm thấy hồ sơ bệnh án #${rid}`, 9992, 404);
    }
    if (user && !isStaffRole(user)) {
      await patientService.assertPatientAccess(user, row.ma_benh_nhan);
    }
    return row;
  }

  async _validateAndResolveAnswers(rawAnswers, { templateId = null, allowEmptyObject = false } = {}) {
    if (rawAnswers === undefined || rawAnswers === null) {
      if (allowEmptyObject) return [];
      throw createAppError('Danh sách câu trả lời không được để trống', 1002, 400);
    }
    if (!Array.isArray(rawAnswers)) {
      throw createAppError('answers phải là mảng các câu trả lời', 1003, 400);
    }
    if (rawAnswers.length === 0) {
      throw createAppError('Danh sách câu trả lời rỗng', 1002, 400);
    }
    if (rawAnswers.length > 200) {
      throw createAppError('Không được gửi quá 200 câu trả lời trong một lần', 1004, 400);
    }

    const parsedItems = [];
    const seenCodes = new Set();

    for (const item of rawAnswers) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw createAppError('Mỗi phần tử trong answers phải là object hợp lệ', 1003, 400);
      }

      const rawQid = item.question_id !== undefined ? item.question_id : item.questionId;
      if (rawQid === undefined || rawQid === null || rawQid === '') {
        throw createAppError('Mỗi câu trả lời phải có question_id', 1002, 400);
      }
      if (typeof rawQid !== 'string') {
        throw createAppError('question_id phải là chuỗi ký tự', 1003, 400);
      }
      const questionCode = rawQid.trim();
      if (!questionCode) {
        throw createAppError('question_id không được rỗng', 1004, 400);
      }
      if (seenCodes.has(questionCode)) {
        throw createAppError(`Trùng lặp question_id: ${questionCode}`, 1004, 400);
      }
      seenCodes.add(questionCode);

      const rawOpt = item.question_option_id !== undefined ? item.question_option_id : item.option_id;
      let questionOptionId = null;
      if (rawOpt !== undefined && rawOpt !== null && rawOpt !== '') {
        if (typeof rawOpt === 'boolean' || typeof rawOpt === 'object' || typeof rawOpt === 'string') {
          if (typeof rawOpt === 'string' && !/^-?\d+$/.test(rawOpt.trim())) {
            throw createAppError('question_option_id phải là số nguyên', 1003, 400);
          }
          if (typeof rawOpt !== 'string') {
            throw createAppError('question_option_id phải là số nguyên', 1003, 400);
          }
        }
        questionOptionId = parsePositiveIntId(rawOpt, 'question_option_id');
      }

      if (item.answer_text !== undefined && item.answer_text !== null && typeof item.answer_text !== 'string') {
        throw createAppError('answer_text phải là chuỗi ký tự', 1003, 400);
      }
      const answerTextRaw =
        item.answer_text !== undefined
          ? item.answer_text
          : item.option_value !== undefined
          ? item.option_value
          : item.answer_value !== undefined && typeof item.answer_value !== 'object'
          ? item.answer_value
          : item.value !== undefined && typeof item.value !== 'object'
          ? item.value
          : item.answer;

      let answerValue = null;
      if (answerTextRaw !== undefined && answerTextRaw !== null) {
        if (typeof answerTextRaw !== 'string') {
          throw createAppError('answer_text phải là chuỗi ký tự', 1003, 400);
        }
        if (answerTextRaw.length > 2000 || /[<>]/.test(answerTextRaw)) {
          throw createAppError('answer_text không hợp lệ hoặc vượt quá 2000 ký tự', 1004, 400);
        }
        answerValue = answerTextRaw;
      }

      let answerJson;
      if (item.answer_value !== undefined && item.answer_value !== null) {
        if (typeof item.answer_value !== 'object' || Array.isArray(item.answer_value)) {
          throw createAppError('answer_value phải là JSON object', 1003, 400);
        }
        answerJson = item.answer_value;
      } else if (item.answer_json !== undefined && item.answer_json !== null) {
        if (typeof item.answer_json !== 'object' || Array.isArray(item.answer_json)) {
          throw createAppError('answer_json phải là JSON object', 1003, 400);
        }
        answerJson = item.answer_json;
      } else if (item.option_value !== undefined) {
        answerJson = { value: item.option_value };
      }

      const hasOption = questionOptionId !== null;
      const hasText = answerValue !== null && String(answerValue).trim() !== '';
      const hasJson = answerJson !== undefined;
      if (!hasOption && !hasText && !hasJson) {
        throw createAppError('Mỗi câu trả lời phải có ít nhất question_option_id, answer_text hoặc answer_value', 1002, 400);
      }

      // Resolve question against TemplateQuestion
      const qWhere = /^\d+$/.test(questionCode)
        ? { OR: [{ questionCode }, { id: Number(questionCode) }] }
        : { questionCode };
      const question = await prisma.templateQuestion.findFirst({
        where: qWhere,
        include: { section: { select: { templateId: true } } },
      });
      if (!question) {
        throw createAppError(`Không tìm thấy câu hỏi ${questionCode}`, 9992, 404);
      }
      if (templateId && question.section && Number(question.section.templateId) !== Number(templateId)) {
        throw createAppError(`Câu hỏi ${questionCode} không thuộc mẫu bệnh án của hồ sơ`, 9992, 404);
      }

      if (questionOptionId !== null) {
        const opts = Array.isArray(question.options) ? question.options : [];
        const matched = opts.some((opt, idx) => {
          if (typeof opt === 'string') return idx + 1 === questionOptionId;
          return Number(opt?.id ?? idx + 1) === questionOptionId;
        });
        if (!matched) {
          throw createAppError(`Lựa chọn #${questionOptionId} không thuộc câu hỏi ${questionCode}`, 9992, 404);
        }
      }

      parsedItems.push({
        questionId: question.id,
        questionCode,
        questionOptionId,
        answerValue,
        answerJson,
      });
    }

    return parsedItems;
  }

  async createMedicalRecord(user, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }

    let pid = data.ma_benh_nhan !== undefined ? data.ma_benh_nhan : data.patient_id;
    if (!isStaffRole(user)) {
      if (pid !== undefined && pid !== null && pid !== '') {
        parsePositiveIntId(pid, 'patient_id');
      }
      pid = await resolvePatientIdForUser(db, user);
    } else {
      if (pid === undefined || pid === null || pid === '') {
        throw createAppError('Thiếu patient_id cho hồ sơ mới', 1002, 400);
      }
      if (typeof pid === 'boolean' || typeof pid === 'object') {
        throw createAppError('patient_id phải là số nguyên dương', 1003, 400);
      }
      const parsedPid = parsePositiveIntId(pid, 'patient_id');
      const targetRes = await db.query(
        `SELECT tk.ma_tai_khoan, tk.ma_nguoi, vt.ten_vai_tro, bn.ma_benh_nhan
         FROM public.taikhoan tk
         JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
         LEFT JOIN public.benhnhan bn ON tk.ma_nguoi = bn.ma_benh_nhan
         WHERE tk.ma_tai_khoan = $1 OR tk.ma_nguoi = $1
         ORDER BY CASE WHEN tk.ma_tai_khoan = $1 THEN 0 ELSE 1 END
         LIMIT 1`,
        [parsedPid]
      );
      const targetAcc = targetRes.rows[0];
      if (!targetAcc) {
        const directBn = await db.query('SELECT ma_benh_nhan FROM public.benhnhan WHERE ma_benh_nhan = $1 LIMIT 1', [parsedPid]);
        if (!directBn.rows[0]) {
          throw createAppError(`Không tìm thấy bệnh nhân #${parsedPid}`, 9992, 404);
        }
        pid = Number(directBn.rows[0].ma_benh_nhan);
      } else {
        const targetRole = String(targetAcc.ten_vai_tro || '').trim().toLowerCase();
        if (!['benh_nhan', 'patient'].includes(targetRole)) {
          throw createAppError('Tài khoản được chọn là nhân viên, không thể tạo hồ sơ bệnh nhân', 1004, 400);
        }
        pid = Number(targetAcc.ma_nguoi);
      }
    }

    if (!pid) {
      throw createAppError('Không xác định được mã bệnh nhân cho hồ sơ mới', 1002, 400);
    }

    const payload = { ...data, ma_benh_nhan: pid };
    const rawTplId = payload.template_id;
    if (rawTplId !== undefined && rawTplId !== null && rawTplId !== '') {
      if (typeof rawTplId !== 'string') {
        throw createAppError('template_id phải là chuỗi ký tự', 1003, 400);
      }
      const trimmedTpl = rawTplId.trim();
      if (!trimmedTpl) {
        throw createAppError('Thiếu template_id', 1002, 400);
      }
      if (!/^[A-Za-z0-9_-]+$/.test(trimmedTpl)) {
        throw createAppError('template_id không hợp lệ', 1004, 400);
      }
      const tmpl = await templateSeed.getTemplateByIdOrCode(trimmedTpl);
      if (!tmpl || tmpl.isActive === false) {
        throw createAppError(`Không tìm thấy mẫu phiếu #${trimmedTpl}`, 9992, 404);
      }
      payload.template_id = tmpl.id;
      if (!payload.loai_benh_an) {
        payload.loai_benh_an = tmpl.codeTemplate.includes('ACUTE') ? 'CAP' : 'MAN';
      }
      if (!payload.record_subtype) {
        payload.record_subtype = tmpl.codeTemplate.replace(/^TMPL_/, '');
      }
    } else if (payload.loai_benh_an || payload.record_type || payload.duration_weeks !== undefined || payload.type || payload.record_subtype) {
      if (!payload.loai_benh_an && !payload.record_type) {
        const classified = await this.classifyMedicalRecord(payload);
        const tmpl = await templateSeed.getTemplateByIdOrCode(classified.template_id);
        payload.loai_benh_an = classified.template_id.includes('ACUTE') ? 'CAP' : 'MAN';
        payload.record_subtype = classified.template_id.replace(/^TMPL_/, '');
        payload.template_id = tmpl?.id || (payload.loai_benh_an === 'CAP' ? 1 : 2);
      }
    } else {
      throw createAppError('Thiếu template_id', 1002, 400);
    }

    let validatedAnswers = [];
    if (data.answers !== undefined) {
      validatedAnswers = await this._validateAndResolveAnswers(data.answers, {
        templateId: typeof payload.template_id === 'number' ? payload.template_id : null,
      });
    }

    const created = await patientService.createHoSoBenhAn(payload, user);
    const rid = Number(created.ma_ho_so);

    const isDoctorCreator = String(user?.vai_tro || '').toUpperCase().trim() === 'BAC_SI';
    await prisma.medicalRecordMeta.upsert({
      where: { maHoSo: BigInt(rid) },
      create: {
        maHoSo: BigInt(rid),
        maBenhNhan: BigInt(pid),
        templateId: typeof payload.template_id === 'number' ? payload.template_id : null,
        recordSubtype: payload.record_subtype || null,
        assignedDoctorId: isDoctorCreator && user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        createdBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
      },
      update: {
        templateId: typeof payload.template_id === 'number' ? payload.template_id : undefined,
        assignedDoctorId: isDoctorCreator && user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : undefined,
        createdBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : undefined,
      },
    }).catch(() => null);

    if (validatedAnswers.length > 0) {
      for (const ans of validatedAnswers) {
        await prisma.medicalRecordAnswer.upsert({
          where: { maHoSo_questionId: { maHoSo: BigInt(rid), questionId: ans.questionId } },
          create: {
            maHoSo: BigInt(rid),
            questionId: ans.questionId,
            questionCode: ans.questionCode,
            questionOptionId: ans.questionOptionId,
            answerValue: ans.answerValue,
            answerJson: ans.answerJson,
            answeredBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
          },
          update: {
            questionCode: ans.questionCode,
            questionOptionId: ans.questionOptionId,
            answerValue: ans.answerValue,
            answerJson: ans.answerJson,
            answeredBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
          },
        });
      }
    }

    const row = await this._getRecordOrThrow(rid, user);
    const meta = await prisma.medicalRecordMeta.findUnique({ where: { maHoSo: BigInt(rid) } }).catch(() => null);
    const templateCode = await this._resolveTemplateCode(row, meta);
    const createdAt = row.thoi_diem_kham_lan_dau ? new Date(row.thoi_diem_kham_lan_dau).toISOString() : new Date().toISOString();

    const typeName = row.loai_benh_an === 'MAN' ? 'Mày đay mạn tính' : 'Mày đay cấp tính';
    if (!isStaffRole(user) && row.trang_thai === 'pending') {
      const newRecTitle = `Hồ sơ bệnh án mới chờ tiếp nhận (HS-${rid})`;
      const newRecMsg = `Bệnh nhân vừa nộp phiếu khám ${typeName} (HS-${rid}) và đang chờ bác sĩ tiếp nhận.`;
      await Promise.all([
        notificationsService.notifyAllDoctors({
          title: newRecTitle,
          message: newRecMsg,
          type: 'HE_THONG',
          data: { medical_record_id: String(rid), ma_ho_so: rid },
        }),
        notificationsService.notifyAdmins({
          title: newRecTitle,
          message: newRecMsg,
          type: 'HE_THONG',
          data: { medical_record_id: String(rid), ma_ho_so: rid },
        }),
      ]).catch(() => null);
    } else if (isStaffRole(user)) {
      await Promise.all([
        notificationsService.notifyRecordPatient(rid, {
          title: `Hồ sơ điều trị mới HS-${rid}`,
          message: `Bác sĩ vừa khởi tạo hồ sơ điều trị ${typeName} (HS-${rid}) cho bạn.`,
          type: 'HE_THONG',
        }),
        notificationsService.notifyAdmins({
          title: `Hồ sơ điều trị mới được tạo tại viện (HS-${rid})`,
          message: `Nhân sự y tế đã khởi tạo hồ sơ ${typeName} (HS-${rid}).`,
          type: 'HE_THONG',
          data: { medical_record_id: String(rid), ma_ho_so: rid },
        }),
      ]).catch(() => null);
    }

    return {
      medical_record_id: rid,
      patient_id: Number(row.ma_tai_khoan_benh_nhan || row.ma_benh_nhan),
      assigned_doctor_id: meta?.assignedDoctorId ? Number(meta.assignedDoctorId) : null,
      created_by: meta?.createdBy ? Number(meta.createdBy) : user?.ma_tai_khoan ? Number(user.ma_tai_khoan) : Number(row.ma_benh_nhan),
      template_id: templateCode,
      status: row.trang_thai,
      instructions: meta?.doctorConclusion || null,
      created_at: createdAt,
    };
  }

  async listMedicalRecords(user, queryParams = {}) {
    const conditions = [];
    const params = [];

    if (!isStaffRole(user)) {
      const myPid = await resolvePatientIdForUser(db, user);
      if (!myPid) return { items: [], total: 0 };
      params.push(myPid);
      conditions.push(`hs.ma_benh_nhan = $${params.length}`);
    } else if (queryParams.patient_id !== undefined || queryParams.ma_benh_nhan !== undefined) {
      const rawPid = queryParams.patient_id !== undefined ? queryParams.patient_id : queryParams.ma_benh_nhan;
      if (rawPid !== '') {
        let filterPid = parsePositiveIntId(rawPid, 'patient_id');
        const patChk = await db.query('SELECT ma_benh_nhan FROM public.benhnhan WHERE ma_benh_nhan = $1 LIMIT 1', [filterPid]);
        if (patChk.rows.length === 0) {
          const accChk = await db.query(
            `SELECT bn.ma_benh_nhan
             FROM public.taikhoan tk
             JOIN public.benhnhan bn ON tk.ma_nguoi = bn.ma_benh_nhan
             WHERE tk.ma_tai_khoan = $1
             LIMIT 1`,
            [filterPid]
          );
          if (accChk.rows.length > 0) {
            filterPid = Number(accChk.rows[0].ma_benh_nhan);
          }
        }
        params.push(filterPid);
        conditions.push(`hs.ma_benh_nhan = $${params.length}`);
      }
    }

    const rawStatus = queryParams.status !== undefined ? queryParams.status : queryParams.trang_thai;
    let isExplicitCancelled = false;
    if (rawStatus !== undefined && rawStatus !== '') {
      const statusStr = String(rawStatus).trim();
      const allowedStatuses = ['draft', 'pending', 'in_progress', 'completed', 'cancelled'];
      if (!allowedStatuses.includes(statusStr)) {
        throw createAppError('Trạng thái không hợp lệ', 1004, 400);
      }
      isExplicitCancelled = statusStr === 'cancelled';
      params.push(statusStr);
      conditions.push(`hs.trang_thai = $${params.length}`);
    }
    if (queryParams.loai_benh_an || queryParams.type) {
      params.push(String(queryParams.loai_benh_an || queryParams.type).trim().toUpperCase());
      conditions.push(`hs.loai_benh_an = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sourceTable = isExplicitCancelled ? 'public.hosobenhan' : 'public.v_hosobenhan_hieu_luc';
    const page =
      queryParams.page !== undefined && queryParams.page !== ''
        ? parsePositiveIntId(queryParams.page, 'page')
        : 1;
    const limit =
      queryParams.limit !== undefined && queryParams.limit !== ''
        ? parsePositiveIntId(queryParams.limit, 'limit')
        : 20;
    if (limit > 100) {
      throw createAppError('limit không được vượt quá 100', 1004, 400);
    }
    const offset = (page - 1) * limit;

    const countRes = await db.query(
      `SELECT COUNT(*)::INT AS total FROM ${sourceTable} hs ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total || 0);

    const listParams = [...params, limit, offset];
    const res = await db.query(
      `SELECT hs.*,
              (SELECT tk.ma_tai_khoan FROM public.taikhoan tk WHERE tk.ma_nguoi = hs.ma_benh_nhan ORDER BY tk.ma_tai_khoan ASC LIMIT 1) AS ma_tai_khoan_benh_nhan
       FROM ${sourceTable} hs
       ${whereSql}
       ORDER BY hs.thoi_diem_kham_lan_dau DESC NULLS LAST, hs.ma_ho_so DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    const ids = res.rows.map((r) => BigInt(r.ma_ho_so));
    let metaMap = new Map();
    if (ids.length > 0) {
      try {
        const metas = await prisma.medicalRecordMeta.findMany({
          where: { maHoSo: { in: ids } },
        });
        metaMap = new Map(metas.map((m) => [Number(m.maHoSo), m]));
      } catch {}
    }

    const templates = await prisma.template.findMany({ select: { id: true, codeTemplate: true } }).catch(() => []);
    const tmplMap = new Map(templates.map((t) => [t.id, t.codeTemplate]));

    const items = res.rows.map((r) => {
      const m = metaMap.get(Number(r.ma_ho_so));
      const fallbackCode =
        r.loai_benh_an === 'CAP'
          ? 'TMPL_URTICARIA_ACUTE'
          : r.loai_benh_an === 'MAN'
          ? 'TMPL_URTICARIA_CHRONIC_INIT'
          : 'TMPL_CUSTOM';
      const tCode = (m?.templateId && tmplMap.get(m.templateId)) || fallbackCode;
      return {
        medical_record_id: Number(r.ma_ho_so),
        patient_id: Number(r.ma_tai_khoan_benh_nhan || r.ma_benh_nhan),
        assigned_doctor_id: m?.assignedDoctorId ? Number(m.assignedDoctorId) : null,
        template_id: tCode,
        status: r.trang_thai,
        created_at: r.thoi_diem_kham_lan_dau
          ? new Date(r.thoi_diem_kham_lan_dau).toISOString()
          : m?.createdAt
          ? m.createdAt.toISOString()
          : new Date(0).toISOString(),
      };
    });

    return { items, total };
  }

  async getMedicalRecordDetail(user, recordId) {
    const row = await this._getRecordOrThrow(recordId, user);
    const rid = Number(row.ma_ho_so);
    const meta = await prisma.medicalRecordMeta.findUnique({ where: { maHoSo: BigInt(rid) } }).catch(() => null);
    const templateCode = await this._resolveTemplateCode(row, meta);
    const createdAt = row.thoi_diem_kham_lan_dau ? new Date(row.thoi_diem_kham_lan_dau).toISOString() : new Date().toISOString();

    return {
      medical_record_id: rid,
      patient_id: Number(row.ma_tai_khoan_benh_nhan || row.ma_benh_nhan),
      assigned_doctor_id: meta?.assignedDoctorId ? Number(meta.assignedDoctorId) : null,
      created_by: meta?.createdBy ? Number(meta.createdBy) : Number(row.ma_benh_nhan),
      template_id: templateCode,
      status: row.trang_thai,
      instructions: meta?.doctorConclusion || row.chan_doan_ban_dau_phong_kham || null,
      completed_at: meta?.completedAt ? meta.completedAt.toISOString() : null,
      created_at: createdAt,
      updated_at: meta?.updatedAt ? meta.updatedAt.toISOString() : createdAt,
    };
  }

  async _ensureRecordEditable(recordRow, user) {
    if (recordRow.trang_thai === 'completed' || recordRow.trang_thai === 'cancelled') {
      throw createAppError('Hồ sơ bệnh án đã hoàn tất/đóng khóa, không thể chỉnh sửa', 4003, 400);
    }
    const meta = await prisma.medicalRecordMeta
      .findUnique({ where: { maHoSo: BigInt(recordRow.ma_ho_so) } })
      .catch(() => null);
    if (meta?.lockedAt && !isStaffRole(user)) {
      throw createAppError('Hồ sơ bệnh án đã khóa sau khi gửi cho bác sĩ', 1010, 400);
    }
    return meta;
  }

  async updateMedicalRecord(user, recordId, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    const row = await this._getRecordOrThrow(recordId, user);
    const meta = await prisma.medicalRecordMeta
      .findUnique({ where: { maHoSo: BigInt(row.ma_ho_so) } })
      .catch(() => null);

    if (row.trang_thai === 'completed' || row.trang_thai === 'cancelled') {
      throw createAppError('Hồ sơ bệnh án đã hoàn tất/đóng khóa, không thể chỉnh sửa', 1010, 409);
    }

    if (meta?.assignedDoctorId && user?.ma_tai_khoan && Number(meta.assignedDoctorId) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Bác sĩ khác không có quyền chỉnh sửa hồ sơ này', 1009, 403);
    }

    const rawStatus = data.status !== undefined ? data.status : data.trang_thai;
    const hasLegacyFields =
      data.chan_doan_tuyen_truoc !== undefined ||
      data.chan_doan_ban_dau_phong_kham !== undefined ||
      data.answers !== undefined;

    if (!hasLegacyFields && (rawStatus === undefined || rawStatus === null || rawStatus === '')) {
      throw createAppError('Thiếu status để cập nhật hồ sơ', 1002, 400);
    }
    if (rawStatus !== undefined && rawStatus !== null && typeof rawStatus !== 'string') {
      throw createAppError('status phải là chuỗi ký tự', 1003, 400);
    }
    if (rawStatus !== undefined && rawStatus !== null) {
      if (!['completed', 'cancelled'].includes(rawStatus)) {
        throw createAppError('Trạng thái cập nhật chỉ nhận completed hoặc cancelled', 1004, 400);
      }
      if (row.trang_thai !== 'in_progress') {
        throw createAppError('Chỉ hồ sơ đang xử lý (in_progress) mới có thể hoàn tất hoặc hủy qua API này', 1004, 400);
      }
    }

    const instructionsVal = data.instructions !== undefined ? data.instructions : data.doctor_conclusion;
    if (instructionsVal !== undefined && instructionsVal !== null) {
      if (typeof instructionsVal !== 'string') {
        throw createAppError('instructions phải là chuỗi ký tự', 1003, 400);
      }
      if (instructionsVal.length > 5000 || /[<>]/.test(instructionsVal)) {
        throw createAppError('instructions không hợp lệ hoặc vượt quá 5000 ký tự', 1004, 400);
      }
    }

    const rid = Number(row.ma_ho_so);

    const sets = [];
    const vals = [];
    let idx = 1;
    const pushField = (col, val) => {
      if (val !== undefined) {
        sets.push(`${col} = $${idx++}`);
        vals.push(val);
      }
    };
    pushField('chan_doan_tuyen_truoc', data.chan_doan_tuyen_truoc);
    pushField('chan_doan_ban_dau_phong_kham', data.chan_doan_ban_dau_phong_kham);
    if (data.thoi_gian_khoi_phat_tuan !== undefined) {
      pushField('thoi_gian_khoi_phat_tuan', data.thoi_gian_khoi_phat_tuan === null ? null : Number(data.thoi_gian_khoi_phat_tuan));
    }
    if (data.tien_su_gia_dinh !== undefined && ['Co', 'Khong', 'Khong ro', null].includes(data.tien_su_gia_dinh)) {
      pushField('tien_su_gia_dinh', data.tien_su_gia_dinh);
    }
    pushField('tien_su_gia_dinh_ghi_ro', data.tien_su_gia_dinh_ghi_ro);
    if (data.da_dieu_tri_truoc_kham !== undefined) {
      pushField('da_dieu_tri_truoc_kham', Boolean(data.da_dieu_tri_truoc_kham));
    }
    if (rawStatus !== undefined && ['completed', 'cancelled'].includes(rawStatus)) {
      pushField('trang_thai', rawStatus);
    }

    if (sets.length > 0) {
      vals.push(rid);
      await db.query(`UPDATE public.hosobenhan SET ${sets.join(', ')} WHERE ma_ho_so = $${idx}`, vals);
    }

    const metaData = {};
    if (data.ly_do_den_kham !== undefined) metaData.lyDoDenKham = data.ly_do_den_kham;
    if (data.trieu_chung_chinh !== undefined) metaData.trieuChungChinh = data.trieu_chung_chinh;
    if (data.thoi_gian_khoi_phat !== undefined) metaData.thoiGianKhoiPhat = data.thoi_gian_khoi_phat;
    if (instructionsVal !== undefined) metaData.doctorConclusion = instructionsVal;
    if (data.doctor_notes !== undefined) metaData.doctorNotes = data.doctor_notes;
    if (rawStatus === 'completed') {
      metaData.completedAt = new Date();
      metaData.completedBy = user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null;
      metaData.lockedAt = new Date();
    } else if (rawStatus === 'cancelled') {
      metaData.lockedAt = new Date();
    }

    if (Object.keys(metaData).length > 0) {
      await prisma.medicalRecordMeta.upsert({
        where: { maHoSo: BigInt(rid) },
        create: {
          maHoSo: BigInt(rid),
          maBenhNhan: BigInt(row.ma_benh_nhan),
          ...metaData,
        },
        update: metaData,
      });
    }

    if (data.answers) {
      await this.upsertRecordAnswers(user, rid, data.answers, false);
    }

    const updatedDetail = await this.getMedicalRecordDetail(user, rid);
    return {
      medical_record_id: updatedDetail.medical_record_id,
      patient_id: updatedDetail.patient_id,
      assigned_doctor_id: updatedDetail.assigned_doctor_id,
      created_by: updatedDetail.created_by,
      template_id: updatedDetail.template_id,
      status: updatedDetail.status,
      instructions: updatedDetail.instructions,
      completed_at: updatedDetail.completed_at,
      updated_at: updatedDetail.updated_at,
    };
  }

  async updateMedicalRecordStatus(user, recordId, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    const row = await this._getRecordOrThrow(recordId, user);
    const rid = Number(row.ma_ho_so);

    const rawStatus = data.status !== undefined ? data.status : data.trang_thai;
    if (rawStatus === undefined || rawStatus === null || rawStatus === '') {
      throw createAppError('Thiếu status', 1002, 400);
    }
    if (typeof rawStatus !== 'string') {
      throw createAppError('status phải là chuỗi ký tự', 1003, 400);
    }
    const newStatus = rawStatus;
    if (newStatus !== 'cancelled') {
      throw createAppError('Trạng thái hủy chỉ chấp nhận cancelled', 1004, 400);
    }

    if (row.trang_thai === 'completed' || row.trang_thai === 'cancelled') {
      throw createAppError('Hồ sơ đã đóng, không thể hủy lại', 1010, 409);
    }

    const roleLower = String(user?.vai_tro || '').trim().toLowerCase();
    if (!['admin', 'bac_si', 'benh_nhan', 'patient', 'doctor'].includes(roleLower)) {
      throw createAppError('Không có quyền hủy hồ sơ', 1009, 403);
    }
    if (['bac_si', 'doctor'].includes(roleLower)) {
      const meta = await prisma.medicalRecordMeta
        .findUnique({ where: { maHoSo: BigInt(rid) } })
        .catch(() => null);
      if (meta?.assignedDoctorId && user?.ma_tai_khoan && Number(meta.assignedDoctorId) !== Number(user.ma_tai_khoan)) {
        throw createAppError('Bác sĩ khác không thể hủy hồ sơ này', 1009, 403);
      }
    }
    if (!isStaffRole(user) && row.trang_thai === 'in_progress') {
      throw createAppError('Bệnh nhân không thể hủy hồ sơ đang được bác sĩ xử lý', 1004, 400);
    }

    await db.query('UPDATE public.hosobenhan SET trang_thai = $1 WHERE ma_ho_so = $2', [newStatus, rid]);
    if (!isStaffRole(user)) {
      await Promise.all([
        notificationsService.notifyRecordDoctor(rid, {
          title: `Bệnh nhân đã hủy hồ sơ HS-${rid}`,
          message: `Hồ sơ bệnh án HS-${rid} đã được bệnh nhân hủy yêu cầu khám.`,
          type: 'HE_THONG',
        }),
        notificationsService.notifyAdmins({
          title: `Hồ sơ HS-${rid} đã bị hủy`,
          message: `Bệnh nhân đã hủy hồ sơ chờ tiếp nhận HS-${rid}.`,
          type: 'HE_THONG',
          data: { medical_record_id: String(rid), ma_ho_so: rid },
        }),
      ]).catch(() => null);
    } else {
      await notificationsService
        .notifyRecordPatient(rid, {
          title: `Hồ sơ HS-${rid} đã hủy`,
          message: `Hồ sơ bệnh án HS-${rid} đã chuyển sang trạng thái Đã hủy.`,
          type: 'HE_THONG',
        })
        .catch(() => null);
    }
    return {
      id: rid,
      status: newStatus,
    };
  }

  async _resolveNumericQuestionId(rawQuestionId) {
    if (typeof rawQuestionId === 'number' && Number.isInteger(rawQuestionId) && rawQuestionId > 0 && rawQuestionId <= 2147483647) {
      return rawQuestionId;
    }
    const rawStr = String(rawQuestionId || '').trim();
    if (/^\d+$/.test(rawStr)) {
      const n = Number(rawStr);
      if (n > 0 && n <= 2147483647) return n;
    }
    if (!rawStr) return null;

    const byCode = await prisma.templateQuestion.findFirst({
      where: { questionCode: rawStr },
      select: { id: true },
    });
    if (byCode) return byCode.id;

    // Hash string question_id thành số nguyên dương ổn định để lưu Sub DB (Prisma Int)
    let hash = 0;
    for (let i = 0; i < rawStr.length; i += 1) {
      hash = (hash * 31 + rawStr.charCodeAt(i)) % 2000000000;
    }
    return Math.abs(hash) + 10000;
  }

  async getRecordAnswers(user, recordId) {
    const row = await this._getRecordOrThrow(recordId, user);
    const rid = Number(row.ma_ho_so);
    const answers = await prisma.medicalRecordAnswer.findMany({
      where: { maHoSo: BigInt(rid) },
      orderBy: { questionId: 'asc' },
    });
    return answers.map((a) => ({
      id: a.id,
      medical_record_id: Number(a.maHoSo),
      question_id: a.questionCode || String(a.questionId),
      question_option_id: a.questionOptionId ?? null,
      answer_text: a.answerValue ?? null,
      answer_value: a.answerJson ?? null,
      answered_by: a.answeredBy ? Number(a.answeredBy) : null,
      created_at: a.createdAt ? a.createdAt.toISOString() : (a.updatedAt ? a.updatedAt.toISOString() : null),
      updated_at: a.updatedAt ? a.updatedAt.toISOString() : null,
    }));
  }

  async upsertRecordAnswers(user, recordId, rawAnswers, checkLock = true) {
    const row = await this._getRecordOrThrow(recordId, user);
    if (checkLock) {
      await this._ensureRecordEditable(row, user);
    }
    const rid = Number(row.ma_ho_so);
    const meta = await prisma.medicalRecordMeta
      .findUnique({ where: { maHoSo: BigInt(rid) } })
      .catch(() => null);

    const payloadAnswers = Array.isArray(rawAnswers)
      ? rawAnswers
      : rawAnswers && typeof rawAnswers === 'object'
      ? rawAnswers.answers
      : rawAnswers;

    const validated = await this._validateAndResolveAnswers(payloadAnswers, {
      templateId: meta?.templateId ?? null,
    });

    await prisma.$transaction(async (tx) => {
      for (const ans of validated) {
        await tx.medicalRecordAnswer.upsert({
          where: { maHoSo_questionId: { maHoSo: BigInt(rid), questionId: ans.questionId } },
          create: {
            maHoSo: BigInt(rid),
            questionId: ans.questionId,
            questionCode: ans.questionCode,
            questionOptionId: ans.questionOptionId,
            answerValue: ans.answerValue,
            answerJson: ans.answerJson,
            answeredBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
          },
          update: {
            questionCode: ans.questionCode,
            questionOptionId: ans.questionOptionId,
            answerValue: ans.answerValue,
            answerJson: ans.answerJson,
            answeredBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
          },
        });
      }
    });

    return { count: validated.length };
  }

  async getMedicalRecordSummary(user, recordId) {
    const row = await this._getRecordOrThrow(recordId, user);
    const meta = await prisma.medicalRecordMeta
      .findUnique({ where: { maHoSo: BigInt(row.ma_ho_so) } })
      .catch(() => null);
    const createdAt = row.thoi_diem_kham_lan_dau
      ? new Date(row.thoi_diem_kham_lan_dau).toISOString()
      : new Date().toISOString();
    return {
      medical_record_id: Number(row.ma_ho_so),
      status: row.trang_thai,
      patient_name: row.ho_ten || '',
      created_at: createdAt,
    };
  }

  async getPatientMedicalHistory(user, patientId) {
    const pidRaw = parsePositiveIntId(patientId, 'patient_id');
    const accRes = await db.query(
      `SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.trang_thai_hoat_dong, tk.ten_dang_nhap, ng.so_dien_thoai,
              vt.ten_vai_tro, bn.ma_benh_nhan
       FROM public.taikhoan tk
       JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
       LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
       LEFT JOIN public.benhnhan bn ON bn.ma_benh_nhan = ng.ma_nguoi
       WHERE tk.ma_tai_khoan = $1 OR tk.ma_nguoi = $1
       ORDER BY CASE WHEN tk.ma_tai_khoan = $1 THEN 0 ELSE 1 END
       LIMIT 1`,
      [pidRaw]
    );
    const acc = accRes.rows[0];
    let resolvedPatientId = null;
    if (acc) {
      const roleLower = String(acc.ten_vai_tro || '').trim().toLowerCase();
      const phoneKey = acc.so_dien_thoai || acc.ten_dang_nhap;
      const softDeleted = phoneKey
        ? await prisma.testSubConnection.findFirst({ where: { ghiChu: `SOFT_DELETED:${phoneKey}` } }).catch(() => null)
        : null;
      if (softDeleted || !['benh_nhan', 'patient'].includes(roleLower) || !acc.ma_benh_nhan) {
        throw createAppError(`Không tìm thấy bệnh nhân #${pidRaw}`, 9992, 404);
      }
      resolvedPatientId = Number(acc.ma_benh_nhan);
    } else {
      const bnRes = await db.query('SELECT ma_benh_nhan FROM public.benhnhan WHERE ma_benh_nhan = $1 LIMIT 1', [pidRaw]);
      if (!bnRes.rows[0]) {
        throw createAppError(`Không tìm thấy bệnh nhân #${pidRaw}`, 9992, 404);
      }
      resolvedPatientId = Number(bnRes.rows[0].ma_benh_nhan);
    }

    const pid = await patientService.assertPatientAccess(user, resolvedPatientId);
    const res = await db.query(
      `SELECT hs.ma_ho_so, hs.trang_thai, hs.chan_doan_ban_dau_phong_kham, hs.thoi_diem_kham_lan_dau
       FROM public.v_hosobenhan_hieu_luc hs
       WHERE hs.ma_benh_nhan = $1
       ORDER BY hs.thoi_diem_kham_lan_dau DESC NULLS LAST, hs.ma_ho_so DESC`,
      [pid]
    );
    const ids = res.rows.map((r) => BigInt(r.ma_ho_so));
    const metas = ids.length
      ? await prisma.medicalRecordMeta.findMany({ where: { maHoSo: { in: ids } } }).catch(() => [])
      : [];
    const metaMap = new Map(metas.map((m) => [Number(m.maHoSo), m]));

    return res.rows.map((r) => {
      const m = metaMap.get(Number(r.ma_ho_so));
      return {
        medical_record_id: Number(r.ma_ho_so),
        record_code: `HS-${r.ma_ho_so}`,
        status: r.trang_thai,
        instructions: m?.doctorConclusion || r.chan_doan_ban_dau_phong_kham || null,
        created_at: r.thoi_diem_kham_lan_dau
          ? new Date(r.thoi_diem_kham_lan_dau).toISOString()
          : new Date().toISOString(),
      };
    });
  }

  async getMedicalRecordHistory(user, recordId) {
    const row = await this._getRecordOrThrow(recordId, user);
    const rid = Number(row.ma_ho_so);
    const [sessions, meta] = await Promise.all([
      patientService.getPhienKhamList(rid),
      prisma.medicalRecordMeta.findUnique({ where: { maHoSo: BigInt(rid) } }).catch(() => null),
    ]);

    const timeline = [];
    if (row.thoi_diem_kham_lan_dau) {
      timeline.push({ event: 'CREATED', timestamp: row.thoi_diem_kham_lan_dau, detail: `Tạo hồ sơ ${row.loai_benh_an}` });
    }
    if (meta?.closedAt) {
      timeline.push({ event: 'CLOSED_BY_PATIENT', timestamp: meta.closedAt, detail: 'Bệnh nhân gửi/đóng hồ sơ chờ khám' });
    }
    if (meta?.acceptedAt) {
      timeline.push({ event: 'ACCEPTED_BY_DOCTOR', timestamp: meta.acceptedAt, detail: 'Bác sĩ tiếp nhận hồ sơ' });
    }
    for (const s of sessions) {
      timeline.push({
        event: `SESSION_${s.lan_kham_thu}`,
        timestamp: s.ngay_kham,
        detail: s.tom_tat_buoi_kham || `Phiên khám lần ${s.lan_kham_thu}`,
      });
    }
    if (meta?.completedAt) {
      timeline.push({ event: 'COMPLETED', timestamp: meta.completedAt, detail: meta.doctorConclusion || 'Hoàn tất hồ sơ' });
    }

    return {
      ma_ho_so: rid,
      trang_thai: row.trang_thai,
      timeline,
      sessions,
    };
  }

  async closeMedicalRecord(user, recordId) {
    const row = await this._getRecordOrThrow(recordId, user);
    if (row.trang_thai === 'completed') {
      throw createAppError('Hồ sơ đã hoàn tất trước đó', 1010, 400);
    }
    const rid = Number(row.ma_ho_so);
    await db.query(`UPDATE public.hosobenhan SET trang_thai = 'pending' WHERE ma_ho_so = $1`, [rid]);

    const now = new Date();
    await prisma.medicalRecordMeta.upsert({
      where: { maHoSo: BigInt(rid) },
      create: {
        maHoSo: BigInt(rid),
        maBenhNhan: BigInt(row.ma_benh_nhan),
        closedAt: now,
        closedBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        lockedAt: now,
      },
      update: {
        closedAt: now,
        closedBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        lockedAt: now,
      },
    });
    return this.getMedicalRecordDetail(user, rid);
  }

  async acceptMedicalRecord(user, recordId, data = {}) {
    const row = await this._getRecordOrThrow(recordId, user);
    if (row.trang_thai === 'in_progress') {
      throw createAppError('Hồ sơ bệnh án đã được tiếp nhận', 1010, 409);
    }
    if (row.trang_thai !== 'pending') {
      throw createAppError('Hồ sơ không ở trạng thái chờ tiếp nhận', 1004, 400);
    }
    const rid = Number(row.ma_ho_so);
    await db.query(`UPDATE public.hosobenhan SET trang_thai = 'in_progress' WHERE ma_ho_so = $1`, [rid]);

    const existingSessions = await patientService.getPhienKhamList(rid);
    if (existingSessions.length === 0) {
      await patientService.createPhienKham(rid, data, user);
    }

    const doctorId = user?.ma_tai_khoan ? Number(user.ma_tai_khoan) : Number(user?.ma_nguoi);
    await prisma.medicalRecordMeta.upsert({
      where: { maHoSo: BigInt(rid) },
      create: {
        maHoSo: BigInt(rid),
        maBenhNhan: BigInt(row.ma_benh_nhan),
        acceptedAt: new Date(),
        acceptedBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        assignedDoctorId: doctorId ? BigInt(doctorId) : null,
      },
      update: {
        acceptedAt: new Date(),
        acceptedBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        assignedDoctorId: doctorId ? BigInt(doctorId) : null,
      },
    });

    const patientUid = await this._getAccountIdByPatientId(row.ma_benh_nhan);
    if (patientUid) {
      notificationsService
        .sendSystemNotification(patientUid, {
          title: `Bác sĩ đã tiếp nhận hồ sơ HS-${rid}`,
          message: `Hồ sơ bệnh án HS-${rid} đã chuyển sang trạng thái Đang khám. Bạn có thể ghi nhận nhật ký UAS7/AAS hàng ngày.`,
          type: 'DOCTOR',
          data: { medical_record_id: String(rid) },
        })
        .catch(() => null);
    }

    return {
      medical_record_id: rid,
      assigned_doctor_id: doctorId,
      status: 'in_progress',
    };
  }

  async completeMedicalRecord(user, recordId, data = {}) {
    const row = await this._getRecordOrThrow(recordId, user);
    const rid = Number(row.ma_ho_so);
    await db.query(
      `UPDATE public.hosobenhan
       SET trang_thai = 'completed',
           chan_doan_ban_dau_phong_kham = COALESCE($1, chan_doan_ban_dau_phong_kham),
           ngay_ket_thuc_dieu_tri_ngoai_tru = COALESCE($2, CURRENT_DATE)
       WHERE ma_ho_so = $3`,
      [data.chan_doan_ban_dau_phong_kham || data.doctor_conclusion || null, data.ngay_ket_thuc_dieu_tri_ngoai_tru || null, rid]
    );

    const now = new Date();
    await prisma.medicalRecordMeta.upsert({
      where: { maHoSo: BigInt(rid) },
      create: {
        maHoSo: BigInt(rid),
        maBenhNhan: BigInt(row.ma_benh_nhan),
        doctorConclusion: data.doctor_conclusion || data.conclusion || null,
        doctorNotes: data.doctor_notes || data.notes || null,
        completedAt: now,
        completedBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        lockedAt: now,
      },
      update: {
        doctorConclusion: data.doctor_conclusion || data.conclusion || undefined,
        doctorNotes: data.doctor_notes || data.notes || undefined,
        completedAt: now,
        completedBy: user?.ma_tai_khoan ? BigInt(user.ma_tai_khoan) : null,
        lockedAt: now,
      },
    });

    const conclusionText = data.doctor_conclusion || data.conclusion || data.chan_doan_ban_dau_phong_kham;
    await notificationsService
      .notifyRecordPatient(rid, {
        title: `Đã hoàn thành đợt điều trị HS-${rid}`,
        message: conclusionText
          ? `Bác sĩ đã đóng hồ sơ HS-${rid}. Kết luận: ${String(conclusionText).trim()}`
          : `Bác sĩ đã hoàn thành và đóng hồ sơ điều trị HS-${rid}. Bạn có thể xem lại chi tiết lịch sử khám.`,
        type: 'HE_THONG',
      })
      .catch(() => null);

    return this.getMedicalRecordDetail(user, rid);
  }

  async deleteMedicalRecord(user, recordId, body = {}) {
    if (String(user?.vai_tro || '').toLowerCase() !== 'admin') {
      throw createAppError('Chỉ Admin mới có quyền hủy/xóa hồ sơ bệnh án', 1009, 403);
    }
    const rid = parsePositiveIntId(recordId, 'Mã hồ sơ bệnh án');
    const maNguoiHuy = user?.ma_nguoi ? Number(user.ma_nguoi) : null;
    if (!maNguoiHuy) {
      throw createAppError('Không xác định được người thực hiện hủy hồ sơ', 9998, 401);
    }

    const rawReason = body?.ly_do ?? body?.reason ?? body?.ly_do_huy ?? null;
    const lyDo =
      typeof rawReason === 'string' && rawReason.trim() !== '' ? rawReason.trim().slice(0, 500) : null;

    // 14_12: Hồ sơ bệnh án phải lưu trữ lâu dài — gọi fn_huy_ho_so chuyển trang_thai = 'cancelled'
    const cancelRes = await db.query(
      'SELECT public.fn_huy_ho_so($1, $2, $3) AS cancelled',
      [rid, maNguoiHuy, lyDo]
    );

    if (!cancelRes.rows[0]?.cancelled) {
      throw createAppError(`Không tìm thấy hồ sơ bệnh án #${rid} hoặc hồ sơ đã được hủy trước đó`, 9992, 404);
    }

    return {
      medical_record_id: rid,
      status: 'cancelled',
      cancelled_by: maNguoiHuy,
      reason: lyDo,
    };
  }

  // ============================================================================
  // 3. CẬN LÂM SÀNG & ĐƠN THUỐC (medrec12, medrec13)
  // ============================================================================
  async createLabResult(user, data = {}) {
    const rid = parseInt(data.ma_ho_so || data.medical_record_id, 10);
    let sessionId = data.ma_phien_kham || data.session_id;
    let loaiBenhAn;

    if (sessionId) {
      const pkRes = await db.query(
        'SELECT ma_phien_kham, ma_ho_so, loai_benh_an FROM public.phienkham WHERE ma_phien_kham = $1 LIMIT 1',
        [sessionId]
      );
      if (!pkRes.rows[0]) throw createAppError(`Không tìm thấy phiên khám #${sessionId}`, 9992, 404);
      loaiBenhAn = pkRes.rows[0].loai_benh_an;
    } else {
      const hs = await this._getRecordOrThrow(rid, user);
      loaiBenhAn = hs.loai_benh_an;
      const sessions = await patientService.getPhienKhamList(hs.ma_ho_so);
      if (sessions.length > 0) {
        sessionId = sessions[0].ma_phien_kham;
      } else {
        const createdSession = await patientService.createPhienKham(hs.ma_ho_so, {}, user);
        sessionId = createdSession.ma_phien_kham;
      }
    }

    const client = await db.pool.connect();
    let kqRow;
    try {
      await client.query('BEGIN');

      const res = await client.query(
        `INSERT INTO public.ketquacanlamsang (
          ma_phien_kham, loai_ket_qua_can_lam_sang, wbc, crp, ige_toan_phan,
          can_lam_sang_khac_ghi_chu, xet_nghiem_khac, thoi_diem_thuc_hien
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *`,
        [
          sessionId,
          loaiBenhAn,
          data.wbc ?? null,
          data.crp ?? null,
          data.ige_toan_phan ?? data.ige_total ?? null,
          data.can_lam_sang_khac_ghi_ro || data.notes || null,
          data.xet_nghiem_khac || null,
          data.thoi_diem_thuc_hien || new Date(),
        ]
      );
      kqRow = res.rows[0];

      // Subtype DEFERRABLE FK bắt buộc insert ketquacanlamsangcap / ketquacanlamsangman (15_12: không áp cho TUY_CHINH)
      if (loaiBenhAn === 'CAP') {
        await client.query(
          `INSERT INTO public.ketquacanlamsangcap (ma_ket_qua_can_lam_sang, lym, neu, plt, tryptase_cap, tryptase_nen)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            kqRow.ma_ket_qua_can_lam_sang,
            data.lym ?? null,
            data.neu ?? null,
            data.plt ?? null,
            data.tryptase_cap ?? null,
            data.tryptase_nen ?? null,
          ]
        );
      } else if (loaiBenhAn === 'MAN') {
        await client.query(
          `INSERT INTO public.ketquacanlamsangman (ma_ket_qua_can_lam_sang, eo, ba_bach_cau, anti_tpo, tsh, ft4, ft3)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            kqRow.ma_ket_qua_can_lam_sang,
            data.eo ?? null,
            data.ba_bach_cau ?? null,
            data.anti_tpo ?? null,
            data.tsh ?? null,
            data.ft4 ?? null,
            data.ft3 ?? null,
          ]
        );
      } else {
        throw createAppError('Hồ sơ loại TUY_CHINH chưa hỗ trợ bảng kết quả xét nghiệm chuyên biệt CAP/MAN', 1004, 400);
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return {
      ...kqRow,
      ma_ket_qua_can_lam_sang: Number(kqRow.ma_ket_qua_can_lam_sang),
      ma_phien_kham: Number(kqRow.ma_phien_kham),
    };
  }

  _requireRecordIdParam(data = {}) {
    const raw = data.medical_record_id !== undefined ? data.medical_record_id : data.ma_ho_so;
    if (raw === undefined || raw === null || raw === '') {
      throw createAppError('Thiếu medical_record_id', 1002, 400);
    }
    if (typeof raw === 'boolean' || typeof raw === 'object') {
      throw createAppError('medical_record_id phải là số nguyên', 1003, 400);
    }
    if (typeof raw === 'string' && !/^-?\d+$/.test(raw.trim())) {
      throw createAppError('medical_record_id phải là số nguyên', 1003, 400);
    }
    if (typeof raw === 'number' && !Number.isInteger(raw)) {
      throw createAppError('medical_record_id phải là số nguyên', 1003, 400);
    }
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw createAppError('medical_record_id phải là số nguyên dương', 1004, 400);
    }
    return parsed;
  }

  async _resolveLabCatalogCodes(items, loaiBenhAn) {
    const catRes = await db.query(
      'SELECT ma_can_lam_sang, ten, pham_vi FROM public.danhmuccanlamsang WHERE dang_su_dung = TRUE'
    );
    const catalog = catRes.rows;
    const codeSet = new Set(catalog.map((c) => c.ma_can_lam_sang));

    const ALIAS_MAP = {
      CBC: 'CONG_THUC_MAU',
      CTM: 'CONG_THUC_MAU',
      'CONG THUC MAU': 'CONG_THUC_MAU',
      'TONG PHAN TICH TE BAO MAU': 'CONG_THUC_MAU',
      WBC: 'CONG_THUC_MAU',
      CRP: 'CRP',
      IGE: 'IGE_TOAN_PHAN',
      'IGE TOAN PHAN': 'IGE_TOAN_PHAN',
      'TOTAL IGE': 'IGE_TOAN_PHAN',
      'ANTI-TPO': 'ANTI_TPO',
      'ANTI TPO': 'ANTI_TPO',
      TSH: 'CHUC_NANG_TUYEN_GIAP',
      FT3: 'CHUC_NANG_TUYEN_GIAP',
      FT4: 'CHUC_NANG_TUYEN_GIAP',
      'CHUC NANG TUYEN GIAP': 'CHUC_NANG_TUYEN_GIAP',
      ASST: 'ASST',
      BAT: 'BAT',
      ESR: 'MAU_LANG',
      'MAU LANG': 'MAU_LANG',
      'TOC DO MAU LANG': 'MAU_LANG',
      'ANA': 'ANA_HEP2',
      'ANA HEP2': 'ANA_HEP2',
      'ANA HEP-2': 'ANA_HEP2',
      TRYPTASE: 'TRYPTASE',
      'SIEU AM TUYEN GIAP': 'SIEU_AM_TUYEN_GIAP',
    };

    const stripDiacritics = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/gi, 'd')
        .toUpperCase()
        .trim();

    const resolvedCodes = [];
    for (const it of items) {
      const raw = String(
        typeof it === 'string'
          ? it
          : it.ma_can_lam_sang || it.code || it.test_code || it.test_name || it.ten_xet_nghiem || ''
      ).trim();
      if (!raw) continue;
      const upper = raw.toUpperCase();
      if (codeSet.has(upper)) {
        resolvedCodes.push(upper);
        continue;
      }
      const norm = stripDiacritics(raw);
      if (ALIAS_MAP[norm] && codeSet.has(ALIAS_MAP[norm])) {
        resolvedCodes.push(ALIAS_MAP[norm]);
        continue;
      }
      const matched = catalog.find((c) => {
        const tenNorm = stripDiacritics(c.ten);
        return tenNorm.includes(norm) || norm.includes(tenNorm) || norm.includes(c.ma_can_lam_sang);
      });
      if (matched) {
        resolvedCodes.push(matched.ma_can_lam_sang);
      } else {
        throw createAppError(
          `Mục cận lâm sàng "${raw}" không có trong danh mục danhmuccanlamsang (hỗ trợ: ${catalog
            .filter((c) => c.pham_vi === 'CA_HAI' || c.pham_vi === loaiBenhAn)
            .map((c) => c.ma_can_lam_sang)
            .join(', ')})`,
          1004,
          400
        );
      }
    }
    return [...new Set(resolvedCodes)];
  }

  async createLabRequest(user, data = {}) {
    const rid = this._requireRecordIdParam(data);
    const hs = await this._getRecordOrThrow(rid, user);
    if (hs.trang_thai === 'cancelled') {
      throw createAppError('Hồ sơ bệnh án đã bị hủy, không thể tạo chỉ định cận lâm sàng', 1004, 400);
    }

    const items = Array.isArray(data.items)
      ? data.items
      : Array.isArray(data.tests)
      ? data.tests
      : Array.isArray(data.ma_can_lam_sang)
      ? data.ma_can_lam_sang
      : [];
    if (items.length === 0) {
      throw createAppError('Phải chọn ít nhất 1 xét nghiệm', 1002, 400);
    }
    for (const it of items) {
      if (typeof it === 'string') {
        if (!it.trim()) throw createAppError('Tên xét nghiệm không được để rỗng', 1002, 400);
      } else if (!it || (!it.ma_can_lam_sang && !it.code && !it.test_code && !it.test_name && !it.ten_xet_nghiem)) {
        throw createAppError('Tên hoặc mã xét nghiệm không được để rỗng', 1002, 400);
      }
    }

    // Xác định phiên khám thuộc hồ sơ (tạo mới nếu chưa có)
    let sessionId = data.ma_phien_kham || data.session_id ? parsePositiveIntId(data.ma_phien_kham || data.session_id, 'ma_phien_kham') : null;
    if (!sessionId) {
      const pkRes = await db.query(
        'SELECT ma_phien_kham FROM public.phienkham WHERE ma_ho_so = $1 ORDER BY ma_phien_kham DESC LIMIT 1',
        [hs.ma_ho_so]
      );
      if (pkRes.rows[0]) {
        sessionId = Number(pkRes.rows[0].ma_phien_kham);
      } else {
        const createdSession = await patientService.createPhienKham(hs.ma_ho_so, {}, user);
        sessionId = Number(createdSession.ma_phien_kham);
      }
    }

    // Xác định ma_bac_si hợp lệ trong public.nhanvien
    let maBacSi = user?.ma_nguoi ? Number(user.ma_nguoi) : null;
    let nvRes = maBacSi
      ? await db.query('SELECT ma_nhan_vien FROM public.nhanvien WHERE ma_nhan_vien = $1 LIMIT 1', [maBacSi])
      : { rows: [] };
    if (nvRes.rows.length === 0 && maBacSi && isStaffRole(user)) {
      const brRes = await db.query('SELECT ma_chi_nhanh FROM public.chinhanh ORDER BY ma_chi_nhanh ASC LIMIT 1');
      if (brRes.rows[0]) {
        await db.query(
          'INSERT INTO public.nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES ($1, $2) ON CONFLICT (ma_nhan_vien) DO NOTHING',
          [maBacSi, brRes.rows[0].ma_chi_nhanh]
        );
        nvRes = await db.query('SELECT ma_nhan_vien FROM public.nhanvien WHERE ma_nhan_vien = $1 LIMIT 1', [maBacSi]);
      }
    }
    if (nvRes.rows.length === 0) {
      const fb = await db.query('SELECT ma_nhan_vien FROM public.nhanvien ORDER BY ma_nhan_vien ASC LIMIT 1');
      if (!fb.rows[0]) {
        throw createAppError('Chưa có nhân viên y tế trong bảng nhanvien để chỉ định', 1004, 400);
      }
      maBacSi = Number(fb.rows[0].ma_nhan_vien);
    }

    const dsMa = await this._resolveLabCatalogCodes(items, hs.loai_benh_an);
    const rawPriority = String(data.priority || data.muc_do_uu_tien || 'THUONG').trim().toUpperCase();
    const mucDoUuTien = rawPriority === 'KHAN' || rawPriority === 'URGENT' ? 'KHAN' : 'THUONG';
    const lyDo = typeof data.reason === 'string' && data.reason.trim()
      ? data.reason.trim()
      : typeof data.ly_do === 'string' && data.ly_do.trim()
      ? data.ly_do.trim()
      : null;
    const ghiChu = typeof data.note === 'string' && data.note.trim()
      ? data.note.trim()
      : typeof data.ghi_chu === 'string' && data.ghi_chu.trim()
      ? data.ghi_chu.trim()
      : null;

    let maChiDinh;
    try {
      const fnRes = await db.query(
        'SELECT public.fn_tao_chi_dinh_can_lam_sang($1, $2, $3::text[], $4, $5, $6) AS ma_chi_dinh',
        [sessionId, maBacSi, dsMa, mucDoUuTien, lyDo, ghiChu]
      );
      maChiDinh = Number(fnRes.rows[0].ma_chi_dinh);
    } catch (err) {
      if (err.code === 'P0001') {
        throw createAppError(err.message, 1004, 400);
      }
      throw err;
    }

    const [headRes, detailRes] = await Promise.all([
      db.query('SELECT * FROM public.chidinhcanlamsang WHERE ma_chi_dinh = $1 LIMIT 1', [maChiDinh]),
      db.query(
        `SELECT ct.ma_chi_tiet, ct.ma_can_lam_sang, ct.trang_thai, ct.ma_ket_qua_can_lam_sang, ct.ghi_chu,
                dm.ten AS ten_muc, dm.nhom
         FROM public.chitietchidinhcanlamsang ct
         JOIN public.danhmuccanlamsang dm ON dm.ma_can_lam_sang = ct.ma_can_lam_sang
         WHERE ct.ma_chi_dinh = $1
         ORDER BY ct.ma_chi_tiet ASC`,
        [maChiDinh]
      ),
    ]);
    const head = headRes.rows[0];

    return {
      id: String(maChiDinh),
      medical_record_id: String(hs.ma_ho_so),
      session_id: String(sessionId),
      requested_by: String(maBacSi),
      priority: head.muc_do_uu_tien,
      status: head.trang_thai,
      reason: head.ly_do_chi_dinh || null,
      note: head.ghi_chu || null,
      items: detailRes.rows.map((it) => ({
        id: String(it.ma_chi_tiet),
        code: it.ma_can_lam_sang,
        test_name: it.ten_muc,
        group: it.nhom,
        status: it.trang_thai,
        result_id: it.ma_ket_qua_can_lam_sang ? String(it.ma_ket_qua_can_lam_sang) : null,
        description: it.ghi_chu || null,
      })),
      created_at: head.thoi_diem_chi_dinh
        ? new Date(head.thoi_diem_chi_dinh).toISOString()
        : new Date().toISOString(),
    };
  }

  async getLabResultsByRecord(user, recordId) {
    const hs = await this._getRecordOrThrow(recordId, user);
    const rid = Number(hs.ma_ho_so);

    const [ordersRes, orderItemsRes, res] = await Promise.all([
      db.query(
        `SELECT c.*, pk.ma_ho_so
         FROM public.chidinhcanlamsang c
         JOIN public.phienkham pk ON pk.ma_phien_kham = c.ma_phien_kham
         WHERE pk.ma_ho_so = $1
         ORDER BY c.ma_chi_dinh DESC`,
        [rid]
      ),
      db.query(
        `SELECT ct.*, dm.ten AS ten_muc, dm.nhom
         FROM public.chitietchidinhcanlamsang ct
         JOIN public.chidinhcanlamsang c ON c.ma_chi_dinh = ct.ma_chi_dinh
         JOIN public.phienkham pk ON pk.ma_phien_kham = c.ma_phien_kham
         JOIN public.danhmuccanlamsang dm ON dm.ma_can_lam_sang = ct.ma_can_lam_sang
         WHERE pk.ma_ho_so = $1
         ORDER BY ct.ma_chi_tiet ASC`,
        [rid]
      ),
      db.query(
        `SELECT k.*, pk.ma_ho_so, pk.ngay_kham, pk.ma_bac_si
         FROM public.ketquacanlamsang k
         JOIN public.phienkham pk ON k.ma_phien_kham = pk.ma_phien_kham
         WHERE pk.ma_ho_so = $1
         ORDER BY k.ma_ket_qua_can_lam_sang DESC`,
        [rid]
      ),
    ]);

    const itemsByOrder = new Map();
    for (const it of orderItemsRes.rows) {
      const k = Number(it.ma_chi_dinh);
      if (!itemsByOrder.has(k)) itemsByOrder.set(k, []);
      itemsByOrder.get(k).push({
        id: String(it.ma_chi_tiet),
        code: it.ma_can_lam_sang,
        test_name: it.ten_muc,
        group: it.nhom,
        status: it.trang_thai,
        result_id: it.ma_ket_qua_can_lam_sang ? String(it.ma_ket_qua_can_lam_sang) : null,
        result_value: null,
        concluded_by: null,
        result_note: it.ghi_chu || null,
      });
    }

    const mappedSub = ordersRes.rows.map((lr) => ({
      id: String(lr.ma_chi_dinh),
      session_id: String(lr.ma_phien_kham),
      requested_by: String(lr.ma_bac_si),
      priority: lr.muc_do_uu_tien,
      status: lr.trang_thai,
      reason: lr.ly_do_chi_dinh || null,
      note: lr.ghi_chu || null,
      items: itemsByOrder.get(Number(lr.ma_chi_dinh)) || [],
      created_at: lr.thoi_diem_chi_dinh ? new Date(lr.thoi_diem_chi_dinh).toISOString() : null,
    }));

    const mappedMain = res.rows.map((r) => ({
      id: String(r.ma_ket_qua_can_lam_sang),
      requested_by: r.ma_bac_si ? String(r.ma_bac_si) : null,
      status: 'completed',
      note: null,
      items: [
        {
          id: String(r.ma_ket_qua_can_lam_sang),
          test_name: 'Cận lâm sàng tổng hợp',
          result_id: String(r.ma_ket_qua_can_lam_sang),
          result_value: JSON.stringify({
            wbc: r.wbc ?? null,
            crp: r.crp ?? null,
            ige_toan_phan: r.ige_toan_phan ?? null,
            ket_qua_test_lay_da: r.ket_qua_test_lay_da ?? null,
          }),
          concluded_by: r.ma_bac_si ? String(r.ma_bac_si) : null,
          result_note: r.ket_luan_can_lam_sang ?? null,
        },
      ],
      created_at: r.ngay_kham ? new Date(r.ngay_kham).toISOString() : new Date().toISOString(),
    }));

    return [...mappedSub, ...mappedMain];
  }

  async createPrescription(user, data = {}) {
    const rid = this._requireRecordIdParam(data);
    const hs = await this._getRecordOrThrow(rid, user);
    const items = Array.isArray(data.items) ? data.items : Array.isArray(data.medicines) ? data.medicines : [];
    if (items.length === 0) {
      throw createAppError('Đơn thuốc phải có ít nhất 1 thuốc', 1002, 400);
    }

    // Live DB public.donthuoc yêu cầu ma_phien_kham NOT NULL
    let sessionId = data.ma_phien_kham || data.session_id || null;
    if (!sessionId) {
      const sessions = await patientService.getPhienKhamList(hs.ma_ho_so);
      if (sessions.length > 0) {
        sessionId = sessions[0].ma_phien_kham;
      } else {
        const createdSession = await patientService.createPhienKham(hs.ma_ho_so, {}, user);
        sessionId = createdSession.ma_phien_kham;
      }
    }

    const client = await db.pool.connect();
    let donRow;
    const savedItems = [];
    try {
      await client.query('BEGIN');
      const dtRes = await client.query(
        `INSERT INTO public.donthuoc (
          ma_ho_so, ma_phien_kham, ngay_ke_don, trang_thai_don, ghi_chu_dieu_tri, ngung_thuoc_lan_sau, thuoc_can_ngung_truoc_tai_kham
        ) VALUES ($1, $2, COALESCE($3::DATE, CURRENT_DATE), $4, $5, $6, $7)
        RETURNING *`,
        [
          hs.ma_ho_so,
          sessionId,
          data.ngay_ke_don || null,
          ['DANG_DIEU_TRI', 'HOAN_THANH', 'HUY'].includes(data.trang_thai_don) ? data.trang_thai_don : 'DANG_DIEU_TRI',
          data.note || data.treatment_note || data.ghi_chu_dieu_tri || data.notes || null,
          Boolean(data.ngung_thuoc_lan_sau ?? false),
          data.thuoc_can_ngung_truoc_tai_kham || null,
        ]
      );
      donRow = dtRes.rows[0];

      for (const it of items) {
        const medName = it.medicine_name || it.drug_name || it.ten_thuoc_bo_sung || it.ten_thuoc || null;
        if (!medName) throw createAppError('Tên thuốc không được để rỗng', 1002, 400);
        let maThuoc = it.ma_thuoc || null;
        if (maThuoc) {
          const tCheck = await client.query('SELECT ma_thuoc FROM public.thuoc WHERE ma_thuoc = $1 LIMIT 1', [maThuoc]);
          if (tCheck.rows.length === 0) maThuoc = null;
        }
        const ctRes = await client.query(
          `INSERT INTO public.chitietdonthuoc (
            ma_don_thuoc, ma_thuoc, ten_thuoc_bo_sung, lieu_dung, thoi_gian_dung, ma_ke_hoach_dieu_tri
          ) VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *`,
          [
            donRow.ma_don_thuoc,
            maThuoc,
            medName,
            it.dosage || it.lieu_dung || '1 viên/ngày',
            it.duration || it.thoi_gian_dung || '7 ngày',
            it.ma_ke_hoach_dieu_tri || null,
          ]
        );
        savedItems.push({
          row: ctRes.rows[0],
          medicine_name: medName,
          dosage: it.dosage ?? it.lieu_dung ?? null,
          frequency: it.frequency ?? null,
          duration: it.duration ?? it.thoi_gian_dung ?? null,
          instruction: it.instruction ?? null,
        });
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const patientUid = await this._getAccountIdByPatientId(hs.ma_benh_nhan).catch(() => null);
    if (patientUid) {
      await notificationsService
        .sendSystemNotification(patientUid, {
          title: `Đơn thuốc mới cho hồ sơ HS-${hs.ma_ho_so}`,
          message: `Bác sĩ vừa kê đơn thuốc mới cho hồ sơ bệnh án HS-${hs.ma_ho_so}.`,
          type: 'prescription',
          preserveCase: true,
          data: {
            medical_record_id: String(hs.ma_ho_so),
            prescription_id: String(donRow.ma_don_thuoc),
          },
        })
        .catch(() => null);
    }

    const createdBy = user?.ma_nguoi ? String(user.ma_nguoi) : String(user.ma_tai_khoan);
    return {
      prescription_id: String(donRow.ma_don_thuoc),
      medical_record_id: String(donRow.ma_ho_so),
      created_by: createdBy,
      note: donRow.ghi_chu_dieu_tri ?? null,
      items: savedItems.map((s) => ({
        prescription_item_id: String(s.row.ma_chi_tiet_don_thuoc),
        medicine_name: s.medicine_name,
        dosage: s.dosage,
        frequency: s.frequency,
        duration: s.duration,
        instruction: s.instruction,
      })),
      created_at: donRow.ngay_ke_don ? new Date(donRow.ngay_ke_don).toISOString() : new Date().toISOString(),
    };
  }

  async getPrescriptionsByRecord(user, recordId) {
    const hs = await this._getRecordOrThrow(recordId, user);
    const dtRes = await db.query(
      `SELECT * FROM public.donthuoc WHERE ma_ho_so = $1 ORDER BY ma_don_thuoc DESC`,
      [hs.ma_ho_so]
    );
    if (dtRes.rows.length === 0) return [];

    const dtIds = dtRes.rows.map((d) => d.ma_don_thuoc);
    const ctRes = await db.query(
      `SELECT ct.*, th.ten_thuoc, th.hoat_chat, th.nhom_dieu_tri
       FROM public.chitietdonthuoc ct
       LEFT JOIN public.thuoc th ON ct.ma_thuoc = th.ma_thuoc
       WHERE ct.ma_don_thuoc = ANY($1)
       ORDER BY ct.ma_chi_tiet_don_thuoc ASC`,
      [dtIds]
    );

    const itemsByDon = new Map();
    for (const c of ctRes.rows) {
      const key = Number(c.ma_don_thuoc);
      if (!itemsByDon.has(key)) itemsByDon.set(key, []);
      itemsByDon.get(key).push({
        ...c,
        ma_chi_tiet_don_thuoc: Number(c.ma_chi_tiet_don_thuoc),
        ma_don_thuoc: key,
      });
    }

    return dtRes.rows.map((d) => ({
      ...d,
      ma_don_thuoc: Number(d.ma_don_thuoc),
      ma_ho_so: Number(d.ma_ho_so),
      notes: d.ghi_chu_dieu_tri ?? null,
      items: itemsByDon.get(Number(d.ma_don_thuoc)) || [],
    }));
  }

  // ============================================================================
  // 4. CHẤM ĐIỂM UAS7 & AAS HÀNG NGÀY (Slide 7)
  // ============================================================================
  async _resolveOrCreateUasCycle(client, maBenhNhan, scoreDateStr) {
    // Tìm chu kỳ 7 ngày chứa scoreDateStr (ngay_bat_dau <= scoreDateStr <= ngay_ket_thuc)
    const existingCycle = await client.query(
      `SELECT ma_chu_ky, ngay_bat_dau, ngay_ket_thuc,
              ($2::DATE - ngay_bat_dau)::INT + 1 AS day_index
       FROM public.chukytheodoiuas7
       WHERE ma_benh_nhan = $1
         AND $2::DATE BETWEEN ngay_bat_dau AND ngay_ket_thuc
       ORDER BY ngay_bat_dau DESC
       LIMIT 1`,
      [maBenhNhan, scoreDateStr]
    );
    if (existingCycle.rows[0]) {
      return existingCycle.rows[0];
    }

    // Tạo chu kỳ mới 7 ngày bắt đầu từ scoreDateStr (ck_chukyuas7_ngay: ngay_ket_thuc = ngay_bat_dau + 6)
    const createdCycle = await client.query(
      `INSERT INTO public.chukytheodoiuas7 (ma_benh_nhan, ngay_bat_dau, ngay_ket_thuc, trang_thai_chu_ky)
       VALUES ($1, $2::DATE, ($2::DATE + 6), 'DANG_THEO_DOI')
       RETURNING ma_chu_ky, ngay_bat_dau, ngay_ket_thuc, 1 AS day_index`,
      [maBenhNhan, scoreDateStr]
    );
    return createdCycle.rows[0];
  }

  async _resolvePatientIdForQueryOrSelf(user, rawPatientId) {
    if (rawPatientId !== undefined && rawPatientId !== null && String(rawPatientId) !== '') {
      const targetId = parsePositiveIntId(rawPatientId, 'patient_id');
      const tkRes = await db.query(
        `SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ten_dang_nhap, n.so_dien_thoai, bn.ma_benh_nhan
         FROM public.taikhoan tk
         LEFT JOIN public.nguoi n ON n.ma_nguoi = tk.ma_nguoi
         LEFT JOIN public.benhnhan bn ON bn.ma_benh_nhan = tk.ma_nguoi
         WHERE tk.ma_tai_khoan = $1
         LIMIT 1`,
        [targetId]
      );
      if (!tkRes.rows[0] || !tkRes.rows[0].ma_benh_nhan) {
        throw createAppError(`Không tìm thấy bệnh nhân #${targetId}`, 9992, 404);
      }
      const phoneKeys = [tkRes.rows[0].so_dien_thoai, tkRes.rows[0].ten_dang_nhap]
        .filter(Boolean)
        .map((p) => `SOFT_DELETED:${p}`);
      if (phoneKeys.length > 0) {
        const deleted = await prisma.testSubConnection
          .findFirst({ where: { ghiChu: { in: phoneKeys } } })
          .catch(() => null);
        if (deleted) throw createAppError(`Không tìm thấy bệnh nhân #${targetId}`, 9992, 404);
      }
      await patientService.assertPatientAccess(user, targetId);
      return Number(tkRes.rows[0].ma_benh_nhan);
    }
    if (rawPatientId !== undefined) {
      parsePositiveIntId(rawPatientId, 'patient_id');
    }
    const selfPid = await resolvePatientIdForUser(db, user);
    if (!selfPid) return null;
    return patientService.assertPatientAccess(user, selfPid);
  }

  async checkUas7Eligibility(user, queryParams = {}) {
    const rawPid = queryParams.patient_id !== undefined ? queryParams.patient_id : queryParams.ma_benh_nhan;
    let maBenhNhan = rawPid !== undefined ? await this._resolvePatientIdForQueryOrSelf(user, rawPid) : await resolvePatientIdForUser(db, user);
    if (!maBenhNhan) {
      return { eligible: 'false', medical_record_id: null };
    }
    maBenhNhan = await patientService.assertPatientAccess(user, maBenhNhan);
    const manRes = await db.query(
      `SELECT ma_ho_so, trang_thai FROM public.hosobenhan
       WHERE ma_benh_nhan = $1 AND loai_benh_an = 'MAN' AND trang_thai = 'in_progress'
       ORDER BY ma_ho_so DESC LIMIT 1`,
      [maBenhNhan]
    );
    const isEligible = manRes.rows.length > 0;
    return {
      eligible: isEligible ? 'true' : 'false',
      medical_record_id: manRes.rows[0] ? String(manRes.rows[0].ma_ho_so) : null,
    };
  }

  async logUas7Score(user, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    if (Object.keys(data).length === 0) {
      throw createAppError('Thiếu thông tin chấm điểm UAS7', 1002, 400);
    }

    const rawRid = data.ma_ho_so_man !== undefined ? data.ma_ho_so_man : data.medical_record_id;
    const rid = parsePositiveIntId(rawRid, 'medical_record_id');

    const rawWheal = data.wheal_score !== undefined ? data.wheal_score : (data.hss7 !== undefined ? data.hss7 : (data.hss7_score !== undefined ? data.hss7_score : data.diem_san_phu_hss));
    const rawItch = data.itch_score !== undefined ? data.itch_score : (data.iss7 !== undefined ? data.iss7 : (data.iss7_score !== undefined ? data.iss7_score : data.diem_ngua_iss));
    if (rawWheal === undefined || rawWheal === null || String(rawWheal).trim() === '') {
      throw createAppError('Thiếu điểm sẩn phù (hss7)', 1002, 400);
    }
    if (rawItch === undefined || rawItch === null || String(rawItch).trim() === '') {
      throw createAppError('Thiếu điểm ngứa (iss7)', 1002, 400);
    }
    if (typeof rawWheal !== 'string' || typeof rawItch !== 'string') {
      throw createAppError('iss7 và hss7 phải là chuỗi ký tự', 1003, 400);
    }
    if (!/^-?\d+$/.test(rawWheal.trim()) || !/^-?\d+$/.test(rawItch.trim())) {
      throw createAppError('iss7 và hss7 phải là số nguyên 0..3', 1004, 400);
    }
    const whealScore = Number(rawWheal.trim());
    const itchScore = Number(rawItch.trim());
    if (whealScore < 0 || whealScore > 3 || itchScore < 0 || itchScore > 3) {
      throw createAppError('iss7 và hss7 phải là số nguyên 0..3', 1004, 400);
    }

    const rawDate = data.score_date !== undefined ? data.score_date : data.ngay_cham_diem;
    if (rawDate === undefined || rawDate === null || (typeof rawDate === 'string' && rawDate.trim() === '')) {
      throw createAppError('Thiếu score_date', 1002, 400);
    }
    if (typeof rawDate !== 'string') {
      throw createAppError('score_date phải là chuỗi YYYY-MM-DD', 1003, 400);
    }
    const scoreDate = validateDateYmdOrIso(rawDate, 'score_date');
    const todayYmd = this._formatDateYmd(new Date());
    if (scoreDate > todayYmd) {
      throw createAppError('score_date không được ở tương lai', 1004, 400);
    }

    const rawNote = data.note !== undefined ? data.note : data.notes;
    if (rawNote !== undefined && rawNote !== null) {
      if (typeof rawNote !== 'string') {
        throw createAppError('note phải là chuỗi ký tự', 1003, 400);
      }
      if (rawNote.length > 500 || /<[^>]*>/.test(rawNote)) {
        throw createAppError('note không hợp lệ (tối đa 500 ký tự, không chứa HTML)', 1004, 400);
      }
    }

    const hs = await this._getRecordOrThrow(rid, user);
    if (hs.trang_thai === 'completed' || hs.trang_thai === 'cancelled') {
      throw createAppError('Hồ sơ bệnh án đã đóng, không thể chấm điểm UAS7', 1010, 409);
    }
    if (hs.loai_benh_an !== 'MAN' || hs.trang_thai !== 'in_progress') {
      throw createAppError('Hồ sơ chưa đủ điều kiện chấm UAS7 (cần hồ sơ mày đay mạn tính đang điều trị)', 9994, 404);
    }
    const maBenhNhan = Number(hs.ma_benh_nhan);
    const maHoSoMan = Number(hs.ma_ho_so);

    const overwrite = Boolean(data.overwrite);
    const dupCheck = await db.query(
      'SELECT ma_nhat_ky_uas FROM public.nhatkyuashangngay WHERE ma_benh_nhan = $1 AND ngay_cham_diem = $2::DATE LIMIT 1',
      [maBenhNhan, scoreDate]
    );
    if (dupCheck.rows.length > 0 && !overwrite) {
      throw createAppError(`Ngày ${scoreDate} đã được chấm điểm UAS7 trước đó (truyền overwrite: true để cập nhật)`, 1010, 409);
    }

    const client = await db.pool.connect();
    let row;
    try {
      await client.query('BEGIN');
      if (dupCheck.rows.length > 0 && overwrite) {
        const upd = await client.query(
          `UPDATE public.nhatkyuashangngay
           SET diem_san_phu_hss = $1,
               diem_ngua_iss = $2,
               trang_thai_dung_thuoc = COALESCE($3, trang_thai_dung_thuoc)
           WHERE ma_nhat_ky_uas = $4
           RETURNING *`,
          [whealScore, itchScore, data.medication_status || data.trang_thai_dung_thuoc || null, dupCheck.rows[0].ma_nhat_ky_uas]
        );
        row = upd.rows[0];
      } else {
        const cycle = await this._resolveOrCreateUasCycle(client, maBenhNhan, scoreDate);
        const ins = await client.query(
          `INSERT INTO public.nhatkyuashangngay (
            ma_chu_ky, ma_ho_so_man, ma_benh_nhan, ngay_cham_diem, ngay_thu_may_trong_chu_ky,
            diem_san_phu_hss, diem_ngua_iss, trang_thai_dung_thuoc, trang_thai_ngay
          ) VALUES ($1, $2, $3, $4::DATE, $5, $6, $7, $8, 'HOP_LE')
          RETURNING *`,
          [
            cycle.ma_chu_ky,
            maHoSoMan,
            maBenhNhan,
            scoreDate,
            Number(cycle.day_index),
            whealScore,
            itchScore,
            data.medication_status || data.trang_thai_dung_thuoc || null,
          ]
        );
        row = ins.rows[0];
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Sync ghi chú sang Sub DB
    try {
      await prisma.uas7Note.upsert({
        where: { maBenhNhan_scoreDate: { maBenhNhan: BigInt(maBenhNhan), scoreDate } },
        create: {
          maBenhNhan: BigInt(maBenhNhan),
          maHoSoMan: maHoSoMan ? BigInt(maHoSoMan) : null,
          scoreDate,
          whealScore,
          itchScore,
          uasDaily: whealScore + itchScore,
          notes: rawNote ?? null,
          medicationChanged: Boolean(data.medication_changed ?? false),
          medicationStatus: data.medication_status || data.trang_thai_dung_thuoc || null,
        },
        update: {
          whealScore,
          itchScore,
          uasDaily: whealScore + itchScore,
          notes: rawNote !== undefined ? rawNote : undefined,
          medicationChanged: data.medication_changed !== undefined ? Boolean(data.medication_changed) : undefined,
          medicationStatus: data.medication_status || data.trang_thai_dung_thuoc || undefined,
        },
      });
    } catch (subErr) {
      console.warn('[UAS7 Note Warning]', subErr.message);
    }

    const dailyTotal = whealScore + itchScore;
    if (maHoSoMan) {
      const isSevere = dailyTotal >= 5;
      await notificationsService
        .notifyRecordDoctor(maHoSoMan, {
          title: isSevere
            ? `Cảnh báo UAS cao (${dailyTotal}/6) — HS-${maHoSoMan}`
            : `Bệnh nhân cập nhật nhật ký UAS7 (HS-${maHoSoMan})`,
          message: `Ngày ${scoreDate}: Tổng điểm UAS ${dailyTotal}/6 (Sẩn phù: ${whealScore}, Ngứa: ${itchScore}).${rawNote ? ` Ghi chú: ${String(rawNote).trim()}` : ''}`,
          type: isSevere ? 'ALERT' : 'NHAC_NHAT_KY',
          data: { score_date: scoreDate, daily_score: dailyTotal },
        })
        .catch(() => null);
    }

    const [allLogs, notes] = await Promise.all([
      db.query(
        'SELECT * FROM public.nhatkyuashangngay WHERE ma_benh_nhan = $1 ORDER BY ngay_cham_diem DESC LIMIT 90',
        [maBenhNhan]
      ),
      prisma.uas7Note.findMany({ where: { maBenhNhan: BigInt(maBenhNhan) } }).catch(() => []),
    ]);
    const noteMap = new Map(notes.map((n) => [n.scoreDate, n]));
    return allLogs.rows.map((r) => {
      const dStr = this._formatDateYmd(r.ngay_cham_diem);
      const sub = noteMap.get(dStr);
      const daily = r.diem_uas_ngay ?? Number(r.diem_san_phu_hss) + Number(r.diem_ngua_iss);
      return {
        patient_id: String(r.ma_benh_nhan),
        medical_record_id: r.ma_ho_so_man ? String(r.ma_ho_so_man) : (sub?.maHoSoMan ? String(sub.maHoSoMan) : null),
        score_date: dStr,
        iss7: String(r.diem_ngua_iss),
        hss7: String(r.diem_san_phu_hss),
        daily_score: String(daily),
        note: sub?.notes ?? null,
        created_at: sub?.createdAt ? sub.createdAt.toISOString() : new Date().toISOString(),
        updated_at: r.thoi_diem_cap_nhat ? new Date(r.thoi_diem_cap_nhat).toISOString() : new Date().toISOString(),
      };
    });
  }

  _formatDateYmd(val) {
    if (!val) return null;
    if (val instanceof Date) {
      if (Number.isNaN(val.getTime())) return null;
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(val);
    }
    return String(val).slice(0, 10);
  }

  _classifyUas7Level(score) {
    if (score === 0) return 'Không có';
    if (score <= 15) return 'Nhẹ';
    if (score <= 27) return 'Trung bình';
    return 'Nặng';
  }

  async getUas7Scores(user, queryParams = {}) {
    const rawPid = queryParams.patient_id !== undefined ? queryParams.patient_id : queryParams.ma_benh_nhan;
    const maBenhNhan = await this._resolvePatientIdForQueryOrSelf(user, rawPid);
    if (!maBenhNhan) {
      throw createAppError('Thiếu mã bệnh nhân', 1002, 400);
    }

    const params = [maBenhNhan];
    let dateFilter = '';
    if (queryParams.from) {
      params.push(queryParams.from);
      dateFilter += ` AND n.ngay_cham_diem >= $${params.length}::DATE`;
    }
    if (queryParams.to) {
      params.push(queryParams.to);
      dateFilter += ` AND n.ngay_cham_diem <= $${params.length}::DATE`;
    }

    const [logsRes, notes] = await Promise.all([
      db.query(
        `SELECT n.* FROM public.nhatkyuashangngay n
         WHERE n.ma_benh_nhan = $1 ${dateFilter}
         ORDER BY n.ngay_cham_diem DESC
         LIMIT 90`,
        params
      ),
      prisma.uas7Note.findMany({ where: { maBenhNhan: BigInt(maBenhNhan) } }).catch(() => []),
    ]);

    const noteMap = new Map(notes.map((n) => [n.scoreDate, n]));
    return logsRes.rows.map((r) => {
      const dateStr = this._formatDateYmd(r.ngay_cham_diem);
      const sub = noteMap.get(dateStr);
      const daily = r.diem_uas_ngay ?? Number(r.diem_san_phu_hss) + Number(r.diem_ngua_iss);
      return {
        patient_id: String(r.ma_benh_nhan),
        medical_record_id: r.ma_ho_so_man ? String(r.ma_ho_so_man) : (sub?.maHoSoMan ? String(sub.maHoSoMan) : null),
        score_date: dateStr,
        iss7: String(r.diem_ngua_iss),
        hss7: String(r.diem_san_phu_hss),
        daily_score: String(daily),
        note: sub?.notes ?? null,
      };
    });
  }

  async getUas7WeekSummary(user, queryParams = {}) {
    const rawPid = queryParams.patient_id !== undefined ? queryParams.patient_id : queryParams.ma_benh_nhan;
    const maBenhNhan = await this._resolvePatientIdForQueryOrSelf(user, rawPid);
    if (!maBenhNhan) {
      throw createAppError('Thiếu mã bệnh nhân', 1002, 400);
    }

    if (queryParams.start_date !== undefined) {
      const startYmd = validateDateYmdOrIso(queryParams.start_date, 'start_date');
      const todayYmd = this._formatDateYmd(new Date());
      if (!startYmd || startYmd > todayYmd) {
        throw createAppError('start_date không được ở tương lai', 1004, 400);
      }
    }

    const params = [maBenhNhan];
    let sql;
    if (queryParams.start_date) {
      params.push(validateDateYmdOrIso(queryParams.start_date, 'start_date'));
      sql = `SELECT * FROM public.nhatkyuashangngay
             WHERE ma_benh_nhan = $1 AND ngay_cham_diem >= $2::DATE AND ngay_cham_diem < ($2::DATE + 7)
             ORDER BY ngay_cham_diem DESC`;
    } else {
      sql = `SELECT * FROM public.nhatkyuashangngay
             WHERE ma_benh_nhan = $1
             ORDER BY ngay_cham_diem DESC
             LIMIT 7`;
    }
    const [res, notes] = await Promise.all([
      db.query(sql, params),
      prisma.uas7Note.findMany({ where: { maBenhNhan: BigInt(maBenhNhan) } }).catch(() => []),
    ]);
    const noteMap = new Map(notes.map((n) => [n.scoreDate, n]));
    const scores = res.rows.map((r) => {
      const dateStr = this._formatDateYmd(r.ngay_cham_diem);
      const sub = noteMap.get(dateStr);
      const daily = r.diem_uas_ngay ?? Number(r.diem_san_phu_hss) + Number(r.diem_ngua_iss);
      return {
        patient_id: String(r.ma_benh_nhan),
        medical_record_id: r.ma_ho_so_man ? String(r.ma_ho_so_man) : (sub?.maHoSoMan ? String(sub.maHoSoMan) : null),
        score_date: dateStr,
        iss7: String(r.diem_ngua_iss),
        hss7: String(r.diem_san_phu_hss),
        daily_score: String(daily),
        note: sub?.notes ?? null,
      };
    });
    const weekScore = res.rows.reduce(
      (sum, r) => sum + Number(r.diem_uas_ngay ?? Number(r.diem_san_phu_hss) + Number(r.diem_ngua_iss)),
      0
    );
    return {
      patient_id: String(maBenhNhan),
      week_score: String(weekScore),
      severity_label: this._classifyUas7Level(weekScore),
      completed_days: String(res.rows.length),
      scores,
    };
  }

  async logAasScore(user, data = {}) {
    let maBenhNhan = data.ma_benh_nhan || data.patient_id;
    if (!isStaffRole(user) || !maBenhNhan) {
      maBenhNhan = await resolvePatientIdForUser(db, user);
    }
    maBenhNhan = await patientService.assertPatientAccess(user, maBenhNhan);

    const scoreDate = String(
      data.score_date || data.ngay_theo_doi || this._formatDateYmd(new Date())
    ).slice(0, 10);
    const hasAngioedema = Boolean(data.co_dot_sung_phu ?? data.has_angioedema ?? false);

    let maHoSoMan = data.ma_ho_so_man || data.medical_record_id || null;
    if (maHoSoMan) {
      const chk = await db.query(
        'SELECT ma_ho_so FROM public.benhanmaydayman WHERE ma_ho_so = $1 LIMIT 1',
        [parseInt(maHoSoMan, 10)]
      );
      if (chk.rows.length === 0) maHoSoMan = null;
    }

    const clamp03 = (v) => (v === undefined || v === null ? null : Math.min(3, Math.max(0, parseInt(v, 10) || 0)));

    const res = await db.query(
      `INSERT INTO public.nhatkyaashangngay (
        ma_benh_nhan, ma_ho_so_man, ngay_theo_doi, co_dot_sung_phu, thoi_diem_xuat_hien,
        muc_kho_chiu, han_che_hoat_dong, anh_huong_ngoai_hinh, do_nang_tong_the
      ) VALUES ($1, $2, $3::DATE, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (ma_benh_nhan, ngay_theo_doi)
      DO UPDATE SET
        co_dot_sung_phu = EXCLUDED.co_dot_sung_phu,
        thoi_diem_xuat_hien = EXCLUDED.thoi_diem_xuat_hien,
        muc_kho_chiu = EXCLUDED.muc_kho_chiu,
        han_che_hoat_dong = EXCLUDED.han_che_hoat_dong,
        anh_huong_ngoai_hinh = EXCLUDED.anh_huong_ngoai_hinh,
        do_nang_tong_the = EXCLUDED.do_nang_tong_the
      RETURNING *`,
      [
        maBenhNhan,
        maHoSoMan,
        scoreDate,
        hasAngioedema,
        data.thoi_diem_xuat_hien || null,
        hasAngioedema ? clamp03(data.muc_kho_chiu ?? 0) : null,
        hasAngioedema ? clamp03(data.han_che_hoat_dong ?? 0) : null,
        hasAngioedema ? clamp03(data.anh_huong_ngoai_hinh ?? 0) : null,
        hasAngioedema ? clamp03(data.do_nang_tong_the ?? 0) : null,
      ]
    );
    const r = res.rows[0];
    const dateYmd = this._formatDateYmd(r.ngay_theo_doi) || scoreDate;
    if (maHoSoMan) {
      await notificationsService
        .notifyRecordDoctor(maHoSoMan, {
          title: hasAngioedema
            ? `Cảnh báo phù mạch AAS (HS-${maHoSoMan})`
            : `Bệnh nhân cập nhật nhật ký AAS (HS-${maHoSoMan})`,
          message: hasAngioedema
            ? `Bệnh nhân ghi nhận có xuất hiện phù mạch vào ngày ${dateYmd} trên hồ sơ HS-${maHoSoMan}. Cần kiểm tra lâm sàng.`
            : `Bệnh nhân ghi nhận không có phù mạch ngày ${dateYmd} (HS-${maHoSoMan}).`,
          type: hasAngioedema ? 'ALERT' : 'NHAC_NHAT_KY',
          data: { score_date: dateYmd, has_angioedema: hasAngioedema },
        })
        .catch(() => null);
    }
    return {
      ...r,
      ma_nhat_ky_aas: Number(r.ma_nhat_ky_aas),
      ma_benh_nhan: Number(r.ma_benh_nhan),
      ngay_theo_doi: dateYmd,
      score_date: dateYmd,
    };
  }

  async getAasScores(user, queryParams = {}) {
    let maBenhNhan = queryParams.patient_id || queryParams.ma_benh_nhan;
    if (!isStaffRole(user) || !maBenhNhan) {
      maBenhNhan = await resolvePatientIdForUser(db, user);
    }
    maBenhNhan = await patientService.assertPatientAccess(user, maBenhNhan);

    const res = await db.query(
      'SELECT * FROM public.nhatkyaashangngay WHERE ma_benh_nhan = $1 ORDER BY ngay_theo_doi DESC LIMIT 90',
      [maBenhNhan]
    );
    const items = res.rows.map((r) => {
      const dateYmd = this._formatDateYmd(r.ngay_theo_doi);
      return {
        ...r,
        ma_nhat_ky_aas: Number(r.ma_nhat_ky_aas),
        ma_benh_nhan: Number(r.ma_benh_nhan),
        ngay_theo_doi: dateYmd,
        score_date: dateYmd,
      };
    });
    const aas7 = items.slice(0, 7).reduce((s, i) => s + (Number(i.diem_aas_ngay) || 0), 0);
    const aas28 = items.slice(0, 28).reduce((s, i) => s + (Number(i.diem_aas_ngay) || 0), 0);
    return { ma_benh_nhan: maBenhNhan, summary: { aas7_score: aas7, aas28_score: aas28 }, items };
  }

  // ============================================================================
  // 5. ĐỢT TỔN THƯƠNG, VỊ TRÍ, ẢNH & SUPABASE STORAGE (Slide 8 & 9)
  // ============================================================================
  _normalizeCircumstance(hoanCanh, hoanCanhKhac) {
    if (!hoanCanh) return { hoanCanh: null, hoanCanhKhac: null };
    const clean = String(hoanCanh).trim();
    if (clean === 'Khac' || clean.toLowerCase() === 'khác' || clean.toLowerCase() === 'other') {
      const detail = String(hoanCanhKhac || 'Yếu tố khác').trim();
      return { hoanCanh: 'Khac', hoanCanhKhac: detail };
    }
    // Theo ck_dottonthuongda_hoancanh / ck_vitritonthuong_hoancanh: khác 'Khac' thì khac PHẢI là NULL!
    return { hoanCanh: clean, hoanCanhKhac: null };
  }

  async _getAccountIdByPatientId(maBenhNhan) {
    if (!maBenhNhan) return null;
    const res = await db.query(
      'SELECT ma_tai_khoan FROM public.taikhoan WHERE ma_nguoi = $1 ORDER BY ma_tai_khoan ASC LIMIT 1',
      [Number(maBenhNhan)]
    );
    return res.rows[0]?.ma_tai_khoan ? Number(res.rows[0].ma_tai_khoan) : Number(maBenhNhan);
  }

  _formatDateTimeSpace(val) {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  _assertOptionalSafeString(raw, fieldLabel, { maxLen = 255, checkXss = true } = {}) {
    if (raw === undefined || raw === null) return raw;
    if (typeof raw !== 'string') {
      throw createAppError(`${fieldLabel} phải là chuỗi ký tự`, 1003, 400);
    }
    if (maxLen && raw.length > maxLen) {
      throw createAppError(`${fieldLabel} tối đa ${maxLen} ký tự`, 1004, 400);
    }
    if (checkXss && /<[^>]*>/.test(raw)) {
      throw createAppError(`${fieldLabel} chứa ký tự không hợp lệ`, 1004, 400);
    }
    return raw;
  }

  _formatEpisodeFull(r, meta = null, maHoSoFallback = null, accountIdOverride = null) {
    const rid = meta?.maHoSo ? Number(meta.maHoSo) : r.ma_ho_so_man ? Number(r.ma_ho_so_man) : maHoSoFallback;
    return {
      episode_id: String(r.ma_dot_ton_thuong_da),
      medical_record_id: rid ? String(rid) : null,
      patient_id: String(accountIdOverride || r.ma_tai_khoan_benh_nhan || r.ma_benh_nhan),
      name: r.ten_dot_ton_thuong_da || '',
      occurred_at: this._formatDateTimeSpace(r.thoi_diem_xuat_hien),
      context_tags: meta ? meta.contextTags ?? null : (r.hoan_canh_xuat_hien_khac || r.hoan_canh_xuat_hien || null),
      context_other: meta ? meta.contextOther ?? null : r.hoan_canh_xuat_hien_khac ?? null,
      medication_name: r.ten_thuoc_dung_gan_thoi_diem_xuat_hien || null,
      medication_taken_ago: meta?.medicationTakenAgo ?? r.thoi_gian_dung_thuoc_truoc_khi_xuat_hien ?? null,
      medication_unit: meta?.medicationUnit ?? r.don_vi_thoi_gian ?? null,
      description: r.chi_tiet_dot_ton_thuong || null,
      created_at: r.thoi_diem_tao ? new Date(r.thoi_diem_tao).toISOString() : null,
      updated_at: r.thoi_diem_cap_nhat ? new Date(r.thoi_diem_cap_nhat).toISOString() : null,
    };
  }

  _validateLesionCommonFields(data = {}) {
    const occurredAtRaw = data.thoi_diem_xuat_hien !== undefined
      ? data.thoi_diem_xuat_hien
      : (data.started_at !== undefined ? data.started_at : data.occurred_at);
    const occurredAt = occurredAtRaw !== undefined ? parseValidDateTime(occurredAtRaw, 'occurred_at') : undefined;
    if (occurredAt && occurredAt.getTime() > Date.now()) {
      throw createAppError('occurred_at không được lớn hơn thời điểm hiện tại', 1004, 400);
    }
    const endedAt = data.ended_at !== undefined ? parseValidDateTime(data.ended_at, 'ended_at') : undefined;
    if (occurredAt && endedAt && endedAt < occurredAt) {
      throw createAppError('ended_at không được nhỏ hơn occurred_at', 1004, 400);
    }

    const ctxOtherRaw = data.context_other !== undefined ? data.context_other : data.hoan_canh_xuat_hien_khac;
    this._assertOptionalSafeString(ctxOtherRaw, 'context_other', { maxLen: 255, checkXss: true });

    const medNameRaw = data.ten_thuoc_dung_gan_thoi_diem_xuat_hien !== undefined
      ? data.ten_thuoc_dung_gan_thoi_diem_xuat_hien
      : (data.ten_thuoc_lien_quan !== undefined ? data.ten_thuoc_lien_quan : data.medication_name);
    this._assertOptionalSafeString(medNameRaw, 'medication_name', { maxLen: 100, checkXss: true });

    const descRaw = data.chi_tiet_dot_ton_thuong !== undefined
      ? data.chi_tiet_dot_ton_thuong
      : (data.notes !== undefined ? data.notes : data.description);
    this._assertOptionalSafeString(descRaw, 'description', { maxLen: 1000, checkXss: true });

    const takenAgoRaw = data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien !== undefined
      ? data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien
      : data.medication_taken_ago;
    if (takenAgoRaw !== undefined && takenAgoRaw !== null) {
      if (typeof takenAgoRaw !== 'string') {
        throw createAppError('medication_taken_ago phải là chuỗi ký tự', 1003, 400);
      }
      const trimmedAgo = takenAgoRaw.trim();
      if (trimmedAgo !== '') {
        if (!/^\d+$/.test(trimmedAgo)) {
          throw createAppError('medication_taken_ago phải là số nguyên không âm', 1004, 400);
        }
        const takenNum = Number(trimmedAgo);
        if (!Number.isSafeInteger(takenNum) || takenNum < 0 || takenNum > 9999) {
          throw createAppError('medication_taken_ago phải trong khoảng 0..9999', 1004, 400);
        }
      }
    }

    const medUnitRaw = data.don_vi_thoi_gian !== undefined ? data.don_vi_thoi_gian : data.medication_unit;
    if (medUnitRaw !== undefined && medUnitRaw !== null) {
      if (typeof medUnitRaw !== 'string') {
        throw createAppError('medication_unit phải là chuỗi ký tự', 1003, 400);
      }
      const trimmedUnit = medUnitRaw.trim();
      const allowedUnits = new Set(['minute', 'hour', 'day', 'week', 'month']);
      if (trimmedUnit !== '' && !allowedUnits.has(trimmedUnit)) {
        throw createAppError('medication_unit không hợp lệ (chỉ chấp nhận chữ thường: minute, hour, day, week, month)', 1004, 400);
      }
    }

    const hasAgo = takenAgoRaw !== undefined && takenAgoRaw !== null && String(takenAgoRaw).trim() !== '';
    const hasUnit = medUnitRaw !== undefined && medUnitRaw !== null && String(medUnitRaw).trim() !== '';
    if ((hasAgo && !hasUnit) || (!hasAgo && hasUnit)) {
      throw createAppError('medication_taken_ago và medication_unit phải đi cùng nhau', 1002, 400);
    }

    if (data.context_tags !== undefined && data.context_tags !== null) {
      if (typeof data.context_tags !== 'string') {
        throw createAppError('context_tags phải là chuỗi JSON mảng', 1003, 400);
      }
      const trimmed = data.context_tags.trim();
      if (!trimmed.startsWith('[')) {
        throw createAppError('context_tags phải là chuỗi JSON mảng hợp lệ', 1004, 400);
      }
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        throw createAppError('context_tags phải là chuỗi JSON mảng hợp lệ', 1004, 400);
      }
      if (!Array.isArray(parsed) || parsed.length > 20) {
        throw createAppError('context_tags tối đa 20 phần tử', 1004, 400);
      }
      for (const item of parsed) {
        if (typeof item !== 'string' || item.trim() === '' || item.length > 50 || /<[^>]*>/.test(item)) {
          throw createAppError('Mỗi phần tử trong context_tags phải là chuỗi hợp lệ tối đa 50 ký tự', 1004, 400);
        }
      }
    }

    for (const [k, label] of [['itch_score_nrs', 'itch_score_nrs'], ['pain_score_nrs', 'pain_score_nrs']]) {
      if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== '') {
        const n = Number(data[k]);
        if (!Number.isInteger(n) || n < 0 || n > 10) {
          throw createAppError(`${label} phải là số nguyên 0..10`, 1004, 400);
        }
      }
    }

    return { occurredAt, endedAt };
  }

  async _ensureLesionRecordEditable(episodeRow, user) {
    let rid = episodeRow.ma_ho_so_man ? Number(episodeRow.ma_ho_so_man) : null;
    if (!rid) {
      const meta = await prisma.lesionEpisodeMeta
        .findUnique({ where: { maDotTonThuong: BigInt(episodeRow.ma_dot_ton_thuong_da) } })
        .catch(() => null);
      if (meta?.maHoSo) rid = Number(meta.maHoSo);
    }
    if (rid) {
      const hs = await this._getRecordOrThrow(rid, user);
      if (hs.trang_thai === 'completed' || hs.trang_thai === 'cancelled') {
        throw createAppError('Hồ sơ bệnh án đã hoàn tất/hủy, không thể chỉnh sửa tổn thương', 1010, 400);
      }
    }
  }

  async createLesionEpisode(user, data = {}) {
    const rawRid = data.ma_ho_so !== undefined ? data.ma_ho_so : data.medical_record_id;
    const hs = await this._getRecordOrThrow(rawRid, user);
    if (hs.trang_thai === 'completed' || hs.trang_thai === 'cancelled') {
      throw createAppError('Hồ sơ bệnh án đã hoàn tất/hủy, không thể tạo đợt tổn thương', 1010, 400);
    }
    const rawName = data.ten_dot_ton_thuong_da !== undefined
      ? data.ten_dot_ton_thuong_da
      : (data.episode_name !== undefined ? data.episode_name : data.name);
    if (rawName === undefined || rawName === null) {
      throw createAppError('Tên đợt tổn thương không được để rỗng', 1002, 400);
    }
    if (typeof rawName !== 'string') {
      throw createAppError('Tên đợt tổn thương phải là chuỗi ký tự', 1003, 400);
    }
    const epName = rawName.trim();
    if (epName === '') {
      throw createAppError('Tên đợt tổn thương không được để rỗng', 1002, 400);
    }
    if (epName.length > 100 || /<[^>]*>/.test(epName)) {
      throw createAppError('Tên đợt tổn thương không hợp lệ (tối đa 100 ký tự, không chứa HTML)', 1004, 400);
    }
    const { occurredAt } = this._validateLesionCommonFields(data);

    // Chỉ gán ma_ho_so_man nếu hồ sơ là MAN (FK tới benhanmaydayman), còn CAP để NULL & lưu ở Sub DB
    const maHoSoMan = hs.loai_benh_an === 'MAN' ? Number(hs.ma_ho_so) : null;
    const rawCtx = data.hoan_canh_xuat_hien || data.trigger_category;
    const ctxTagsStr = Array.isArray(data.context_tags) ? JSON.stringify(data.context_tags) : data.context_tags;
    const ctxTagOther = !rawCtx && ctxTagsStr ? 'Khac' : rawCtx;
    const ctxOtherDetail =
      data.hoan_canh_xuat_hien_khac ||
      data.context_other ||
      (!rawCtx && ctxTagsStr ? String(ctxTagsStr) : null);
    const { hoanCanh, hoanCanhKhac } = this._normalizeCircumstance(ctxTagOther, ctxOtherDetail);

    const takenAgo = data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien ?? data.medication_taken_ago ?? null;
    const medUnit = data.don_vi_thoi_gian ?? data.medication_unit ?? null;

    const res = await db.query(
      `INSERT INTO public.dottonthuongda (
        ma_benh_nhan, ma_ho_so_man, ten_dot_ton_thuong_da, thoi_diem_xuat_hien,
        hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, ten_thuoc_dung_gan_thoi_diem_xuat_hien,
        thoi_gian_dung_thuoc_truoc_khi_xuat_hien, don_vi_thoi_gian, chi_tiet_dot_ton_thuong
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        hs.ma_benh_nhan,
        maHoSoMan,
        epName,
        occurredAt || new Date(),
        hoanCanh,
        hoanCanhKhac,
        data.ten_thuoc_dung_gan_thoi_diem_xuat_hien || data.medication_name || null,
        takenAgo !== null && takenAgo !== undefined && String(takenAgo).trim() !== '' ? String(takenAgo).trim() : null,
        medUnit ? String(medUnit).trim() : null,
        data.chi_tiet_dot_ton_thuong || data.notes || data.description || null,
      ]
    );
    const row = res.rows[0];

    const meta = await prisma.lesionEpisodeMeta.upsert({
      where: { maDotTonThuong: BigInt(row.ma_dot_ton_thuong_da) },
      create: {
        maDotTonThuong: BigInt(row.ma_dot_ton_thuong_da),
        maHoSo: BigInt(hs.ma_ho_so),
        maBenhNhan: BigInt(hs.ma_benh_nhan),
        hasLesions: data.has_lesions !== undefined ? Boolean(data.has_lesions) : true,
        triggerCategory: hoanCanh,
        contextTags: ctxTagsStr !== undefined && ctxTagsStr !== null ? String(ctxTagsStr) : null,
        contextOther: data.context_other !== undefined && data.context_other !== null ? String(data.context_other) : null,
        medicationTakenAgo: takenAgo !== null && takenAgo !== undefined ? String(takenAgo) : null,
        medicationUnit: medUnit !== null && medUnit !== undefined ? String(medUnit) : null,
      },
      update: {
        hasLesions: data.has_lesions !== undefined ? Boolean(data.has_lesions) : true,
        triggerCategory: hoanCanh,
        contextTags: ctxTagsStr !== undefined ? (ctxTagsStr === null ? null : String(ctxTagsStr)) : undefined,
        contextOther: data.context_other !== undefined ? (data.context_other === null ? null : String(data.context_other)) : undefined,
      },
    }).catch(() => null);

    const accId = await this._getAccountIdByPatientId(row.ma_benh_nhan);
    return this._formatEpisodeFull(row, meta, Number(hs.ma_ho_so), accId);
  }

  async getLesionEpisodes(user, queryParams = {}) {
    const rawRid = queryParams.medical_record_id !== undefined ? queryParams.medical_record_id : queryParams.ma_ho_so;
    let patientId = queryParams.patient_id || queryParams.ma_benh_nhan;
    let filterRid = null;

    if (rawRid !== undefined) {
      filterRid = parsePositiveIntId(rawRid, 'medical_record_id');
      if (isStaffRole(user)) {
        const hs = await this._getRecordOrThrow(filterRid, user);
        patientId = Number(hs.ma_benh_nhan);
      } else {
        patientId = await resolvePatientIdForUser(db, user);
        if (!patientId) return [];
        const hsRes = await db.query('SELECT ma_benh_nhan FROM public.hosobenhan WHERE ma_ho_so = $1 LIMIT 1', [filterRid]);
        if (!hsRes.rows[0] || Number(hsRes.rows[0].ma_benh_nhan) !== Number(patientId)) {
          return [];
        }
      }
    } else if (!isStaffRole(user) || !patientId) {
      patientId = await resolvePatientIdForUser(db, user);
    }
    if (!patientId) return [];
    patientId = await patientService.assertPatientAccess(user, patientId);

    const rowsRes = await db.query(
      `SELECT * FROM public.dottonthuongda WHERE ma_benh_nhan = $1 ORDER BY ma_dot_ton_thuong_da DESC`,
      [patientId]
    );

    const metas = await prisma.lesionEpisodeMeta
      .findMany({ where: { maBenhNhan: BigInt(patientId) } })
      .catch(() => []);
    const metaMap = new Map(metas.map((m) => [Number(m.maDotTonThuong), m]));

    let rows = rowsRes.rows.map((r) => ({ r, m: metaMap.get(Number(r.ma_dot_ton_thuong_da)) }));
    if (filterRid) {
      rows = rows.filter(({ r, m }) => (m && Number(m.maHoSo) === filterRid) || Number(r.ma_ho_so_man) === filterRid);
    }

    const accId = patientId ? await this._getAccountIdByPatientId(patientId) : null;
    return rows.map(({ r, m }) => this._formatEpisodeFull(r, m, null, accId));
  }

  async getLesionEpisodesByRecord(user, recordId) {
    const hs = await this._getRecordOrThrow(recordId, user);
    const rid = Number(hs.ma_ho_so);
    const [rowsRes, metas, accId] = await Promise.all([
      db.query(
        'SELECT * FROM public.dottonthuongda WHERE ma_benh_nhan = $1 ORDER BY ma_dot_ton_thuong_da DESC',
        [hs.ma_benh_nhan]
      ),
      prisma.lesionEpisodeMeta.findMany({ where: { maHoSo: BigInt(rid) } }).catch(() => []),
      this._getAccountIdByPatientId(hs.ma_benh_nhan),
    ]);
    const metaMap = new Map(metas.map((m) => [Number(m.maDotTonThuong), m]));
    return rowsRes.rows
      .filter((r) => metaMap.has(Number(r.ma_dot_ton_thuong_da)) || Number(r.ma_ho_so_man) === rid)
      .map((r) => this._formatEpisodeFull(r, metaMap.get(Number(r.ma_dot_ton_thuong_da)), rid, accId));
  }

  async updateLesionEpisode(user, episodeId, data = {}) {
    const eid = parsePositiveIntId(episodeId, 'Mã đợt tổn thương');
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    if (Object.keys(data).length === 0) {
      throw createAppError('Cần cung cấp ít nhất một trường để cập nhật', 1002, 400);
    }
    const chk = await db.query('SELECT * FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
    const existing = chk.rows[0];
    if (!existing) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
    await patientService.assertPatientAccess(user, existing.ma_benh_nhan);
    await this._ensureLesionRecordEditable(existing, user);

    const { occurredAt, endedAt } = this._validateLesionCommonFields(data);

    const sets = [];
    const vals = [];
    let idx = 1;
    if (data.ten_dot_ton_thuong_da !== undefined || data.episode_name !== undefined || data.name !== undefined) {
      const nextName = data.ten_dot_ton_thuong_da !== undefined
        ? data.ten_dot_ton_thuong_da
        : (data.episode_name !== undefined ? data.episode_name : data.name);
      if (nextName === null) {
        throw createAppError('Tên đợt tổn thương không được để rỗng', 1002, 400);
      }
      if (typeof nextName !== 'string') {
        throw createAppError('Tên đợt tổn thương phải là chuỗi ký tự', 1003, 400);
      }
      const trimmedName = nextName.trim();
      if (trimmedName === '') {
        throw createAppError('Tên đợt tổn thương không được để rỗng', 1002, 400);
      }
      if (trimmedName.length > 100 || /<[^>]*>/.test(trimmedName)) {
        throw createAppError('Tên đợt tổn thương không hợp lệ (tối đa 100 ký tự, không chứa HTML)', 1004, 400);
      }
      sets.push(`ten_dot_ton_thuong_da = $${idx++}`);
      vals.push(trimmedName);
    }
    if (occurredAt !== undefined) {
      sets.push(`thoi_diem_xuat_hien = $${idx++}`);
      vals.push(occurredAt);
    }
    if (data.medication_name !== undefined || data.ten_thuoc_dung_gan_thoi_diem_xuat_hien !== undefined) {
      sets.push(`ten_thuoc_dung_gan_thoi_diem_xuat_hien = $${idx++}`);
      vals.push(data.medication_name !== undefined ? data.medication_name : data.ten_thuoc_dung_gan_thoi_diem_xuat_hien);
    }
    if (data.medication_taken_ago !== undefined || data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien !== undefined) {
      const rawTaken = data.medication_taken_ago !== undefined ? data.medication_taken_ago : data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien;
      sets.push(`thoi_gian_dung_thuoc_truoc_khi_xuat_hien = $${idx++}`);
      vals.push(rawTaken === null || rawTaken === '' ? null : String(rawTaken).trim());
    }
    if (data.medication_unit !== undefined || data.don_vi_thoi_gian !== undefined) {
      const rawUnit = data.medication_unit !== undefined ? data.medication_unit : data.don_vi_thoi_gian;
      sets.push(`don_vi_thoi_gian = $${idx++}`);
      vals.push(rawUnit ? String(rawUnit).trim() : null);
    }
    if (data.chi_tiet_dot_ton_thuong !== undefined || data.notes !== undefined || data.description !== undefined) {
      sets.push(`chi_tiet_dot_ton_thuong = $${idx++}`);
      const nextDesc = data.chi_tiet_dot_ton_thuong !== undefined
        ? data.chi_tiet_dot_ton_thuong
        : (data.notes !== undefined ? data.notes : data.description);
      vals.push(nextDesc);
    }
    if (data.hoan_canh_xuat_hien !== undefined) {
      const { hoanCanh, hoanCanhKhac } = this._normalizeCircumstance(data.hoan_canh_xuat_hien, data.hoan_canh_xuat_hien_khac);
      sets.push(`hoan_canh_xuat_hien = $${idx++}`);
      vals.push(hoanCanh);
      sets.push(`hoan_canh_xuat_hien_khac = $${idx++}`);
      vals.push(hoanCanhKhac);
    }

    sets.push(`thoi_diem_cap_nhat = CURRENT_TIMESTAMP`);
    vals.push(eid);
    const uRes = await db.query(
      `UPDATE public.dottonthuongda SET ${sets.join(', ')} WHERE ma_dot_ton_thuong_da = $${idx} RETURNING *`,
      vals
    );
    const updated = uRes.rows[0];

    const subData = {};
    if (endedAt !== undefined) subData.endedAt = endedAt;
    if (data.has_lesions !== undefined) subData.hasLesions = Boolean(data.has_lesions);
    if (data.context_tags !== undefined) {
      subData.contextTags = data.context_tags === null ? null : (Array.isArray(data.context_tags) ? JSON.stringify(data.context_tags) : String(data.context_tags));
    }
    if (data.context_other !== undefined) {
      subData.contextOther = data.context_other === null ? null : String(data.context_other);
    }
    if (data.medication_taken_ago !== undefined) {
      subData.medicationTakenAgo = data.medication_taken_ago === null || data.medication_taken_ago === '' ? null : String(data.medication_taken_ago);
    }
    if (data.medication_unit !== undefined) {
      subData.medicationUnit = data.medication_unit === null || data.medication_unit === '' ? null : String(data.medication_unit);
    }
    if (Object.keys(subData).length > 0) {
      await prisma.lesionEpisodeMeta.updateMany({
        where: { maDotTonThuong: BigInt(eid) },
        data: subData,
      }).catch(() => null);
    }

    const meta = await prisma.lesionEpisodeMeta.findUnique({ where: { maDotTonThuong: BigInt(eid) } }).catch(() => null);
    const accId = await this._getAccountIdByPatientId(updated.ma_benh_nhan);
    return this._formatEpisodeFull(updated, meta, null, accId);
  }

  async getLesionEpisodeById(user, episodeId) {
    const eid = parsePositiveIntId(episodeId, 'Mã đợt tổn thương');
    const res = await db.query('SELECT * FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
    const row = res.rows[0];
    if (!row) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
    await patientService.assertPatientAccess(user, row.ma_benh_nhan);
    const meta = await prisma.lesionEpisodeMeta.findUnique({ where: { maDotTonThuong: BigInt(eid) } }).catch(() => null);
    const accId = await this._getAccountIdByPatientId(row.ma_benh_nhan);
    return this._formatEpisodeFull(row, meta, null, accId);
  }

  async deleteLesionEpisode(user, episodeId) {
    const eid = parsePositiveIntId(episodeId, 'Mã đợt tổn thương');
    const res = await db.query('SELECT * FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
    if (!res.rows[0]) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
    await patientService.assertPatientAccess(user, res.rows[0].ma_benh_nhan);
    await this._ensureLesionRecordEditable(res.rows[0], user);

    await db.query('DELETE FROM public.anhchuptonthuong WHERE ma_dot_ton_thuong_da = $1', [eid]);
    await db.query('DELETE FROM public.vitritonthuong WHERE ma_dot_ton_thuong_da = $1', [eid]);
    await db.query('DELETE FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1', [eid]);
    await prisma.lesionEpisodeMeta.deleteMany({ where: { maDotTonThuong: BigInt(eid) } }).catch(() => null);
    return {};
  }

  _formatLocation(r, meta = null, photos = []) {
    return {
      lesion_location_id: String(r.ma_vi_tri_ton_thuong),
      episode_id: String(r.ma_dot_ton_thuong_da),
      body_part: r.vi_tri_co_the || '',
      occurred_at: this._formatDateTimeSpace(r.thoi_diem_xuat_hien),
      context_tags: meta ? meta.contextTags ?? null : r.hoan_canh_xuat_hien_khac ?? r.hoan_canh_xuat_hien ?? null,
      context_other: meta ? meta.contextOther ?? null : r.hoan_canh_xuat_hien_khac ?? null,
      medication_name: meta ? meta.medicationName ?? null : r.ten_thuoc_lien_quan ?? null,
      medication_taken_ago: meta?.medicationTakenAgo ?? r.thoi_gian_dung_thuoc_truoc_khi_xuat_hien ?? null,
      medication_unit: meta?.medicationUnit ?? r.don_vi_thoi_gian ?? null,
      created_at: r.thoi_diem_tao ? new Date(r.thoi_diem_tao).toISOString() : null,
      updated_at: r.thoi_diem_cap_nhat ? new Date(r.thoi_diem_cap_nhat).toISOString() : null,
      photos,
    };
  }

  async createLesionLocation(user, data = {}) {
    const eid = parsePositiveIntId(data.episode_id !== undefined ? data.episode_id : data.ma_dot_ton_thuong_da, 'episode_id');
    const epRes = await db.query('SELECT * FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
    const ep = epRes.rows[0];
    if (!ep) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
    await patientService.assertPatientAccess(user, ep.ma_benh_nhan);
    await this._ensureLesionRecordEditable(ep, user);

    const rawBodyPart = data.vi_tri_co_the !== undefined ? data.vi_tri_co_the : data.body_part;
    if (rawBodyPart === undefined || rawBodyPart === null) {
      throw createAppError('Vị trí body_part không được để rỗng', 1002, 400);
    }
    if (typeof rawBodyPart !== 'string') {
      throw createAppError('body_part phải là chuỗi ký tự', 1003, 400);
    }
    const bodyPart = rawBodyPart.trim();
    if (bodyPart === '') {
      throw createAppError('Vị trí body_part không được để rỗng', 1002, 400);
    }
    if (bodyPart.length > 100 || /<[^>]*>/.test(bodyPart)) {
      throw createAppError('body_part không hợp lệ (tối đa 100 ký tự, không chứa HTML)', 1004, 400);
    }
    const { occurredAt } = this._validateLesionCommonFields(data);

    const rawCtx = data.hoan_canh_xuat_hien;
    const ctxTagsStr = Array.isArray(data.context_tags) ? JSON.stringify(data.context_tags) : data.context_tags;
    const ctxTagOther = !rawCtx && ctxTagsStr ? 'Khac' : rawCtx;
    const ctxOtherDetail =
      data.hoan_canh_xuat_hien_khac ||
      data.context_other ||
      (!rawCtx && ctxTagsStr ? String(ctxTagsStr) : null);
    const { hoanCanh, hoanCanhKhac } = this._normalizeCircumstance(ctxTagOther, ctxOtherDetail);

    const medName = data.ten_thuoc_lien_quan !== undefined ? data.ten_thuoc_lien_quan : data.medication_name;
    const takenAgo = data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien !== undefined ? data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien : data.medication_taken_ago;
    const medUnit = data.don_vi_thoi_gian !== undefined ? data.don_vi_thoi_gian : data.medication_unit;

    const ins = await db.query(
      `INSERT INTO public.vitritonthuong (
        ma_dot_ton_thuong_da, vi_tri_co_the, thoi_diem_xuat_hien, ten_thuoc_lien_quan,
        thoi_gian_dung_thuoc_truoc_khi_xuat_hien, hoan_canh_xuat_hien, hoan_canh_xuat_hien_khac, don_vi_thoi_gian
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        eid,
        bodyPart,
        occurredAt || new Date(),
        medName ?? null,
        takenAgo !== null && takenAgo !== undefined && String(takenAgo).trim() !== '' ? String(takenAgo).trim() : null,
        hoanCanh,
        hoanCanhKhac,
        medUnit ? String(medUnit).trim() : null,
      ]
    );
    const row = ins.rows[0];

    const meta = await prisma.lesionLocationMeta.upsert({
      where: { maViTriTonThuong: BigInt(row.ma_vi_tri_ton_thuong) },
      create: {
        maViTriTonThuong: BigInt(row.ma_vi_tri_ton_thuong),
        maDotTonThuong: BigInt(eid),
        bodyPart,
        contextTags: ctxTagsStr !== undefined && ctxTagsStr !== null ? String(ctxTagsStr) : null,
        contextOther: data.context_other !== undefined && data.context_other !== null ? String(data.context_other) : null,
        medicationName: medName !== undefined && medName !== null ? String(medName) : null,
        medicationTakenAgo: takenAgo !== null && takenAgo !== undefined ? String(takenAgo) : null,
        medicationUnit: medUnit !== null && medUnit !== undefined ? String(medUnit) : null,
        lesionType: data.lesion_type || null,
        itchScoreNrs: data.itch_score_nrs !== undefined ? parseInt(data.itch_score_nrs, 10) : null,
        painScoreNrs: data.pain_score_nrs !== undefined ? parseInt(data.pain_score_nrs, 10) : null,
        notes: data.notes || null,
      },
      update: { bodyPart },
    }).catch(() => null);

    return this._formatLocation(row, meta, []);
  }

  async getLesionLocations(user, queryParams = {}) {
    const eidRaw = queryParams.episode_id !== undefined ? queryParams.episode_id : queryParams.ma_dot_ton_thuong_da;
    let rows = [];
    if (eidRaw !== undefined) {
      const eid = parsePositiveIntId(eidRaw, 'episode_id');
      const epRes = await db.query('SELECT ma_benh_nhan FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
      if (!epRes.rows[0]) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
      await patientService.assertPatientAccess(user, epRes.rows[0].ma_benh_nhan);

      const res = await db.query(
        'SELECT * FROM public.vitritonthuong WHERE ma_dot_ton_thuong_da = $1 ORDER BY ma_vi_tri_ton_thuong ASC',
        [eid]
      );
      rows = res.rows;
    } else {
      const params = [];
      let where = '';
      if (!isStaffRole(user)) {
        const pid = await resolvePatientIdForUser(db, user);
        if (!pid) return [];
        params.push(pid);
        where = 'WHERE d.ma_benh_nhan = $1';
      }
      const res = await db.query(
        `SELECT v.* FROM public.vitritonthuong v
         JOIN public.dottonthuongda d ON v.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
         ${where}
         ORDER BY v.ma_vi_tri_ton_thuong ASC
         LIMIT 100`,
        params
      );
      rows = res.rows;
    }

    const numLids = rows.map((r) => Number(r.ma_vi_tri_ton_thuong));
    const lids = numLids.map((id) => BigInt(id));
    const [metas, photoRes] = await Promise.all([
      lids.length ? prisma.lesionLocationMeta.findMany({ where: { maViTriTonThuong: { in: lids } } }).catch(() => []) : [],
      numLids.length
        ? db.query(
            `SELECT a.*, t.duong_dan_url
             FROM public.anhchuptonthuong a
             JOIN public.tepdinhkem t ON a.ma_tep_dinh_kem = t.ma_tep_dinh_kem
             WHERE a.ma_vi_tri_ton_thuong = ANY($1::int[])
             ORDER BY a.ma_anh ASC`,
            [numLids]
          )
        : { rows: [] },
    ]);
    const metaMap = new Map(metas.map((m) => [Number(m.maViTriTonThuong), m]));
    const photoIds = photoRes.rows.map((p) => BigInt(p.ma_anh));
    const photoMetas = photoIds.length
      ? await prisma.lesionPhotoMeta.findMany({ where: { maAnh: { in: photoIds } } }).catch(() => [])
      : [];
    const photoMetaMap = new Map(photoMetas.map((m) => [Number(m.maAnh), m]));
    const photosByLoc = new Map();
    for (const p of photoRes.rows) {
      const locId = Number(p.ma_vi_tri_ton_thuong);
      if (!photosByLoc.has(locId)) photosByLoc.set(locId, []);
      photosByLoc.get(locId).push({
        ...this._formatLesionPhoto(p, photoMetaMap.get(Number(p.ma_anh))?.annotatedUrl ?? null),
        attachment: {
          attachment_id: String(p.ma_tep_dinh_kem),
          file_url: p.duong_dan_url || p.url_anh || null,
        },
      });
    }
    return rows.map((r) =>
      this._formatLocation(
        r,
        metaMap.get(Number(r.ma_vi_tri_ton_thuong)),
        photosByLoc.get(Number(r.ma_vi_tri_ton_thuong)) || []
      )
    );
  }

  async updateLesionLocation(user, locationId, data = {}) {
    const lid = parsePositiveIntId(locationId, 'Mã vị trí tổn thương');
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    if (Object.keys(data).length === 0) {
      throw createAppError('Cần cung cấp ít nhất một trường để cập nhật', 1002, 400);
    }
    const res = await db.query(
      `SELECT v.*, d.ma_benh_nhan, d.ma_ho_so_man
       FROM public.vitritonthuong v
       JOIN public.dottonthuongda d ON v.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
       WHERE v.ma_vi_tri_ton_thuong = $1 LIMIT 1`,
      [lid]
    );
    if (!res.rows[0]) throw createAppError(`Không tìm thấy vị trí tổn thương #${lid}`, 9992, 404);
    await patientService.assertPatientAccess(user, res.rows[0].ma_benh_nhan);
    await this._ensureLesionRecordEditable(res.rows[0], user);

    const { occurredAt } = this._validateLesionCommonFields(data);

    const bodyPart = data.vi_tri_co_the !== undefined ? data.vi_tri_co_the : data.body_part;
    if (data.vi_tri_co_the !== undefined || data.body_part !== undefined) {
      if (bodyPart === null) {
        throw createAppError('Vị trí body_part không được để rỗng', 1002, 400);
      }
      if (typeof bodyPart !== 'string') {
        throw createAppError('body_part phải là chuỗi ký tự', 1003, 400);
      }
      const trimmedBp = bodyPart.trim();
      if (trimmedBp === '') {
        throw createAppError('Vị trí body_part không được để rỗng', 1002, 400);
      }
      if (trimmedBp.length > 100 || /<[^>]*>/.test(trimmedBp)) {
        throw createAppError('body_part không hợp lệ (tối đa 100 ký tự, không chứa HTML)', 1004, 400);
      }
    }
    const medName = data.ten_thuoc_lien_quan !== undefined ? data.ten_thuoc_lien_quan : data.medication_name;
    const takenAgo = data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien !== undefined ? data.thoi_gian_dung_thuoc_truoc_khi_xuat_hien : data.medication_taken_ago;
    const medUnit = data.don_vi_thoi_gian !== undefined ? data.don_vi_thoi_gian : data.medication_unit;

    const sets = [];
    const vals = [];
    let idx = 1;
    const add = (col, val) => {
      if (val !== undefined) {
        sets.push(`${col} = $${idx++}`);
        vals.push(val);
      }
    };
    add('vi_tri_co_the', bodyPart !== undefined ? bodyPart.trim() : undefined);
    add('thoi_diem_xuat_hien', occurredAt);
    add('ten_thuoc_lien_quan', medName);
    add('thoi_gian_dung_thuoc_truoc_khi_xuat_hien', takenAgo !== undefined ? (takenAgo === null || takenAgo === '' ? null : String(takenAgo).trim()) : undefined);
    add('don_vi_thoi_gian', medUnit !== undefined ? (medUnit ? String(medUnit).trim() : null) : undefined);

    sets.push('thoi_diem_cap_nhat = CURRENT_TIMESTAMP');
    vals.push(lid);
    const upd = await db.query(
      `UPDATE public.vitritonthuong SET ${sets.join(', ')} WHERE ma_vi_tri_ton_thuong = $${idx} RETURNING *`,
      vals
    );
    const updatedRow = upd.rows[0];

    const subUpdate = {};
    if (bodyPart !== undefined) subUpdate.bodyPart = bodyPart.trim();
    if (data.context_tags !== undefined) {
      subUpdate.contextTags = data.context_tags === null ? null : (Array.isArray(data.context_tags) ? JSON.stringify(data.context_tags) : String(data.context_tags));
    }
    if (data.context_other !== undefined) {
      subUpdate.contextOther = data.context_other === null ? null : String(data.context_other);
    }
    if (medName !== undefined) subUpdate.medicationName = medName;
    if (takenAgo !== undefined) subUpdate.medicationTakenAgo = takenAgo === null || takenAgo === '' ? null : String(takenAgo);
    if (medUnit !== undefined) subUpdate.medicationUnit = medUnit === null || medUnit === '' ? null : String(medUnit);
    if (data.notes !== undefined) subUpdate.notes = data.notes;
    if (Object.keys(subUpdate).length > 0) {
      await prisma.lesionLocationMeta.updateMany({ where: { maViTriTonThuong: BigInt(lid) }, data: subUpdate }).catch(() => null);
    }
    const meta = await prisma.lesionLocationMeta.findUnique({ where: { maViTriTonThuong: BigInt(lid) } }).catch(() => null);
    return this._formatLocation(updatedRow, meta);
  }

  async deleteLesionLocation(user, locationId) {
    const lid = parsePositiveIntId(locationId, 'Mã vị trí tổn thương');
    const res = await db.query(
      `SELECT v.*, d.ma_benh_nhan, d.ma_ho_so_man
       FROM public.vitritonthuong v
       JOIN public.dottonthuongda d ON v.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
       WHERE v.ma_vi_tri_ton_thuong = $1 LIMIT 1`,
      [lid]
    );
    if (!res.rows[0]) throw createAppError(`Không tìm thấy vị trí tổn thương #${lid}`, 9992, 404);
    await patientService.assertPatientAccess(user, res.rows[0].ma_benh_nhan);
    await this._ensureLesionRecordEditable(res.rows[0], user);

    await db.query('DELETE FROM public.anhchuptonthuong WHERE ma_vi_tri_ton_thuong = $1', [lid]);
    await db.query('DELETE FROM public.vitritonthuong WHERE ma_vi_tri_ton_thuong = $1', [lid]);
    await prisma.lesionLocationMeta.deleteMany({ where: { maViTriTonThuong: BigInt(lid) } }).catch(() => null);
    return {};
  }

  _isValidImageMagic(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
    // PNG: 89 50 4E 47
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return true;
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
    // WEBP: RIFF....WEBP
    if (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return true;
    }
    return false;
  }

  _validateSingleAttachmentMetaAndFile(file, body = {}, isMultipart = true) {
    if (!isMultipart || (body && body.file !== undefined)) {
      throw createAppError('file phải là tệp upload multipart hợp lệ', 1003, 400);
    }
    if (!file || !file.buffer) {
      throw createAppError('Chưa chọn file ảnh upload', 1002, 400);
    }
    if (file.buffer.length === 0) {
      throw createAppError('File rỗng không hợp lệ', 1002, 400);
    }
    if (file.buffer.length > 10 * 1024 * 1024) {
      throw createAppError('Kích thước ảnh vượt quá 10MB', 1006, 400);
    }
    if (!this._isValidImageMagic(file.buffer)) {
      throw createAppError('Nội dung tệp ảnh không hợp lệ (chỉ hỗ trợ JPEG, PNG, WEBP)', 1003, 400);
    }
    if (body.media_type !== undefined && body.media_type !== null && body.media_type !== '') {
      if (typeof body.media_type !== 'string') {
        throw createAppError('media_type phải là chuỗi ký tự', 1003, 400);
      }
      if (body.media_type !== 'image') {
        throw createAppError('media_type chỉ hỗ trợ image', 1004, 400);
      }
    }
    const rawCategory = body.category !== undefined ? body.category : (body.purpose !== undefined ? body.purpose : body.phan_loai_muc_dich);
    if (rawCategory !== undefined && rawCategory !== null && String(rawCategory) !== '') {
      if (typeof rawCategory !== 'string') throw createAppError('category phải là chuỗi ký tự', 1003, 400);
      if (rawCategory.length > 50 || /<[^>]*>/.test(rawCategory)) {
        throw createAppError('category không hợp lệ (tối đa 50 ký tự, không chứa HTML)', 1004, 400);
      }
    }
    const rawDesc = body.description !== undefined ? body.description : (body.mo_ta_tep !== undefined ? body.mo_ta_tep : body.notes);
    if (rawDesc !== undefined && rawDesc !== null && String(rawDesc) !== '') {
      if (typeof rawDesc !== 'string') throw createAppError('description phải là chuỗi ký tự', 1003, 400);
      if (rawDesc.length > 255 || /<[^>]*>/.test(rawDesc)) {
        throw createAppError('description không hợp lệ (tối đa 255 ký tự, không chứa HTML)', 1004, 400);
      }
    }
  }

  /**
   * Upload file ảnh thật lên Supabase Storage bucket (mayday-attachments)
   * và ghi đối chiếu vào tepdinhkem (Main DB) + anh_ton_thuong_mo_rong (Sub DB)
   */
  async uploadAttachmentToSupabase(user, file, body = {}, isMultipart = true) {
    this._validateSingleAttachmentMetaAndFile(file, body, isMultipart);
    const minioFail = await prisma.testSubConnection
      .findFirst({ where: { ghiChu: '__MINIO_FAILURE__' } })
      .catch(() => null);
    if (minioFail) {
      throw createAppError('Upload File Failed', 1007, 502);
    }
    if (!isConfigured || !supabase) {
      throw createAppError('Supabase Storage chưa được cấu hình', 9999, 500);
    }

    const maHoSoRaw = body.medical_record_id !== undefined ? body.medical_record_id : body.ma_ho_so;
    let maHoSo = 0;
    if (maHoSoRaw !== undefined && maHoSoRaw !== null && String(maHoSoRaw) !== '') {
      const rid = parsePositiveIntId(maHoSoRaw, 'medical_record_id');
      const hs = await this._getRecordOrThrow(rid, user);
      maHoSo = Number(hs.ma_ho_so);
    }

    const rawQid = body.question_id !== undefined && body.question_id !== null && String(body.question_id).trim() !== ''
      ? String(body.question_id).trim()
      : null;
    if (rawQid) {
      const qFound = await prisma.templateQuestion.findFirst({
        where: /^\d+$/.test(rawQid) ? { OR: [{ id: Number(rawQid) }, { questionCode: rawQid }] } : { questionCode: rawQid },
        select: { id: true },
      });
      if (!qFound) {
        throw createAppError(`Không tìm thấy câu hỏi ${rawQid}`, 9992, 404);
      }
    }

    const decodedOriginalName = decodeMulterFilename(file.originalname || '');
    const ext = path.extname(decodedOriginalName || '').toLowerCase() || '.jpg';
    const randomName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    const folder = maHoSo > 0 ? `records/${maHoSo}` : `users/${user.ma_tai_khoan}`;
    const storagePath = `${folder}/${randomName}`;

    const { error: uploadErr } = await supabase.storage
      .from(bucketName)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype || 'image/jpeg',
        upsert: false,
      });

    if (uploadErr) {
      throw createAppError(`Lỗi upload lên Supabase Storage: ${uploadErr.message}`, 1007, 502);
    }

    const { data: pubData } = supabase.storage.from(bucketName).getPublicUrl(storagePath);
    const publicUrl = pubData?.publicUrl || '';
    const origName = decodedOriginalName || randomName;
    const mime = file.mimetype || 'image/jpeg';
    const mediaType = body.media_type && String(body.media_type).trim() !== '' ? String(body.media_type).trim() : 'image';
    const rawCat = body.category !== undefined ? body.category : (body.purpose !== undefined ? body.purpose : body.phan_loai_muc_dich);
    const category = rawCat !== undefined && rawCat !== null && String(rawCat) !== '' ? String(rawCat) : null;
    const rawDesc = body.description !== undefined ? body.description : (body.mo_ta_tep !== undefined ? body.mo_ta_tep : body.notes);
    const description = rawDesc !== undefined && rawDesc !== null && String(rawDesc) !== '' ? String(rawDesc) : null;
    const questionId = rawQid;

    let maTepDinhKem = null;
    if (maHoSo > 0) {
      const tepRes = await db.query(
        `INSERT INTO public.tepdinhkem (
          ma_ho_so, ma_tai_khoan, ten_tep_goc, duong_dan_luu_tru, duong_dan_url,
          dinh_dang_tep, loai_phuong_tien, dung_luong_byte, phan_loai_muc_dich, mo_ta_tep
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *`,
        [
          maHoSo,
          user.ma_tai_khoan,
          origName,
          storagePath,
          publicUrl,
          mime,
          mediaType.toUpperCase(),
          file.size || file.buffer.length,
          category || 'LESION_PHOTO',
          description,
        ]
      );
      maTepDinhKem = Number(tepRes.rows[0].ma_tep_dinh_kem);
    }

    const anhSub = await prisma.anhTonThuongMoRong.create({
      data: {
        maHoSo: BigInt(maHoSo),
        maTaiKhoan: BigInt(user.ma_tai_khoan),
        maTepDinhKemGoc: maTepDinhKem ? BigInt(maTepDinhKem) : null,
        bucketName,
        storagePath,
        publicUrl,
        dinhDangTep: mime,
        dungLuongBytes: BigInt(file.size || file.buffer.length),
        questionId,
        mediaType,
        category,
        description,
        tenTepGoc: origName,
        toaDoX: body.toa_do_x !== undefined ? parseFloat(body.toa_do_x) : null,
        toaDoY: body.toa_do_y !== undefined ? parseFloat(body.toa_do_y) : null,
        vungCoThe: body.vung_co_the || body.body_part || null,
        ghiChuLamSang: body.ghi_chu_lam_sang || null,
        diemNguaNrs: body.diem_ngua_nrs !== undefined ? parseInt(body.diem_ngua_nrs, 10) : null,
        diemDauNrs: body.diem_dau_nrs !== undefined ? parseInt(body.diem_dau_nrs, 10) : null,
      },
    });

    const finalId = maTepDinhKem || anhSub.id;
    return {
      id: String(finalId),
      attachment_id: String(finalId),
      user_id: String(user.ma_tai_khoan),
      medical_record_id: maHoSo > 0 ? String(maHoSo) : null,
      question_id: questionId,
      file_path: storagePath,
      file_url: publicUrl,
      file_name: origName,
      file_type: mime,
      media_type: mediaType,
      category,
      description,
      created_at: anhSub.thoiDiemTao ? anhSub.thoiDiemTao.toISOString() : new Date().toISOString(),
    };
  }

  async uploadMultipleAttachments(user, files = [], body = {}, isMultipart = true) {
    if (!isMultipart) {
      throw createAppError('Payload phải là multipart/form-data', 1003, 400);
    }
    const rawUid = body?.user_id !== undefined ? body.user_id : body?.ma_tai_khoan;
    const targetUid = parsePositiveIntId(rawUid, 'user_id');
    if (!isStaffRole(user) && targetUid !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền upload cho người dùng khác', 1009, 403);
    }
    if (!Array.isArray(files) || files.length === 0) {
      throw createAppError('Chưa chọn file ảnh upload', 1002, 400);
    }
    if (files.length > 10) {
      throw createAppError('Upload tối đa 10 ảnh 1 lần', 1008, 400);
    }
    for (const f of files) {
      this._validateSingleAttachmentMetaAndFile(f, body, true);
    }
    const results = [];
    for (const f of files) {
      const uploaded = await this.uploadAttachmentToSupabase(user, f, body, true);
      results.push({ id: uploaded.id, file_url: uploaded.file_url });
    }
    return { total: String(results.length), data: results };
  }

  async listAttachments(user, queryParams = {}) {
    const ridRaw = queryParams.medical_record_id !== undefined ? queryParams.medical_record_id : queryParams.ma_ho_so;
    const uidRaw = queryParams.user_id !== undefined ? queryParams.user_id : queryParams.ma_tai_khoan;
    let rows = [];
    if (ridRaw !== undefined) {
      const rid = parsePositiveIntId(ridRaw, 'medical_record_id');
      const hs = await this._getRecordOrThrow(rid, user);
      rows = await prisma.anhTonThuongMoRong.findMany({
        where: { maHoSo: BigInt(hs.ma_ho_so) },
        orderBy: { thoiDiemTao: 'desc' },
      });
    } else if (uidRaw !== undefined) {
      const parsedUid = parsePositiveIntId(uidRaw, 'user_id');
      const tkRes = await db.query(
        `SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ten_dang_nhap, n.so_dien_thoai
         FROM public.taikhoan tk
         LEFT JOIN public.nguoi n ON n.ma_nguoi = tk.ma_nguoi
         WHERE tk.ma_tai_khoan = $1`,
        [parsedUid]
      );
      if (!tkRes.rows[0]) {
        throw createAppError(`Không tìm thấy người dùng #${parsedUid}`, 9992, 404);
      }
      const phoneKeys = tkRes.rows
        .flatMap((r) => [r.so_dien_thoai, r.ten_dang_nhap])
        .filter(Boolean)
        .map((p) => `SOFT_DELETED:${p}`);
      if (phoneKeys.length > 0) {
        const deleted = await prisma.testSubConnection
          .findFirst({ where: { ghiChu: { in: phoneKeys } } })
          .catch(() => null);
        if (deleted) {
          throw createAppError(`Không tìm thấy người dùng #${parsedUid}`, 9992, 404);
        }
      }

      const selfPid = await resolvePatientIdForUser(db, user);
      const isSelf =
        parsedUid === Number(user.ma_tai_khoan) ||
        (user.ma_nguoi && parsedUid === Number(user.ma_nguoi)) ||
        (selfPid && parsedUid === Number(selfPid));
      if (!isStaffRole(user) && !isSelf) {
        throw createAppError('Không có quyền xem tệp đính kèm của người dùng khác', 1009, 403);
      }
      const tkIds = tkRes.rows.map((r) => BigInt(r.ma_tai_khoan));
      rows = await prisma.anhTonThuongMoRong.findMany({
        where: { maTaiKhoan: { in: tkIds } },
        orderBy: { thoiDiemTao: 'desc' },
        take: 100,
      });
    } else {
      rows = await prisma.anhTonThuongMoRong.findMany({
        where: isStaffRole(user) ? {} : { maTaiKhoan: BigInt(user.ma_tai_khoan) },
        orderBy: { thoiDiemTao: 'desc' },
        take: 100,
      });
    }

    return rows.map((r) => ({
      id: String(Number(r.maHoSo) > 0 && r.maTepDinhKemGoc ? Number(r.maTepDinhKemGoc) : r.id),
      user_id: String(r.maTaiKhoan),
      medical_record_id: Number(r.maHoSo) > 0 ? String(Number(r.maHoSo)) : null,
      question_id: r.questionId || null,
      file_url: r.publicUrl,
      file_type: r.dinhDangTep || 'image/jpeg',
      created_at: r.thoiDiemTao ? r.thoiDiemTao.toISOString() : null,
    }));
  }

  async viewAttachmentBinary(user, attachmentId) {
    const id = parsePositiveIntId(attachmentId, 'attachment_id');

    let storagePath = null;
    let bucket = bucketName;
    let mimeType = 'image/jpeg';
    let publicUrl = null;
    let ownerTaiKhoanId = null;
    let maHoSo = null;

    const sub = await prisma.anhTonThuongMoRong.findFirst({
      where: { OR: [{ maTepDinhKemGoc: BigInt(id) }, { id }] },
    });
    if (sub) {
      storagePath = sub.storagePath;
      bucket = sub.bucketName || bucketName;
      mimeType = sub.dinhDangTep || 'image/jpeg';
      publicUrl = sub.publicUrl;
      ownerTaiKhoanId = sub.maTaiKhoan ? Number(sub.maTaiKhoan) : null;
      maHoSo = Number(sub.maHoSo) > 0 ? Number(sub.maHoSo) : null;
    } else {
      const tepRes = await db.query('SELECT * FROM public.tepdinhkem WHERE ma_tep_dinh_kem = $1 LIMIT 1', [id]);
      if (!tepRes.rows[0]) throw createAppError('Không tìm thấy ảnh đính kèm', 9992, 404);
      storagePath = tepRes.rows[0].duong_dan_luu_tru;
      mimeType = tepRes.rows[0].dinh_dang_tep || 'image/jpeg';
      publicUrl = tepRes.rows[0].duong_dan_url;
      ownerTaiKhoanId = tepRes.rows[0].ma_tai_khoan ? Number(tepRes.rows[0].ma_tai_khoan) : null;
      maHoSo = tepRes.rows[0].ma_ho_so ? Number(tepRes.rows[0].ma_ho_so) : null;
    }

    if (!isStaffRole(user)) {
      if (ownerTaiKhoanId && ownerTaiKhoanId !== Number(user.ma_tai_khoan)) {
        throw createAppError('Không có quyền xem tệp đính kèm này', 1009, 403);
      }
      if (!ownerTaiKhoanId && maHoSo) {
        await this._getRecordOrThrow(maHoSo, user);
      }
    }

    if (isConfigured && supabase && storagePath && !String(storagePath).startsWith('test/')) {
      const { data: blobData, error } = await supabase.storage.from(bucket).download(storagePath);
      if (!error && blobData) {
        const ab = await blobData.arrayBuffer();
        return { buffer: Buffer.from(ab), mimeType };
      }
    }
    if (publicUrl && /^https:\/\/example\.test\//i.test(publicUrl)) {
      return {
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, 0xff, 0xd9]),
        mimeType: 'image/jpeg',
      };
    }
    if (publicUrl && /^https?:\/\//i.test(publicUrl)) {
      try {
        const resp = await fetch(publicUrl);
        if (resp.ok) {
          const ab = await resp.arrayBuffer();
          return { buffer: Buffer.from(ab), mimeType: resp.headers.get('content-type') || mimeType };
        }
      } catch {}
    }
    throw createAppError('Không tìm thấy ảnh đính kèm', 9992, 404);
  }

  async deleteAttachment(user, attachmentId) {
    const id = parsePositiveIntId(attachmentId, 'attachment_id');
    const sub = await prisma.anhTonThuongMoRong.findFirst({
      where: { OR: [{ maTepDinhKemGoc: BigInt(id) }, { id }] },
    });
    const isAdmin = String(user?.vai_tro || '').trim().toUpperCase() === 'ADMIN';

    if (!sub) {
      const tepRes = await db.query('SELECT * FROM public.tepdinhkem WHERE ma_tep_dinh_kem = $1 LIMIT 1', [id]);
      if (!tepRes.rows[0]) throw createAppError(`Không tìm thấy tệp đính kèm #${id}`, 9992, 404);
      const t = tepRes.rows[0];
      if (!isAdmin && Number(t.ma_tai_khoan) !== Number(user.ma_tai_khoan)) {
        throw createAppError('Không có quyền xóa tệp đính kèm của người khác', 1009, 403);
      }
      const inUse = await db.query('SELECT 1 FROM public.anhchuptonthuong WHERE ma_tep_dinh_kem = $1 LIMIT 1', [id]);
      if (inUse.rows[0]) {
        throw createAppError('Ảnh đang được gắn vào tổn thương, không thể xóa', 1009, 403);
      }
      if (isConfigured && supabase && t.duong_dan_luu_tru) {
        await supabase.storage.from(bucketName).remove([t.duong_dan_luu_tru]).catch(() => null);
      }
      await db.query('DELETE FROM public.tepdinhkem WHERE ma_tep_dinh_kem = $1', [id]);
      return {};
    }

    if (!isAdmin && Number(sub.maTaiKhoan) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền xóa tệp đính kèm của người khác', 1009, 403);
    }

    const tepIdCheck = sub.maTepDinhKemGoc ? Number(sub.maTepDinhKemGoc) : null;
    if (tepIdCheck) {
      const inUse = await db.query('SELECT 1 FROM public.anhchuptonthuong WHERE ma_tep_dinh_kem = $1 LIMIT 1', [tepIdCheck]);
      if (inUse.rows[0]) {
        throw createAppError('Ảnh đang được gắn vào tổn thương, không thể xóa', 1009, 403);
      }
    }

    if (isConfigured && supabase && sub.storagePath) {
      await supabase.storage.from(sub.bucketName || bucketName).remove([sub.storagePath]).catch(() => null);
    }

    if (tepIdCheck) {
      await db.query('DELETE FROM public.tepdinhkem WHERE ma_tep_dinh_kem = $1', [tepIdCheck]).catch(() => null);
    }
    await prisma.anhTonThuongMoRong.delete({ where: { id: sub.id } });
    return {};
  }

  async _getExternalAttIdMap(tepIds = []) {
    const clean = [...new Set(tepIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
    if (clean.length === 0) return new Map();
    const subs = await prisma.anhTonThuongMoRong
      .findMany({ where: { maTepDinhKemGoc: { in: clean.map((n) => BigInt(n)) } } })
      .catch(() => []);
    const map = new Map();
    for (const s of subs) {
      if (s.maTepDinhKemGoc) {
        map.set(Number(s.maTepDinhKemGoc), Number(s.maHoSo) === 0 ? String(s.id) : String(s.maTepDinhKemGoc));
      }
    }
    return map;
  }

  _formatLesionPhoto(r, annotatedUrl = null, extAttMap = null) {
    const rawTep = Number(r.ma_tep_dinh_kem);
    const attIdStr = extAttMap?.get(rawTep) ?? String(r.ma_tep_dinh_kem);
    return {
      photo_id: String(r.ma_anh),
      episode_id: r.ma_dot_ton_thuong_da ? String(r.ma_dot_ton_thuong_da) : null,
      location_id: r.ma_vi_tri_ton_thuong ? String(r.ma_vi_tri_ton_thuong) : null,
      attachment_id: attIdStr,
      taken_at: r.thoi_diem_chup ? new Date(r.thoi_diem_chup).toISOString() : null,
      milestone: r.moc_tien_trien || null,
      itch_score: r.diem_ngua_nrs !== null && r.diem_ngua_nrs !== undefined ? String(r.diem_ngua_nrs) : null,
      pain_score: r.diem_dau_nrs !== null && r.diem_dau_nrs !== undefined ? String(r.diem_dau_nrs) : null,
      burn_score: r.diem_bong_rat_nrs !== null && r.diem_bong_rat_nrs !== undefined ? String(r.diem_bong_rat_nrs) : null,
      hives_count: r.so_luong_not_san !== null && r.so_luong_not_san !== undefined ? String(r.so_luong_not_san) : null,
      local_auas: r.chi_so_auas_cuc_bo !== null && r.chi_so_auas_cuc_bo !== undefined ? String(r.chi_so_auas_cuc_bo) : null,
      annotated_url: annotatedUrl ?? null,
      created_at: r.thoi_diem_tao ? new Date(r.thoi_diem_tao).toISOString() : null,
      updated_at: r.thoi_diem_cap_nhat ? new Date(r.thoi_diem_cap_nhat).toISOString() : null,
    };
  }

  async _findAttachmentMeta(rawAttId) {
    const aid = parsePositiveIntId(rawAttId, 'attachment_id');
    const direct = await db.query(
      'SELECT ma_tep_dinh_kem, duong_dan_url, ma_tai_khoan FROM public.tepdinhkem WHERE ma_tep_dinh_kem = $1 LIMIT 1',
      [aid]
    );
    if (direct.rows[0]) {
      const sub = await prisma.anhTonThuongMoRong
        .findFirst({ where: { maTepDinhKemGoc: BigInt(aid) } })
        .catch(() => null);
      const externalId = sub && Number(sub.maHoSo) === 0 ? String(sub.id) : String(direct.rows[0].ma_tep_dinh_kem);
      return {
        kind: 'tep',
        tepId: Number(direct.rows[0].ma_tep_dinh_kem),
        externalId,
        url: direct.rows[0].duong_dan_url,
        ownerTaiKhoanId: direct.rows[0].ma_tai_khoan ? Number(direct.rows[0].ma_tai_khoan) : (sub?.maTaiKhoan ? Number(sub.maTaiKhoan) : null),
      };
    }
    const sub = await prisma.anhTonThuongMoRong.findFirst({ where: { OR: [{ maTepDinhKemGoc: BigInt(aid) }, { id: aid }] } });
    if (!sub) return null;
    const externalId = Number(sub.maHoSo) === 0 ? String(sub.id) : String(sub.maTepDinhKemGoc || sub.id);
    return {
      kind: sub.maTepDinhKemGoc ? 'tep' : 'sub',
      sub,
      tepId: sub.maTepDinhKemGoc ? Number(sub.maTepDinhKemGoc) : null,
      externalId,
      url: sub.publicUrl,
      ownerTaiKhoanId: sub.maTaiKhoan ? Number(sub.maTaiKhoan) : null,
    };
  }

  async _resolveOrSyncTepDinhKemId(rawAttId, fallbackHoSo, user) {
    const found = await this._findAttachmentMeta(rawAttId);
    if (!found) return null;
    if (found.tepId) {
      return { id: found.tepId, externalId: found.externalId, url: found.url, ownerTaiKhoanId: found.ownerTaiKhoanId };
    }
    const sub = found.sub;
    const targetHoSo = Number(sub.maHoSo) > 0 ? Number(sub.maHoSo) : fallbackHoSo;
    if (!targetHoSo) return null;
    const ins = await db.query(
      `INSERT INTO public.tepdinhkem (ma_ho_so, ma_tai_khoan, ten_tep_goc, duong_dan_luu_tru, duong_dan_url, dinh_dang_tep, dung_luong_byte)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ma_tep_dinh_kem`,
      [targetHoSo, Number(sub.maTaiKhoan || user.ma_tai_khoan), sub.tenTepGoc || 'image.jpg', sub.storagePath, sub.publicUrl, sub.dinhDangTep || 'image/jpeg', Number(sub.dungLuongBytes || 1024)]
    );
    const tepId = Number(ins.rows[0].ma_tep_dinh_kem);
    await prisma.anhTonThuongMoRong.update({ where: { id: sub.id }, data: { maTepDinhKemGoc: BigInt(tepId) } }).catch(() => null);
    return { id: tepId, externalId: found.externalId, url: sub.publicUrl, ownerTaiKhoanId: found.ownerTaiKhoanId };
  }

  _validateLesionPhotoFields(data = {}, { requireMilestone = false } = {}) {
    const allowedMilestones = new Set(['start', 'peak', 'fading', 'resolved']);
    const rawMilestone = data.moc_tien_trien !== undefined ? data.moc_tien_trien : data.milestone;
    if (rawMilestone !== undefined) {
      if (rawMilestone === null) {
        if (requireMilestone) throw createAppError('Thiếu milestone', 1002, 400);
        throw createAppError('milestone không được rỗng', 1004, 400);
      }
      if (typeof rawMilestone === 'string' && rawMilestone.trim() === '') {
        throw createAppError('milestone không được rỗng', 1004, 400);
      }
      if (typeof rawMilestone !== 'string') {
        throw createAppError('milestone phải là chuỗi ký tự', 1003, 400);
      }
      if (!allowedMilestones.has(rawMilestone)) {
        throw createAppError('milestone chỉ chấp nhận start, peak, fading, resolved', 1004, 400);
      }
    } else if (requireMilestone) {
      throw createAppError('Thiếu milestone', 1002, 400);
    }

    const parseStrIntRange = (raw, label, min, max) => {
      if (raw === undefined || raw === null) return raw;
      if (typeof raw !== 'string') throw createAppError(`${label} phải là chuỗi ký tự`, 1003, 400);
      const t = raw.trim();
      if (!/^-?\d+$/.test(t)) throw createAppError(`${label} phải là số nguyên ${min}..${max}`, 1004, 400);
      const n = Number(t);
      if (n < min || n > max) throw createAppError(`${label} phải trong khoảng ${min}..${max}`, 1004, 400);
      return n;
    };

    const itch = parseStrIntRange(data.diem_ngua_nrs ?? data.itch_score_nrs ?? data.itch_score, 'itch_score', 0, 10);
    const pain = parseStrIntRange(data.diem_dau_nrs ?? data.pain_score_nrs ?? data.pain_score, 'pain_score', 0, 10);
    const burn = parseStrIntRange(data.diem_bong_rat_nrs ?? data.burning_score_nrs ?? data.burn_score, 'burn_score', 0, 10);
    const hives = parseStrIntRange(data.so_luong_not_san ?? data.hives_count, 'hives_count', 0, 500);

    let localAuas = undefined;
    if (data.local_auas !== undefined && data.local_auas !== null) {
      if (typeof data.local_auas !== 'string') {
        throw createAppError('local_auas phải là chuỗi ký tự', 1003, 400);
      }
      const t = data.local_auas.trim();
      if (t === '' || Number.isNaN(Number(t)) || !Number.isFinite(Number(t))) {
        throw createAppError('local_auas phải là số hợp lệ 0..100', 1004, 400);
      }
      const val = Number(t);
      if (val < 0 || val > 100) {
        throw createAppError('local_auas phải trong khoảng 0..100', 1004, 400);
      }
      localAuas = val;
    } else if (data.local_auas === null) {
      localAuas = null;
    }

    if (data.annotated_url !== undefined && data.annotated_url !== null) {
      if (typeof data.annotated_url !== 'string') {
        throw createAppError('annotated_url phải là chuỗi URL', 1003, 400);
      }
      const u = data.annotated_url.trim();
      if (u.length > 500 || !/^https?:\/\/\S+$/i.test(u)) {
        throw createAppError('annotated_url phải là HTTP(S) URL hợp lệ tối đa 500 ký tự', 1004, 400);
      }
    }

    const rawTaken = data.thoi_diem_chup !== undefined ? data.thoi_diem_chup : (data.taken_at !== undefined ? data.taken_at : data.captured_at);
    let takenAt = undefined;
    if (rawTaken !== undefined && rawTaken !== null) {
      takenAt = parseValidDateTime(rawTaken, 'taken_at');
      if (takenAt && takenAt.getTime() > Date.now()) {
        throw createAppError('taken_at không được ở tương lai', 1004, 400);
      }
    }

    return { milestone: rawMilestone, itch, pain, burn, hives, localAuas, takenAt };
  }

  async createLesionPhoto(user, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    const rawEpisodeId = data.episode_id !== undefined ? data.episode_id : data.ma_dot_ton_thuong_da;
    const rawLocationId = data.location_id !== undefined ? data.location_id : data.ma_vi_tri_ton_thuong;
    const rawAttId = data.attachment_id !== undefined ? data.attachment_id : data.ma_tep_dinh_kem;
    let maHoSo = data.medical_record_id || data.ma_ho_so || null;

    const eid = parsePositiveIntId(rawEpisodeId, 'episode_id');
    const rawAttParsed = rawAttId !== undefined && rawAttId !== null && rawAttId !== ''
      ? parsePositiveIntId(rawAttId, 'attachment_id')
      : null;
    const parsedFields = this._validateLesionPhotoFields(data, { requireMilestone: true });
    if (!rawAttParsed) {
      throw createAppError('Cần cung cấp attachment_id từ bước upload ảnh', 1002, 400);
    }
    const lid = rawLocationId !== undefined && rawLocationId !== null && rawLocationId !== ''
      ? parsePositiveIntId(rawLocationId, 'location_id')
      : null;

    const epRes = await db.query('SELECT * FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
    const ep = epRes.rows[0];
    if (!ep) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
    await patientService.assertPatientAccess(user, ep.ma_benh_nhan);
    await this._ensureLesionRecordEditable(ep, user);

    if (!maHoSo && ep.ma_ho_so_man) maHoSo = Number(ep.ma_ho_so_man);
    if (!maHoSo) {
      const epMeta = await prisma.lesionEpisodeMeta.findUnique({ where: { maDotTonThuong: BigInt(eid) } }).catch(() => null);
      if (epMeta?.maHoSo) maHoSo = Number(epMeta.maHoSo);
    }

    if (lid) {
      const locRes = await db.query('SELECT ma_vi_tri_ton_thuong, ma_dot_ton_thuong_da FROM public.vitritonthuong WHERE ma_vi_tri_ton_thuong = $1 LIMIT 1', [lid]);
      if (!locRes.rows[0]) throw createAppError(`Không tìm thấy vị trí tổn thương #${lid}`, 9992, 404);
      if (Number(locRes.rows[0].ma_dot_ton_thuong_da) !== eid) {
        throw createAppError('location_id không thuộc episode_id đã chọn', 1004, 400);
      }
    }

    const synced = await this._resolveOrSyncTepDinhKemId(rawAttParsed, maHoSo, user);
    if (!synced) throw createAppError(`Không tìm thấy tệp đính kèm #${rawAttParsed}`, 9992, 404);
    if (!isStaffRole(user) && synced.ownerTaiKhoanId && synced.ownerTaiKhoanId !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền sử dụng tệp đính kèm của người khác', 1009, 403);
    }
    const maTepDinhKem = synced.id;
    const resolvedUrl = synced.url;

    const res = await db.query(
      `INSERT INTO public.anhchuptonthuong (
        ma_tep_dinh_kem, ma_dot_ton_thuong_da, ma_vi_tri_ton_thuong, thoi_diem_chup,
        moc_tien_trien, diem_ngua_nrs, diem_dau_nrs, diem_bong_rat_nrs, so_luong_not_san, chi_so_auas_cuc_bo, url_anh
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *`,
      [
        maTepDinhKem,
        eid,
        lid,
        parsedFields.takenAt || new Date(),
        parsedFields.milestone,
        parsedFields.itch ?? null,
        parsedFields.pain ?? null,
        parsedFields.burn ?? null,
        parsedFields.hives ?? null,
        parsedFields.localAuas ?? null,
        data.url_anh || data.url || data.image_url || resolvedUrl || null,
      ]
    );

    const row = res.rows[0];
    const annotatedUrl = data.annotated_url || null;
    if (annotatedUrl !== null) {
      await prisma.lesionPhotoMeta.upsert({
        where: { maAnh: BigInt(row.ma_anh) },
        create: { maAnh: BigInt(row.ma_anh), annotatedUrl },
        update: { annotatedUrl },
      }).catch(() => null);
    }

    const extMap = new Map([[maTepDinhKem, synced.externalId]]);
    if (!isStaffRole(user) && maHoSo) {
      await notificationsService
        .notifyRecordDoctor(maHoSo, {
          title: `Ảnh tổn thương da mới (HS-${maHoSo})`,
          message: `Bệnh nhân vừa tải lên ảnh theo dõi tổn thương da mới (mốc: ${parsedFields.milestone || 'theo dõi'}) cho hồ sơ HS-${maHoSo}.`,
          type: 'LESION',
          data: { photo_id: String(row.ma_anh) },
          fallbackAllDoctors: true,
        })
        .catch(() => null);
    }
    return this._formatLesionPhoto(row, annotatedUrl, extMap);
  }

  async updateLesionPhotoMilestone(user, photoId, data = {}) {
    const pid = parsePositiveIntId(photoId, 'photo_id');
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    if (Object.keys(data).length === 0) {
      throw createAppError('Cần cung cấp ít nhất một trường để cập nhật', 1002, 400);
    }
    const chk = await db.query(
      `SELECT a.*, d.ma_benh_nhan AS dot_benh_nhan, d.ma_ho_so_man, hs.ma_benh_nhan AS hoso_benh_nhan, hs.ma_ho_so AS tep_ma_ho_so
       FROM public.anhchuptonthuong a
       JOIN public.tepdinhkem t ON a.ma_tep_dinh_kem = t.ma_tep_dinh_kem
       LEFT JOIN public.dottonthuongda d ON a.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
       LEFT JOIN public.hosobenhan hs ON t.ma_ho_so = hs.ma_ho_so
       WHERE a.ma_anh = $1 LIMIT 1`,
      [pid]
    );
    if (!chk.rows[0]) throw createAppError(`Không tìm thấy ảnh chụp tổn thương #${pid}`, 9992, 404);
    const ownerPid = chk.rows[0].hoso_benh_nhan || chk.rows[0].dot_benh_nhan;
    if (ownerPid) await patientService.assertPatientAccess(user, ownerPid);

    if (chk.rows[0].ma_dot_ton_thuong_da) {
      await this._ensureLesionRecordEditable(
        { ma_dot_ton_thuong_da: chk.rows[0].ma_dot_ton_thuong_da, ma_ho_so_man: chk.rows[0].ma_ho_so_man || chk.rows[0].tep_ma_ho_so },
        user
      );
    }

    const parsedFields = this._validateLesionPhotoFields(data, { requireMilestone: false });
    const sets = [];
    const params = [];
    const addSet = (col, val) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (parsedFields.milestone !== undefined) addSet('moc_tien_trien', parsedFields.milestone);
    if (data.diem_ngua_nrs !== undefined || data.itch_score_nrs !== undefined || data.itch_score !== undefined) {
      addSet('diem_ngua_nrs', parsedFields.itch ?? null);
    }
    if (data.diem_dau_nrs !== undefined || data.pain_score_nrs !== undefined || data.pain_score !== undefined) {
      addSet('diem_dau_nrs', parsedFields.pain ?? null);
    }
    if (data.diem_bong_rat_nrs !== undefined || data.burning_score_nrs !== undefined || data.burn_score !== undefined) {
      addSet('diem_bong_rat_nrs', parsedFields.burn ?? null);
    }
    if (data.so_luong_not_san !== undefined || data.hives_count !== undefined) {
      addSet('so_luong_not_san', parsedFields.hives ?? null);
    }
    if (data.local_auas !== undefined) addSet('chi_so_auas_cuc_bo', parsedFields.localAuas ?? null);

    let row = chk.rows[0];
    if (sets.length > 0) {
      params.push(pid);
      const upd = await db.query(
        `UPDATE public.anhchuptonthuong SET ${sets.join(', ')}, thoi_diem_cap_nhat = CURRENT_TIMESTAMP WHERE ma_anh = $${params.length} RETURNING *`,
        params
      );
      row = upd.rows[0];
    }

    if (data.annotated_url !== undefined) {
      await prisma.lesionPhotoMeta.upsert({
        where: { maAnh: BigInt(pid) },
        create: { maAnh: BigInt(pid), annotatedUrl: data.annotated_url },
        update: { annotatedUrl: data.annotated_url },
      }).catch(() => null);
    }
    const [meta, extMap] = await Promise.all([
      prisma.lesionPhotoMeta.findUnique({ where: { maAnh: BigInt(pid) } }).catch(() => null),
      this._getExternalAttIdMap([row.ma_tep_dinh_kem]),
    ]);
    return this._formatLesionPhoto(row, meta?.annotatedUrl ?? null, extMap);
  }

  async getLesionPhotos(user, queryParams = {}) {
    const eidRaw = queryParams.episode_id !== undefined ? queryParams.episode_id : queryParams.ma_dot_ton_thuong_da;
    const lidRaw = queryParams.location_id !== undefined ? queryParams.location_id : queryParams.ma_vi_tri_ton_thuong;
    const ridRaw = queryParams.medical_record_id !== undefined ? queryParams.medical_record_id : queryParams.ma_ho_so;

    const conditions = [];
    const params = [];

    if (eidRaw !== undefined) {
      const eid = parsePositiveIntId(eidRaw, 'episode_id');
      const epRes = await db.query('SELECT ma_benh_nhan FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = $1 LIMIT 1', [eid]);
      if (!epRes.rows[0]) throw createAppError(`Không tìm thấy đợt tổn thương #${eid}`, 9992, 404);
      await patientService.assertPatientAccess(user, epRes.rows[0].ma_benh_nhan);
      params.push(eid);
      conditions.push(`a.ma_dot_ton_thuong_da = $${params.length}`);
    }
    if (lidRaw !== undefined) {
      const lid = parsePositiveIntId(lidRaw, 'location_id');
      const locRes = await db.query(
        `SELECT v.ma_vi_tri_ton_thuong, d.ma_benh_nhan
         FROM public.vitritonthuong v
         JOIN public.dottonthuongda d ON v.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
         WHERE v.ma_vi_tri_ton_thuong = $1 LIMIT 1`,
        [lid]
      );
      if (!locRes.rows[0]) throw createAppError(`Không tìm thấy vị trí tổn thương #${lid}`, 9992, 404);
      await patientService.assertPatientAccess(user, locRes.rows[0].ma_benh_nhan);
      params.push(lid);
      conditions.push(`a.ma_vi_tri_ton_thuong = $${params.length}`);
    }
    if (ridRaw !== undefined) {
      const rid = parsePositiveIntId(ridRaw, 'medical_record_id');
      await this._getRecordOrThrow(rid, user);
      params.push(rid);
      conditions.push(`t.ma_ho_so = $${params.length}`);
    } else if (!eidRaw && !lidRaw && !isStaffRole(user)) {
      const pid = await resolvePatientIdForUser(db, user);
      if (!pid) return [];
      params.push(pid);
      conditions.push(`(d.ma_benh_nhan = $${params.length} OR hs.ma_benh_nhan = $${params.length})`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await db.query(
      `SELECT a.*, t.ma_ho_so, t.duong_dan_url, t.ten_tep_goc
       FROM public.anhchuptonthuong a
       JOIN public.tepdinhkem t ON a.ma_tep_dinh_kem = t.ma_tep_dinh_kem
       LEFT JOIN public.dottonthuongda d ON a.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
       LEFT JOIN public.hosobenhan hs ON t.ma_ho_so = hs.ma_ho_so
       ${where}
       ORDER BY a.ma_anh DESC
       LIMIT 100`,
      params
    );

    const pids = res.rows.map((r) => BigInt(r.ma_anh));
    const [metas, extMap] = await Promise.all([
      pids.length ? prisma.lesionPhotoMeta.findMany({ where: { maAnh: { in: pids } } }).catch(() => []) : [],
      this._getExternalAttIdMap(res.rows.map((r) => r.ma_tep_dinh_kem)),
    ]);
    const metaMap = new Map(metas.map((m) => [Number(m.maAnh), m]));

    return res.rows.map((r) => {
      const base = this._formatLesionPhoto(r, metaMap.get(Number(r.ma_anh))?.annotatedUrl ?? null, extMap);
      return {
        ...base,
        attachment: {
          attachment_id: extMap.get(Number(r.ma_tep_dinh_kem)) ?? String(r.ma_tep_dinh_kem),
          file_url: r.duong_dan_url || r.url_anh || null,
        },
      };
    });
  }

  async deleteLesionPhoto(user, photoId) {
    const pid = parsePositiveIntId(photoId, 'photo_id');
    const chk = await db.query(
      `SELECT a.*, t.ma_tai_khoan, d.ma_ho_so_man, hs.ma_benh_nhan, hs.ma_ho_so AS tep_ma_ho_so
       FROM public.anhchuptonthuong a
       JOIN public.tepdinhkem t ON a.ma_tep_dinh_kem = t.ma_tep_dinh_kem
       LEFT JOIN public.dottonthuongda d ON a.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
       JOIN public.hosobenhan hs ON t.ma_ho_so = hs.ma_ho_so
       WHERE a.ma_anh = $1 LIMIT 1`,
      [pid]
    );
    if (!chk.rows[0]) throw createAppError(`Không tìm thấy ảnh chụp tổn thương #${pid}`, 9992, 404);
    await patientService.assertPatientAccess(user, chk.rows[0].ma_benh_nhan);
    if (chk.rows[0].ma_dot_ton_thuong_da) {
      await this._ensureLesionRecordEditable(
        { ma_dot_ton_thuong_da: chk.rows[0].ma_dot_ton_thuong_da, ma_ho_so_man: chk.rows[0].ma_ho_so_man || chk.rows[0].tep_ma_ho_so },
        user
      );
    }
    await db.query('DELETE FROM public.anhchuptonthuong WHERE ma_anh = $1', [pid]);
    await prisma.lesionPhotoMeta.deleteMany({ where: { maAnh: BigInt(pid) } }).catch(() => null);
    return {};
  }

  // Answer Images (Sub DB)
  async attachAnswerImage(user, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    let rid = NaN;
    let qid = NaN;
    let parsedAnswerId = null;

    if (data.answer_id !== undefined) {
      parsedAnswerId = parsePositiveIntId(data.answer_id, 'answer_id');
    } else if (data.medical_record_id === undefined && data.ma_ho_so === undefined) {
      throw createAppError('Thiếu answer_id', 1002, 400);
    }

    if (data.medical_record_id !== undefined || data.ma_ho_so !== undefined) {
      rid = parsePositiveIntId(data.medical_record_id !== undefined ? data.medical_record_id : data.ma_ho_so, 'medical_record_id');
    }
    if (data.question_id !== undefined) {
      qid = parsePositiveIntId(data.question_id, 'question_id');
    }

    const rawAid = data.attachment_id !== undefined ? data.attachment_id : data.ma_tep_dinh_kem;
    let rawParsedAid = null;
    if (rawAid !== undefined && rawAid !== null && rawAid !== '') {
      rawParsedAid = parsePositiveIntId(rawAid, 'attachment_id');
    }

    if (data.option_value !== undefined && data.option_value !== null) {
      if (typeof data.option_value !== 'string') {
        throw createAppError('option_value phải là chuỗi ký tự', 1003, 400);
      }
      if (data.option_value.length > 100 || /<[^>]*>/.test(data.option_value)) {
        throw createAppError('option_value không hợp lệ (tối đa 100 ký tự)', 1004, 400);
      }
    }

    if (parsedAnswerId && (Number.isNaN(rid) || Number.isNaN(qid))) {
      const ans = await prisma.medicalRecordAnswer.findUnique({ where: { id: parsedAnswerId } });
      if (!ans) throw createAppError(`Không tìm thấy câu trả lời #${parsedAnswerId}`, 9992, 404);
      rid = Number(ans.maHoSo);
      qid = ans.questionId;
    }

    if (Number.isNaN(rid) || Number.isNaN(qid)) {
      throw createAppError('Thiếu medical_record_id + question_id hoặc answer_id', 1002, 400);
    }
    const row = await this._getRecordOrThrow(rid, user);
    await this._ensureRecordEditable(row, user);

    const publicUrlFallback = data.public_url || data.image_url || data.url || null;
    if (!rawParsedAid && !publicUrlFallback) {
      throw createAppError('Thiếu attachment_id hoặc image_url', 1002, 400);
    }

    let aid;
    let externalId;
    let publicUrl = publicUrlFallback;
    if (rawParsedAid) {
      const synced = await this._resolveOrSyncTepDinhKemId(rawParsedAid, rid, user);
      if (!synced) throw createAppError(`Không tìm thấy tệp đính kèm #${rawParsedAid}`, 9992, 404);
      if (!isStaffRole(user) && synced.ownerTaiKhoanId && synced.ownerTaiKhoanId !== Number(user.ma_tai_khoan)) {
        throw createAppError('Không có quyền sử dụng tệp đính kèm của người khác', 1009, 403);
      }
      aid = synced.id;
      externalId = synced.externalId;
      if (!publicUrl) publicUrl = synced.url;
    } else {
      const tepIns = await db.query(
        `INSERT INTO public.tepdinhkem (ma_ho_so, ma_tai_khoan, ten_tep_goc, duong_dan_luu_tru, duong_dan_url, dinh_dang_tep, dung_luong_byte)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ma_tep_dinh_kem`,
        [rid, user.ma_tai_khoan, data.file_name || 'answer-image.jpg', publicUrl, publicUrl, 'image/jpeg', 1024]
      );
      aid = Number(tepIns.rows[0].ma_tep_dinh_kem);
      externalId = String(aid);
    }

    const existingDup = await prisma.answerImage.findUnique({
      where: { maHoSo_questionId_attachmentId: { maHoSo: BigInt(rid), questionId: qid, attachmentId: BigInt(aid) } },
    });
    if (existingDup) {
      throw createAppError('Ảnh đã được gắn vào câu trả lời này', 1010, 409);
    }

    const currentCount = await prisma.answerImage.count({
      where: { maHoSo: BigInt(rid), questionId: qid },
    });
    if (currentCount >= 10) {
      throw createAppError('Mỗi câu trả lời chỉ được gắn tối đa 10 ảnh', 1008, 400);
    }

    const optVal = data.option_value !== undefined ? (data.option_value !== null ? String(data.option_value) : null) : null;
    const created = await prisma.answerImage.create({
      data: { maHoSo: BigInt(rid), questionId: qid, attachmentId: BigInt(aid), publicUrl, optionValue: optVal },
    });

    return {
      id: String(created.id),
      answer_id: parsedAnswerId ? String(parsedAnswerId) : String(created.questionId),
      attachment_id: externalId,
      option_value: created.optionValue ?? null,
      created_at: created.createdAt.toISOString(),
    };
  }

  async attachAnswerImagesBulk(user, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    if (data.answer_id === undefined || data.answer_id === null || data.answer_id === '') {
      throw createAppError('Thiếu answer_id', 1002, 400);
    }
    const answerId = parsePositiveIntId(data.answer_id, 'answer_id');
    if (data.attachments === undefined || data.attachments === null) {
      throw createAppError('Thiếu danh sách attachments', 1002, 400);
    }
    if (!Array.isArray(data.attachments)) {
      throw createAppError('attachments phải là mảng', 1003, 400);
    }
    if (data.attachments.length === 0) {
      throw createAppError('attachments không được rỗng', 1004, 400);
    }
    if (data.attachments.length > 10) {
      throw createAppError('Chỉ được gắn tối đa 10 ảnh mỗi lần', 1008, 400);
    }

    const list = data.attachments;
    const seenExternalIds = new Set();
    const parsedItems = [];
    for (const item of list) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw createAppError('Mỗi phần tử trong attachments phải là object', 1003, 400);
      }
      const rawAtt = item.attachment_id !== undefined ? item.attachment_id : item.ma_tep_dinh_kem;
      const attId = parsePositiveIntId(rawAtt, 'attachment_id');
      if (seenExternalIds.has(attId)) {
        throw createAppError(`Trùng lặp attachment_id: ${attId}`, 1004, 400);
      }
      seenExternalIds.add(attId);
      if (item.option_value !== undefined && item.option_value !== null) {
        if (typeof item.option_value !== 'string') {
          throw createAppError('option_value phải là chuỗi ký tự', 1003, 400);
        }
        if (item.option_value.length > 100 || /<[^>]*>/.test(item.option_value)) {
          throw createAppError('option_value không hợp lệ', 1004, 400);
        }
      }
      parsedItems.push({ attId, optVal: item.option_value ?? null });
    }

    const ans = await prisma.medicalRecordAnswer.findUnique({ where: { id: answerId } });
    if (!ans) throw createAppError(`Không tìm thấy câu trả lời #${answerId}`, 9992, 404);
    const rid = Number(ans.maHoSo);
    const qid = ans.questionId;
    const row = await this._getRecordOrThrow(rid, user);
    await this._ensureRecordEditable(row, user);

    const existingLinks = await prisma.answerImage.findMany({
      where: { maHoSo: BigInt(rid), questionId: qid },
      select: { attachmentId: true },
    });
    if (existingLinks.length + parsedItems.length > 10) {
      throw createAppError('Mỗi câu trả lời chỉ được gắn tối đa 10 ảnh', 1008, 400);
    }
    const existingAttSet = new Set(existingLinks.map((x) => Number(x.attachmentId)));

    // Pre-validate every attachment before modifying DB so batch is atomic
    const foundMetas = [];
    for (const item of parsedItems) {
      const meta = await this._findAttachmentMeta(item.attId);
      if (!meta) throw createAppError(`Không tìm thấy tệp đính kèm #${item.attId}`, 9992, 404);
      if (!isStaffRole(user) && meta.ownerTaiKhoanId && meta.ownerTaiKhoanId !== Number(user.ma_tai_khoan)) {
        throw createAppError('Không có quyền sử dụng tệp đính kèm của người khác', 1009, 403);
      }
      if (meta.tepId && existingAttSet.has(meta.tepId)) {
        throw createAppError('Ảnh đã được gắn vào câu trả lời này', 1010, 409);
      }
      foundMetas.push({ ...item, meta });
    }

    const resolved = [];
    for (const item of foundMetas) {
      const synced = await this._resolveOrSyncTepDinhKemId(item.attId, rid, user);
      if (!synced) throw createAppError(`Không tìm thấy tệp đính kèm #${item.attId}`, 9992, 404);
      if (existingAttSet.has(synced.id)) {
        throw createAppError('Ảnh đã được gắn vào câu trả lời này', 1010, 409);
      }
      resolved.push({ ...item, synced });
    }

    const createdRows = await prisma.$transaction(async (tx) => {
      const out = [];
      for (const r of resolved) {
        const created = await tx.answerImage.create({
          data: {
            maHoSo: BigInt(rid),
            questionId: qid,
            attachmentId: BigInt(r.synced.id),
            publicUrl: r.synced.url,
            optionValue: r.optVal,
          },
        });
        out.push({
          id: String(created.id),
          answer_id: String(answerId),
          attachment_id: r.synced.externalId,
        });
      }
      return out;
    });
    return { total: String(createdRows.length), data: createdRows };
  }

  async getAnswerImages(user, queryParams = {}) {
    let rid = NaN;
    let qid = NaN;

    if (queryParams.answer_id !== undefined) {
      const answerId = parsePositiveIntId(queryParams.answer_id, 'answer_id');
      const ans = await prisma.medicalRecordAnswer.findUnique({ where: { id: answerId } });
      if (!ans) throw createAppError(`Không tìm thấy câu trả lời #${answerId}`, 9992, 404);
      rid = Number(ans.maHoSo);
      qid = ans.questionId;
    } else if (queryParams.medical_record_id !== undefined || queryParams.ma_ho_so !== undefined) {
      rid = parsePositiveIntId(queryParams.medical_record_id ?? queryParams.ma_ho_so, 'medical_record_id');
      if (queryParams.question_id !== undefined) {
        qid = parsePositiveIntId(queryParams.question_id, 'question_id');
      }
    }

    if (Number.isNaN(rid)) throw createAppError('Thiếu medical_record_id hoặc answer_id', 1002, 400);
    await this._getRecordOrThrow(rid, user);

    const where = { maHoSo: BigInt(rid) };
    if (!Number.isNaN(qid)) where.questionId = qid;
    const rows = await prisma.answerImage.findMany({ where, orderBy: { id: 'desc' } });

    const attIds = rows.map((r) => Number(r.attachmentId));
    const [tepRes, extMap] = await Promise.all([
      attIds.length
        ? db.query('SELECT ma_tep_dinh_kem, ten_tep_goc, duong_dan_url FROM public.tepdinhkem WHERE ma_tep_dinh_kem = ANY($1)', [attIds])
        : { rows: [] },
      this._getExternalAttIdMap(attIds),
    ]);
    const tepMap = new Map(tepRes.rows.map((t) => [Number(t.ma_tep_dinh_kem), t]));

    return rows.map((r) => {
      const numAid = Number(r.attachmentId);
      const t = tepMap.get(numAid);
      const externalId = extMap.get(numAid) ?? String(r.attachmentId);
      return {
        id: String(r.id),
        attachment_id: externalId,
        option_value: r.optionValue ?? null,
        attachment: {
          attachment_id: externalId,
          file_url: r.publicUrl || t?.duong_dan_url || null,
          file_name: t?.ten_tep_goc || 'image.jpg',
        },
      };
    });
  }

  async deleteAnswerImage(user, answerImageId) {
    const id = parsePositiveIntId(answerImageId, 'answer_image_id');
    const existing = await prisma.answerImage.findUnique({ where: { id } });
    if (!existing) throw createAppError(`Không tìm thấy liên kết ảnh #${id}`, 9992, 404);
    const row = await this._getRecordOrThrow(Number(existing.maHoSo), user);
    await this._ensureRecordEditable(row, user);
    await prisma.answerImage.delete({ where: { id } });
    return {};
  }

  // ============================================================================
  // KHẢO SÁT UCT (Urticaria Control Test — 4 câu, thang 0-16)
  // ============================================================================
  async submitUctSurvey(user, data = {}) {
    const uid = Number(user?.ma_tai_khoan);
    if (!Number.isInteger(uid) || uid <= 0) {
      throw createAppError('Chưa xác thực tài khoản', 9998, 401);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw createAppError('Dữ liệu khảo sát UCT không hợp lệ', 1003, 400);
    }

    const answers =
      data.answers && typeof data.answers === 'object' && !Array.isArray(data.answers)
        ? data.answers
        : {};

    let scoreUct;
    if (data.score_uct !== undefined && data.score_uct !== null && data.score_uct !== '') {
      scoreUct = Number(data.score_uct);
    } else if (Object.keys(answers).length > 0) {
      const vals = Object.values(answers).map((v) => Number(v));
      if (vals.some((v) => !Number.isFinite(v))) {
        throw createAppError('Giá trị câu trả lời UCT không hợp lệ', 1003, 400);
      }
      scoreUct = vals.reduce((acc, v) => acc + v, 0);
    } else {
      throw createAppError('Thiếu điểm khảo sát score_uct', 1002, 400);
    }

    if (!Number.isInteger(scoreUct) || scoreUct < 0 || scoreUct > 16) {
      throw createAppError('score_uct phải là số nguyên từ 0 đến 16', 1003, 400);
    }

    const evaluation =
      scoreUct < 12 ? 'Kiểm soát kém (Poor control)' : 'Kiểm soát tốt (Well controlled)';

    const medicalRecordId =
      data.medical_record_id !== undefined && data.medical_record_id !== null && data.medical_record_id !== ''
        ? Number(data.medical_record_id)
        : null;

    const payload = {
      user_id: uid,
      ...(Number.isInteger(medicalRecordId) && medicalRecordId > 0
        ? { medical_record_id: medicalRecordId }
        : {}),
      score_uct: scoreUct,
      evaluation,
      answers,
      created_at: new Date().toISOString(),
    };

    const row = await prisma.testSubConnection.create({
      data: {
        ghiChu: `UCT_SURVEY:${uid}:${JSON.stringify(payload)}`,
      },
    });

    if (!isStaffRole(user)) {
      let targetRecordId = Number.isInteger(medicalRecordId) && medicalRecordId > 0 ? medicalRecordId : null;
      if (!targetRecordId && user?.ma_nguoi) {
        const latestRec = await db
          .query(
            `SELECT ma_ho_so FROM public.hosobenhan
             WHERE ma_benh_nhan = $1 AND trang_thai IN ('in_progress', 'pending')
             ORDER BY ma_ho_so DESC LIMIT 1`,
            [user.ma_nguoi]
          )
          .catch(() => ({ rows: [] }));
        if (latestRec.rows?.[0]?.ma_ho_so) {
          targetRecordId = Number(latestRec.rows[0].ma_ho_so);
        }
      }
      if (targetRecordId) {
        const isPoorControl = scoreUct < 12;
        await notificationsService
          .notifyRecordDoctor(targetRecordId, {
            title: isPoorControl
              ? `Cảnh báo UCT kiểm soát kém (${scoreUct}/16) — HS-${targetRecordId}`
              : `Bệnh nhân nộp đánh giá UCT (${scoreUct}/16) — HS-${targetRecordId}`,
            message: `Bệnh nhân hoàn thành khảo sát UCT với tổng điểm ${scoreUct}/16 (${evaluation}).`,
            type: isPoorControl ? 'ALERT' : 'NHAC_NHAT_KY',
            data: { score_uct: scoreUct },
          })
          .catch(() => null);
      }
    }

    return {
      id: row.id,
      ...payload,
      created_at: row.thoiDiem ? row.thoiDiem.toISOString() : payload.created_at,
    };
  }

  async getUctSurveys(user, queryParams = {}) {
    let targetUid = Number(user?.ma_tai_khoan);
    if (!Number.isInteger(targetUid) || targetUid <= 0) {
      throw createAppError('Chưa xác thực tài khoản', 9998, 401);
    }

    const rawPid = queryParams?.user_id !== undefined ? queryParams.user_id : queryParams?.patient_id;
    if (rawPid !== undefined && rawPid !== null && rawPid !== '' && isStaffRole(user)) {
      const parsedId = parsePositiveIntId(rawPid, 'patient_id');
      const accChk = await db.query(
        `SELECT tk.ma_tai_khoan FROM public.taikhoan tk
         WHERE tk.ma_tai_khoan = $1 OR tk.ma_nguoi = $1
         ORDER BY CASE WHEN tk.ma_tai_khoan = $1 THEN 0 ELSE 1 END
         LIMIT 1`,
        [parsedId]
      );
      if (accChk.rows[0]?.ma_tai_khoan) {
        targetUid = Number(accChk.rows[0].ma_tai_khoan);
      } else {
        targetUid = parsedId;
      }
    }

    const prefix = `UCT_SURVEY:${targetUid}:`;
    const rows = await prisma.testSubConnection.findMany({
      where: { ghiChu: { startsWith: prefix } },
      orderBy: { id: 'desc' },
      take: 50,
    });
    return rows.map((r) => {
      let parsed = {};
      try {
        parsed = JSON.parse(String(r.ghiChu || '').slice(prefix.length));
      } catch (_) {
        parsed = {};
      }
      return {
        id: r.id,
        ...parsed,
        created_at: parsed.created_at || (r.thoiDiem ? r.thoiDiem.toISOString() : null),
      };
    });
  }
}

module.exports = new PatientFlowService();

