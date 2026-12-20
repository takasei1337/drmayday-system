const db = require('../../config/db');
const prisma = require('../../config/prisma');
const medrec01Service = require('./medrec01.service');
const { createBusinessError } = require('./medical_records.helper');

const CLINICAL_RULE_VERSION = 'CLINICAL_RULE_V1';

/**
 * Quy tắc lâm sàng phân loại CAP / MAN dựa trên dữ liệu câu trả lời đã lưu trên Main DB.
 * (Theo đặc tả bệnh viện: thời gian nổi mày đay >= 6 tuần => Mạn tính (MAN), < 6 tuần => Cấp tính (CAP))
 */
function evaluateClinicalRule(savedAnswers = {}) {
  const durationCode = String(
    savedAnswers.THOI_GIAN_KEO_DAI ||
      savedAnswers.Q_DURATION_WEEKS ||
      savedAnswers.Q_CLASSIFY_02 ||
      ''
  )
    .trim()
    .toUpperCase();

  if (
    durationCode === 'TREN_6_TUAN' ||
    durationCode === 'TU_6_TUAN_TRO_LEN' ||
    durationCode === 'GE_6_WEEKS' ||
    durationCode === 'CHRONIC' ||
    durationCode === 'MAN'
  ) {
    return 'MAN';
  }
  if (
    typeof savedAnswers.THOI_GIAN_TUAN === 'number' &&
    savedAnswers.THOI_GIAN_TUAN >= 6
  ) {
    return 'MAN';
  }
  return 'CAP';
}

function coerceAnswerValueForDb(dbType, rawVal) {
  if (rawVal === null || rawVal === undefined) return null;
  if (dbType === 'SO') {
    const n = Number(rawVal);
    return Number.isFinite(n) ? n : rawVal;
  }
  if (dbType === 'CO_KHONG') {
    if (typeof rawVal === 'boolean') return rawVal;
    const s = String(rawVal).trim().toLowerCase();
    if (s === 'true' || s === 'co' || s === 'yes' || s === '1') return true;
    if (s === 'false' || s === 'khong' || s === 'no' || s === '0') return false;
    return rawVal;
  }
  if (dbType === 'CHON_NHIEU') {
    return Array.isArray(rawVal) ? rawVal.map((v) => String(v).trim()) : [String(rawVal).trim()];
  }
  return String(rawVal).trim();
}

class Medrec02Service {
  /**
   * Chuẩn hóa input câu trả lời thành JSON object {"MA_CAU_HOI": giá trị} theo fn_luu_cau_tra_loi
   */
  buildDbAnswerPayload(answers, dbQuestions) {
    const qTypeMap = new Map(dbQuestions.map((q) => [q.question_id, q.db_type]));
    const jsonPayload = {};

    if (Array.isArray(answers)) {
      for (const item of answers) {
        if (!item || typeof item !== 'object') continue;
        const qCode = typeof item.question_id === 'string' ? item.question_id.trim() : '';
        if (!qCode || !qTypeMap.has(qCode)) continue;
        const rawVal =
          item.option_value !== undefined
            ? item.option_value
            : item.answer_value !== undefined
            ? item.answer_value
            : item.value !== undefined
            ? item.value
            : item.answer_text;
        jsonPayload[qCode] = coerceAnswerValueForDb(qTypeMap.get(qCode), rawVal);
      }
    } else if (answers && typeof answers === 'object') {
      for (const [key, rawVal] of Object.entries(answers)) {
        const qCode = String(key).trim();
        if (!qCode || !qTypeMap.has(qCode)) continue;
        jsonPayload[qCode] = coerceAnswerValueForDb(qTypeMap.get(qCode), rawVal);
      }
    }

    return jsonPayload;
  }

  /**
   * Chạy 1 transaction chuẩn 14_12 trên Main DB:
   * fn_tao_phieu_phan_loai -> fn_luu_cau_tra_loi -> fn_doc_cau_tra_loi -> áp rule CAP/MAN -> fn_nop_phieu_phan_loai
   */
  async persistClassificationInMainDb(jsonPayload, user = null) {
    const maBenhNhan = user?.ma_benh_nhan ? Number(user.ma_benh_nhan) : null;
    const maNguoiTraLoi = user?.ma_nguoi ? Number(user.ma_nguoi) : null;

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const createRes = await client.query(
        'SELECT public.fn_tao_phieu_phan_loai($1, $2) AS ma_phieu',
        [maBenhNhan, maNguoiTraLoi]
      );
      const maPhieu = Number(createRes.rows[0].ma_phieu);

      await client.query('SELECT public.fn_luu_cau_tra_loi($1, $2::jsonb)', [
        maPhieu,
        JSON.stringify(jsonPayload),
      ]);

      const readRes = await client.query(
        'SELECT public.fn_doc_cau_tra_loi($1) AS answers',
        [maPhieu]
      );
      const savedAnswers = readRes.rows[0]?.answers || {};
      const suggestedType = evaluateClinicalRule(savedAnswers);

      await client.query(
        'SELECT public.fn_nop_phieu_phan_loai($1, $2, $3)',
        [maPhieu, suggestedType, CLINICAL_RULE_VERSION]
      );

      await client.query('COMMIT');
      return {
        maPhieu,
        suggestedType,
        savedAnswers,
        ruleVersion: CLINICAL_RULE_VERSION,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      if (err.code === 'P0001') {
        throw createBusinessError(err.message, 4006, 400);
      }
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * medrec02: Tiếp nhận câu trả lời phân loại, lưu phiếu phân loại trên Main DB (14_12)
   * và trả về kết quả gợi ý CAP/MAN kèm template phù hợp.
   */
  async classifyMedicalRecord(answers, user = null) {
    if (!answers || (Array.isArray(answers) && answers.length === 0)) {
      throw createBusinessError('Classification options incomplete', 4006, 400);
    }

    const dbQuestions = await medrec01Service.getClassifyQuestions({ includeOptionalFreeText: true });
    const jsonPayload = this.buildDbAnswerPayload(answers, dbQuestions);

    if (Object.keys(jsonPayload).length === 0) {
      throw createBusinessError('Classification options incomplete', 4006, 400);
    }

    const persisted = await this.persistClassificationInMainDb(jsonPayload, user);
    const targetCodeTemplate =
      persisted.suggestedType === 'MAN' ? 'TMPL_URTICARIA_CHRONIC_INIT' : 'TMPL_URTICARIA_ACUTE';
    const fallbackName =
      persisted.suggestedType === 'MAN'
        ? 'Mẫu bệnh án Mày đay Mạn tính - Khám lần đầu'
        : 'Mẫu bệnh án Mày đay Cấp tính';

    const template = await prisma.template
      .findFirst({
        where: { codeTemplate: targetCodeTemplate, isActive: true },
        include: {
          sections: {
            orderBy: { orderIndex: 'asc' },
            include: { questions: { orderBy: { orderIndex: 'asc' } } },
          },
        },
      })
      .catch(() => null);

    return {
      classification_id: persisted.maPhieu,
      suggested_type: persisted.suggestedType,
      rule_version: persisted.ruleVersion,
      id: template ? template.id : null,
      template_id: template ? template.codeTemplate : targetCodeTemplate,
      template_name: template ? template.title : fallbackName,
      description: template ? template.description : null,
      version: template ? template.version : 1,
      sections: template
        ? template.sections.map((sec) => ({
            section_id: sec.id,
            title: sec.sectionName,
            order_index: sec.orderIndex,
            questions: sec.questions.map((ques) => ({
              question_id: ques.id,
              question_text: ques.questionText,
              type_question: ques.questionType,
              options: ques.options,
              is_required: ques.isRequired,
              order_index: ques.orderIndex,
            })),
          }))
        : [],
    };
  }
}

module.exports = new Medrec02Service();
module.exports.evaluateClinicalRule = evaluateClinicalRule;
module.exports.CLINICAL_RULE_VERSION = CLINICAL_RULE_VERSION;


