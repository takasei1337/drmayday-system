import apiClient from "./apiClient.js";
import { extractArrayData } from "./apiHelpers.js";

export function normalizeClassifyQuestions(rawList) {
  const list = Array.isArray(rawList) ? rawList : [];
  return list.map((q) => ({
    question_id: String(q.question_id || ""),
    question_text: String(q.question_text || ""),
    type_question: String(q.type_question || "radio").toLowerCase(),
    options: Array.isArray(q.options)
      ? q.options.map((opt, idx) => ({
          id: opt.id ?? idx + 1,
          option_text: String(opt.option_text || opt.option_value || ""),
          option_value: String(opt.option_value || ""),
        }))
      : [],
  }));
}

export const medicalRecordService = {
  async getClassifyQuestions(config = {}) {
    const res = await apiClient.get("/medical_records/classify-questions", config);
    return normalizeClassifyQuestions(extractArrayData(res));
  },

  async classifyMedicalRecord(answers, config = {}) {
    const payload = Array.isArray(answers) ? { answers } : answers;
    const res = await apiClient.post("/medical_records/classify", payload, config);
    return res?.data || null;
  },

  async listRecords(params = {}, config = {}) {
    const res = await apiClient.get("/medical_records", { params, ...config });
    return {
      items: extractArrayData(res),
      total: Number(res?.total ?? res?.data?.total ?? extractArrayData(res).length),
    };
  },

  async getById(recordId, config = {}) {
    const res = await apiClient.get(`/medical_records/${recordId}`, config);
    if (String(res.data?.medical_record_id) !== String(recordId)) throw new Error("Mã bệnh án không khớp.");
    return res.data;
  },

  async getSummary(recordId, config = {}) {
    const res = await apiClient.get(`/medical_records/${recordId}/summary`, config);
    return res?.data || null;
  },

  async getHistoryTimeline(recordId, config = {}) {
    const res = await apiClient.get(`/medical_records/${recordId}/history`, config);
    return res?.data || null;
  },

  async getAnswers(recordId, config = {}) {
    const res = await apiClient.get(`/medical_records/${recordId}/answers`, config);
    return extractArrayData(res);
  },

  async saveAnswers(recordId, answers, config = {}) {
    const res = await apiClient.put(`/medical_records/${recordId}/answers`, { answers }, config);
    return res?.data || null;
  },

  async getSessions(recordId, config = {}) {
    const res = await apiClient.get(`/medical_records/${recordId}/sessions`, config);
    return extractArrayData(res);
  },

  async createSession(recordId, payload = {}, config = {}) {
    const res = await apiClient.post(`/medical_records/${recordId}/sessions`, payload, config);
    if (!res.data?.ma_phien_kham) throw new Error("Chưa xác nhận được mã phiên khám. Hãy tải lại lịch sử.");
    return res.data;
  },

  async createRecord(payload, config = {}) {
    const res = await apiClient.post("/medical_records", payload, config);
    return res?.data || null;
  },

  async updateRecord(recordId, payload, config = {}) {
    const res = await apiClient.put(`/medical_records/${recordId}`, payload, config);
    return res?.data || null;
  },

  async closeRecord(recordId, config = {}) {
    const res = await apiClient.post(`/medical_records/${recordId}/close`, {}, config);
    return res?.data || null;
  },

  async deleteRecord(recordId, config = {}) {
    const res = await apiClient.delete(`/medical_records/${recordId}`, config);
    return res?.data || null;
  },

  async getPatientHistory(patientId, config = {}) {
    const res = await apiClient.get(`/medical_records/patients/${patientId}/history`, config);
    const rows = extractArrayData(res);
    const needsMeta = rows.some((r) => !r.template_id && !r.loai_benh_an && !r.clinical_type);
    if (!needsMeta) return rows;

    const listRes = await this.listRecords(
      { page: 1, limit: 100, patient_id: patientId },
      { ...config, silent: true }
    ).catch(() => ({ items: [] }));
    const metaById = new Map(
      (listRes.items || []).map((item) => [String(item.medical_record_id), item])
    );

    return rows.map((r) => {
      const meta = metaById.get(String(r.medical_record_id));
      if (!meta) return r;
      const tpl = String(meta.template_id || "").toUpperCase();
      const clinicalType =
        meta.clinical_type ||
        (tpl.includes("ACUTE")
          ? "acute"
          : tpl.includes("CHRONIC")
          ? "chronic"
          : tpl.includes("CUSTOM")
          ? "custom"
          : undefined);
      return {
        ...meta,
        ...r,
        ...(clinicalType ? { clinical_type: clinicalType } : {}),
      };
    });
  },

  async getPatientDetail(patientId, config = {}) {
    const res = await apiClient.get(`/patients/${patientId}`, config);
    return res?.data || null;
  },

  async getPrescriptionsByRecord(recordId, config = {}) {
    const res = await apiClient.get(`/prescriptions/${recordId}`, config);
    return extractArrayData(res);
  },

  async getLabResultsByRecord(recordId, config = {}) {
    const res = await apiClient.get(`/lab-results/${recordId}`, config);
    return extractArrayData(res);
  },

  async getTemplateDetail(templateIdOrCode, config = {}) {
    const res = await apiClient.get(`/templates/${templateIdOrCode}`, config);
    return res?.data || null;
  },

  async getFullRecordBundle(recordId, { expectedPatientId, ...config } = {}) {
    // Primary canonical endpoint GET /api/v1/medical_records/:id MUST succeed cleanly (throws 404/403 if invalid/unauthorized)
    const detail = await this.getById(recordId, config);
    // Patient views must establish ownership before requesting related data.
    // An older API may omit patient_id, in which case check the patient's history.
    if (expectedPatientId !== undefined) {
      const matches = row => String(row.patient_id) === String(expectedPatientId);
      const owned = expectedPatientId && (detail.patient_id != null
        ? matches(detail)
        : (await this.getPatientHistory(expectedPatientId, config)).some(row =>
            String(row.medical_record_id) === String(recordId) && (row.patient_id == null || matches(row))));
      if (!owned) throw Object.assign(new Error("Hồ sơ không thuộc tài khoản của bạn."), { status: 403 });
    }

    const [summaryRes, answersRes, timelineRes, rxRes, labRes, templateRes] = await Promise.all([
      this.getSummary(recordId, { ...config, silent: true }).catch(() => null),
      this.getAnswers(recordId, { ...config, silent: true }),
      this.getHistoryTimeline(recordId, { ...config, silent: true }),
      this.getPrescriptionsByRecord(recordId, { ...config, silent: true }),
      this.getLabResultsByRecord(recordId, { ...config, silent: true }),
      detail?.template_id
        ? this.getTemplateDetail(detail.template_id, { ...config, silent: true }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const rawType = String(
      detail?.loai_benh_an || detail?.clinical_type || detail?.template_id || ""
    ).toUpperCase();
    const clinicalType =
      rawType.includes("MAN") || rawType.includes("CHRONIC")
        ? "chronic"
        : rawType.includes("TUY_CHINH") || rawType.includes("CUSTOM")
        ? "custom"
        : "acute";

    return {
      ...detail,
      record_code: `HS-${detail.medical_record_id}`,
      patient_name: summaryRes?.patient_name || detail.patient_name || "",
      clinical_type: clinicalType,
      diagnosis: detail.instructions || "",
      answers: answersRes,
      timeline: timelineRes?.timeline || [],
      sessions: timelineRes?.sessions || [],
      prescriptions: rxRes,
      lab_results: labRes,
      template: templateRes,
    };
  },
};

export default medicalRecordService;
