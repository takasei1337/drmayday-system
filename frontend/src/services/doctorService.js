import { getStoredUser } from "./apiClient.js";
import apiClient from "./apiClient.js";
import { extractArrayData } from "./apiHelpers.js";
import { medicalRecordService } from "./medicalRecordService.js";

function normalizeQueueRecord(r = {}) {
  return {
    ...r,
    medical_record_id: r.medical_record_id ? String(r.medical_record_id) : null,
    record_code: r.record_code || (r.medical_record_id ? `HS-${r.medical_record_id}` : `BN-${r.patient_id}`),
    patient_id: r.patient_id ? String(r.patient_id) : null,
    patient_name: r.patient_name || r.full_name || "Bệnh nhân",
    phone: r.phone || r.so_dien_thoai || "",
    bhyt: r.bhyt || r.bhyt_so_the || r.health_insurance_number || "",
    clinical_type:
      r.clinical_type ||
      (r.loai_benh_an === "TUY_CHINH" || r.loai_benh_an === "CUSTOM"
        ? "custom"
        : r.loai_benh_an === "MAN" ||
          r.loai_benh_an === "CHRONIC" ||
          r.template_id === "TMPL_URTICARIA_CHRONIC_INIT"
        ? "chronic"
        : r.loai_benh_an === "CAP" || r.loai_benh_an === "ACUTE" || r.template_id === "TMPL_URTICARIA_ACUTE" ? "acute" : null),
    diagnosis: r.diagnosis || r.instructions || r.chan_doan_ban_dau_phong_kham || "",
    status: r.status || r.trang_thai || "pending",
  };
}

export const doctorService = {
  async getQueue(params = { status: "all", include_completed: "true" }, config = {}) {
    const res = await apiClient.get("/doctor/queue", { params, ...config });
    return extractArrayData(res).map(normalizeQueueRecord);
  },

  async searchPatients(params, config = {}) {
    const res = await apiClient.get("/doctor/patients/search", { params, ...config });
    const items = extractArrayData(res);
    return { items, total: Number(res.total_records ?? res.data?.total_records ?? items[0]?.total_records ?? items.length) };
  },

  async checkOwnership(recordId) {
    const row = await medicalRecordService.getById(recordId);
    if (String(row?.medical_record_id) !== String(recordId) || row?.status !== "in_progress" || !row.assigned_doctor_id ||
        Number(row.assigned_doctor_id) !== Number(getStoredUser().user_id)) {
      throw new Error("Hồ sơ không còn do bạn phụ trách hoặc đã đóng. Hãy tải lại danh sách.");
    }
    return row;
  },

  async acceptRecord(recordId, config = {}) {
    await apiClient.post(`/doctor/medical-records/${recordId}/accept`, {}, config);
    return this.checkOwnership(recordId);
  },

  async completeRecord(recordId, payload, config = {}) {
    const res = await apiClient.post(`/doctor/medical-records/${recordId}/complete`, payload, config);
    if (res.data?.status !== "completed") throw new Error("Chưa xác nhận được trạng thái đóng bệnh án. Hãy tải lại hồ sơ.");
    return res.data;
  },

  async getLabResults(recordId, config = {}) {
    const res = await apiClient.get(`/doctor/medical-records/${recordId}/lab-results`, config);
    return extractArrayData(res);
  },

  async openRecord(patientId, type) {
    // docpat01/02 returns the person ID. Record creation resolves an account ID first.
    const patient = await medicalRecordService.getPatientDetail(patientId);
    if (!patient?.ma_tai_khoan || Number(patient.ma_benh_nhan) !== Number(patientId)) {
      throw new Error("Chưa xác minh được tài khoản bệnh nhân. Không tạo bệnh án.");
    }
    const created = await medicalRecordService.createRecord({
      patient_id: patient.ma_tai_khoan,
      template_id: type === "MAN" ? "TMPL_URTICARIA_CHRONIC_INIT" : "TMPL_URTICARIA_ACUTE",
      loai_benh_an: type,
      status: "pending",
    });
    if (!created?.medical_record_id) throw new Error("Chưa xác nhận được mã hồ sơ. Kiểm tra danh sách trước khi tạo lại.");
    return created;
  },

  async createLabOrder(recordId, payload, config = {}) {
    const res = await apiClient.post(`/doctor/medical-records/${recordId}/lab-results`, payload, config);
    const data = res?.data || null;
    if (!data) return null;
    return {
      ...data,
      id:
        data.id ||
        (data.ma_ket_qua_can_lam_sang != null
          ? String(data.ma_ket_qua_can_lam_sang)
          : undefined),
    };
  },

  async updateLabResult(labId, payload, config = {}) {
    const res = await apiClient.patch(`/doctor/lab-results/${labId}`, payload, config);
    return res?.data || null;
  },

  async createPrescription(recordId, payload, config = {}) {
    const res = await apiClient.post(`/doctor/medical-records/${recordId}/prescriptions`, payload, config);
    if (!res.data?.prescription_id && !res.data?.ma_don_thuoc) throw new Error("Chưa xác nhận được mã đơn thuốc.");
    return res.data;
  },

  async getLesionImages(recordId, config = {}) {
    const res = await apiClient.get(`/doctor/medical-records/${recordId}/lesion-images`, config);
    return extractArrayData(res);
  },

  async analyzeLesionPhotoAi(photoId, config = {}) {
    const res = await apiClient.post(`/doctor/lesion-photos/${photoId}/analyze-ai`, {}, config);
    return res?.data || null;
  },

  async getHydratedRecordById(recordId, queueFallback = null, config = {}) {
    // Always verify direct record access via GET /api/v1/medical_records/:id
    const detail = await medicalRecordService.getById(recordId, config);

    if (String(detail?.medical_record_id) !== String(recordId)) throw new Error("Mã hồ sơ trả về không khớp.");
    const [summary, candidate, answers] = await Promise.all([
      medicalRecordService.getSummary(recordId, { ...config, silent: true }).catch(() => null),
      detail?.patient_id
        ? medicalRecordService.getPatientDetail(queueFallback?.patient_id || detail.patient_id, { ...config, silent: true }).catch(() => null)
        : Promise.resolve(null),
      medicalRecordService.getAnswers(recordId, { ...config, silent: true }).catch(() => null),
    ]);

    // Detail may use the account ID, while /patients/:id uses the person ID.
    let patientDetail = candidate && (Number(candidate.ma_tai_khoan) === Number(detail.patient_id)
      || (!candidate.ma_tai_khoan && Number(candidate.ma_benh_nhan) === Number(detail.patient_id)))
      ? candidate : null;
    let resolvedFallback = queueFallback;
    if (!resolvedFallback && !patientDetail) {
      const queueList = await this.getQueue(
        { status: "all", include_completed: "true" },
        { ...config, silent: true }
      ).catch(() => []);
      resolvedFallback =
        queueList.find((r) => String(r.medical_record_id) === String(recordId)) || null;
      if (resolvedFallback?.patient_id) {
        patientDetail = await medicalRecordService
          .getPatientDetail(resolvedFallback.patient_id, { ...config, silent: true })
          .catch(() => null);
      }
    }
    const merged = {
      ...(resolvedFallback || {}),
      ...detail,
      medical_record_id: String(detail.medical_record_id),
      record_code: resolvedFallback?.record_code || `HS-${detail.medical_record_id}`,
      patient_id: String(detail.patient_id),
      patient_name:
        summary?.patient_name ||
        patientDetail?.ho_ten ||
        patientDetail?.full_name ||
        resolvedFallback?.patient_name ||
        `Bệnh nhân #${detail.patient_id}`,
      phone:
        patientDetail?.so_dien_thoai ||
        patientDetail?.phone ||
        resolvedFallback?.phone ||
        "",
      bhyt:
        patientDetail?.bhyt_so_the ||
        patientDetail?.health_insurance_number ||
        resolvedFallback?.bhyt ||
        "",
      gender:
        patientDetail?.gioi_tinh ||
        patientDetail?.gender ||
        resolvedFallback?.raw_gender ||
        resolvedFallback?.gender ||
        "",
      dob:
        patientDetail?.ngay_sinh ||
        patientDetail?.date_of_birth ||
        resolvedFallback?.dob || resolvedFallback?.date_of_birth ||
        null,
      clinical_type:
        detail.loai_benh_an === "TUY_CHINH" || detail.loai_benh_an === "CUSTOM"
          ? "custom"
          : detail.loai_benh_an === "MAN" || detail.loai_benh_an === "CHRONIC" || detail.template_id === "TMPL_URTICARIA_CHRONIC_INIT"
          ? "chronic"
          : detail.loai_benh_an === "CAP" || detail.template_id === "TMPL_URTICARIA_ACUTE"
          ? "acute"
          : detail.clinical_type || resolvedFallback?.clinical_type || null,
      diagnosis:
        detail.instructions ||
        resolvedFallback?.diagnosis ||
        "",
      instructions: detail.instructions || resolvedFallback?.instructions || "",
      status: detail.status || resolvedFallback?.status || "pending",
      room_name: resolvedFallback?.room_name || null,
      uas7_total: resolvedFallback?.uas7_total ?? null,
      allergies: resolvedFallback?.allergies || patientDetail?.tien_su_di_ung || null,
      answers: answers || [],
      answersUnavailable: answers === null,
    };

    return normalizeQueueRecord(merged);
  },

  async createPatient(payload, config = {}) {
    const res = await apiClient.post("/doctor/patients", payload, config);
    return res?.data || null;
  },
};

export default doctorService;
