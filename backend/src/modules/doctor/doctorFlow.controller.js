const db = require('../../config/db');
const prisma = require('../../config/prisma');
const { sheetSuccess, handleControllerError } = require('../../common/response');
const { createAppError, parsePositiveIntId } = require('../patient/patient.helpers');
const patientService = require('../patient/patient.service');
const patientFlowService = require('../patient/patientFlow.service');
const notificationsService = require('../notifications/notifications.service');

function formatLocalYmd(val) {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
    return val.trim().slice(0, 10);
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
}

/**
 * Controller điều phối các API màn hình Bác sĩ (Queue, Lab Requests/Results, Prescriptions)
 * tái sử dụng trực tiếp dịch vụ của patientFlow & CSDL chính.
 */
class DoctorFlowController {
  async getQueue(req, res, next) {
    try {
      const statusFilter = String(req.query.status || 'all').toLowerCase().trim();
      const includeCompleted = req.query.include_completed === 'true';

      const conditions = [];
      const params = [];
      if (statusFilter && statusFilter !== 'all') {
        params.push(statusFilter);
        conditions.push(`hs.trang_thai = $${params.length}`);
      } else if (!includeCompleted) {
        conditions.push(`hs.trang_thai IN ('pending', 'in_progress')`);
      }

      const isExplicitCancelled = statusFilter === 'cancelled';
      const sourceTable = isExplicitCancelled ? 'public.hosobenhan' : 'public.v_hosobenhan_hieu_luc';
      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const hsRes = await db.query(
        `SELECT hs.ma_ho_so, hs.ma_benh_nhan, hs.loai_benh_an, hs.trang_thai,
                hs.chan_doan_ban_dau_phong_kham, hs.thoi_diem_kham_lan_dau,
                ng.ho_ten AS patient_name, ng.so_dien_thoai AS phone,
                ng.gioi_tinh AS raw_gender, ng.ngay_sinh AS patient_dob,
                bn.bhyt_so_the AS bhyt,
                (SELECT COALESCE(SUM(u.diem_uas_ngay), 0)::INT
                 FROM public.nhatkyuashangngay u
                 WHERE u.ma_ho_so_man = hs.ma_ho_so) AS uas7_total
         FROM ${sourceTable} hs
         JOIN public.benhnhan bn ON hs.ma_benh_nhan = bn.ma_benh_nhan
         JOIN public.nguoi ng ON bn.ma_benh_nhan = ng.ma_nguoi
         ${whereSql}
         ORDER BY hs.ma_ho_so DESC
         LIMIT 200`,
        params
      );

      const metas = hsRes.rows.length
        ? await prisma.medicalRecordMeta
            .findMany({ where: { maHoSo: { in: hsRes.rows.map((r) => BigInt(r.ma_ho_so)) } } })
            .catch(() => [])
        : [];
      const metaMap = new Map(metas.map((m) => [Number(m.maHoSo), m]));

      const docAccIds = [...new Set(metas.map((m) => (m.assignedDoctorId ? Number(m.assignedDoctorId) : null)).filter(Boolean))];
      const docNameMap = new Map();
      if (docAccIds.length > 0) {
        const docRes = await db.query(
          `SELECT tk.ma_tai_khoan, ng.ho_ten
           FROM public.taikhoan tk
           JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
           WHERE tk.ma_tai_khoan = ANY($1)`,
          [docAccIds]
        );
        docRes.rows.forEach((d) => docNameMap.set(Number(d.ma_tai_khoan), d.ho_ten));
      }

      const items = hsRes.rows.map((r) => {
        const meta = metaMap.get(Number(r.ma_ho_so));
        const assignedDocId = meta?.assignedDoctorId ? Number(meta.assignedDoctorId) : null;
        const dobYmd = formatLocalYmd(r.patient_dob);
        return {
          medical_record_id: String(r.ma_ho_so),
          record_code: `HS-${r.ma_ho_so}`,
          patient_id: String(r.ma_benh_nhan),
          patient_name: r.patient_name,
          phone: r.phone || '',
          gender: r.raw_gender === 'Nu' ? 'female' : r.raw_gender === 'Nam' ? 'male' : null,
          raw_gender: r.raw_gender || null,
          date_of_birth: dobYmd,
          patient_dob: r.patient_dob || null,
          bhyt: r.bhyt || null,
          loai_benh_an: r.loai_benh_an,
          clinical_type:
            r.loai_benh_an === 'CAP' ? 'acute' : r.loai_benh_an === 'MAN' ? 'chronic' : 'custom',
          diagnosis: r.chan_doan_ban_dau_phong_kham || meta?.doctorConclusion || null,
          room_name: 'Phòng khám Da liễu',
          assigned_doctor_id: assignedDocId ? String(assignedDocId) : null,
          assigned_doctor_name: assignedDocId ? docNameMap.get(assignedDocId) || `BS #${assignedDocId}` : null,
          status: r.trang_thai,
          uas7_total: r.loai_benh_an === 'MAN' ? Number(r.uas7_total || 0) : null,
          created_at: r.thoi_diem_kham_lan_dau ? new Date(r.thoi_diem_kham_lan_dau).toISOString() : null,
        };
      });

      return sheetSuccess(res, items, 'Lấy hàng đợi khám bệnh thành công');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async getLabResults(req, res, next) {
    try {
      const rid = parsePositiveIntId(req.params.recId, 'medical_record_id');
      const hs = await patientFlowService._getRecordOrThrow(rid, req.user);
      const rowsRes = await db.query(
        `SELECT k.*, m.eo, m.ba_bach_cau, m.anti_tpo, m.tsh, m.ft4, m.ft3,
                c.lym, c.neu, c.plt, c.tryptase_cap, c.tryptase_nen,
                pk.ma_ho_so, pk.ngay_kham
         FROM public.ketquacanlamsang k
         JOIN public.phienkham pk ON k.ma_phien_kham = pk.ma_phien_kham
         LEFT JOIN public.ketquacanlamsangman m ON m.ma_ket_qua_can_lam_sang = k.ma_ket_qua_can_lam_sang
         LEFT JOIN public.ketquacanlamsangcap c ON c.ma_ket_qua_can_lam_sang = k.ma_ket_qua_can_lam_sang
         WHERE pk.ma_ho_so = $1
         ORDER BY k.ma_ket_qua_can_lam_sang DESC`,
        [Number(hs.ma_ho_so)]
      );
      return sheetSuccess(res, rowsRes.rows, 'Lấy kết quả cận lâm sàng thành công');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async createLabOrder(req, res, next) {
    try {
      const rid = parsePositiveIntId(req.params.recId, 'medical_record_id');
      const tests = Array.isArray(req.body?.tests) ? req.body.tests.filter(Boolean) : [];
      if (tests.length === 0) {
        throw createAppError('Vui lòng chọn ít nhất một xét nghiệm cận lâm sàng', 1002, 400);
      }

      const data = await patientFlowService.createLabResult(req.user, {
        medical_record_id: rid,
        xet_nghiem_khac: tests.join(', '),
        can_lam_sang_khac_ghi_ro: req.body?.note || null,
      });
      const patientUid = await patientFlowService._getAccountIdByPatientId(
        (await patientFlowService._getRecordOrThrow(rid, req.user)).ma_benh_nhan
      );
      if (patientUid) {
        notificationsService
          .sendSystemNotification(patientUid, {
            title: `Chỉ định cận lâm sàng mới (HS-${rid})`,
            message: `Bác sĩ đã chỉ định xét nghiệm: ${tests.join(', ')}`,
            type: 'DOCTOR',
            data: { medical_record_id: String(rid) },
          })
          .catch(() => null);
      }
      return sheetSuccess(res, data, 'Phát phiếu chỉ định xét nghiệm thành công', 201);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async updateLabResult(req, res, next) {
    try {
      const labId = parsePositiveIntId(req.params.labId, 'lab_result_id');
      const chk = await db.query('SELECT * FROM public.ketquacanlamsang WHERE ma_ket_qua_can_lam_sang = $1 LIMIT 1', [labId]);
      if (!chk.rows[0]) {
        throw createAppError(`Không tìm thấy phiếu cận lâm sàng #${labId}`, 9992, 404);
      }

      const body = req.body || {};
      const sets = [];
      const vals = [];
      let idx = 1;
      const pushNum = (col, val, targetSets, targetVals, nextIdx) => {
        if (val !== undefined && val !== null && val !== '') {
          const n = Number(val);
          if (Number.isNaN(n)) throw createAppError(`${col} phải là số hợp lệ`, 1003, 400);
          targetSets.push(`${col} = $${nextIdx()}`);
          targetVals.push(n);
        }
      };
      pushNum('ige_toan_phan', body.ige_toan_phan, sets, vals, () => idx++);
      pushNum('wbc', body.wbc, sets, vals, () => idx++);
      pushNum('crp', body.crp, sets, vals, () => idx++);
      if (body.can_lam_sang_khac_ghi_chu !== undefined) {
        sets.push(`can_lam_sang_khac_ghi_chu = $${idx++}`);
        vals.push(body.can_lam_sang_khac_ghi_chu);
      }

      const manSets = [];
      const manVals = [];
      let mIdx = 1;
      pushNum('eo', body.eo, manSets, manVals, () => mIdx++);
      pushNum('anti_tpo', body.anti_tpo, manSets, manVals, () => mIdx++);
      pushNum('tsh', body.tsh, manSets, manVals, () => mIdx++);

      if (sets.length === 0 && manSets.length === 0) {
        throw createAppError('Không có dữ liệu cập nhật xét nghiệm', 1002, 400);
      }

      if (sets.length > 0) {
        sets.push('thoi_diem_cap_nhat = NOW()');
        vals.push(labId);
        await db.query(`UPDATE public.ketquacanlamsang SET ${sets.join(', ')} WHERE ma_ket_qua_can_lam_sang = $${idx}`, vals);
      }
      if (manSets.length > 0) {
        manVals.push(labId);
        await db.query(`UPDATE public.ketquacanlamsangman SET ${manSets.join(', ')} WHERE ma_ket_qua_can_lam_sang = $${mIdx}`, manVals);
      }

      const refreshed = await db.query(
        `SELECT k.*, m.eo, m.anti_tpo, m.tsh, pk.ma_ho_so
         FROM public.ketquacanlamsang k
         LEFT JOIN public.ketquacanlamsangman m ON m.ma_ket_qua_can_lam_sang = k.ma_ket_qua_can_lam_sang
         LEFT JOIN public.phienkham pk ON pk.ma_phien_kham = k.ma_phien_kham
         WHERE k.ma_ket_qua_can_lam_sang = $1`,
        [labId]
      );
      const labRow = refreshed.rows[0];
      if (labRow?.ma_ho_so) {
        const hs = await patientFlowService._getRecordOrThrow(labRow.ma_ho_so, req.user).catch(() => null);
        const patientUid = hs ? await patientFlowService._getAccountIdByPatientId(hs.ma_benh_nhan) : null;
        if (patientUid) {
          notificationsService
            .sendSystemNotification(patientUid, {
              title: `Đã có kết quả xét nghiệm LAB-#${labId}`,
              message: `Kết quả cận lâm sàng cho hồ sơ HS-${labRow.ma_ho_so} đã được bác sĩ cập nhật.`,
              type: 'DOCTOR',
              data: { medical_record_id: String(labRow.ma_ho_so), lab_result_id: String(labId) },
            })
            .catch(() => null);
        }
      }
      return sheetSuccess(res, labRow, 'Cập nhật kết quả cận lâm sàng thành công');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async createPrescription(req, res, next) {
    try {
      const payload = { ...(req.body || {}), medical_record_id: req.params.id };
      const data = await patientFlowService.createPrescription(req.user, payload);
      const rid = parsePositiveIntId(req.params.id, 'medical_record_id');
      const hs = await patientFlowService._getRecordOrThrow(rid, req.user).catch(() => null);
      const patientUid = hs ? await patientFlowService._getAccountIdByPatientId(hs.ma_benh_nhan) : null;
      if (patientUid) {
        notificationsService
          .sendSystemNotification(patientUid, {
            title: `Đơn thuốc mới (HS-${rid})`,
            message: `Bác sĩ đã kê đơn thuốc điều trị cho hồ sơ HS-${rid}. Vui lòng kiểm tra hướng dẫn dùng thuốc.`,
            type: 'PRESCRIPTION',
            data: { medical_record_id: String(rid) },
          })
          .catch(() => null);
      }
      return sheetSuccess(res, data, 'Tạo đơn thuốc thành công', 201);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }
}

module.exports = new DoctorFlowController();
