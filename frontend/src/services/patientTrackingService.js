import apiClient from "./apiClient.js";
import { extractArrayData } from "./apiHelpers.js";

export const patientTrackingService = {
  async submitRedFlagScreening(payload, config = {}) {
    const res = await apiClient.post("/red-flag-screening", payload, config);
    return res?.data || null;
  },

  async getUctSurveys(params = {}, config = {}) {
    const res = await apiClient.get("/clinical-surveys/uct", { params, ...config });
    return extractArrayData(res);
  },

  async submitUctSurvey(payload, config = {}) {
    const res = await apiClient.post("/clinical-surveys/uct", payload, config);
    return res?.data || null;
  },

  async getUas7Eligibility(config = {}) {
    const res = await apiClient.get("/uas7-scores/eligibility", config);
    return res?.data || { eligible: "false", reason: "unknown" };
  },

  async getUas7PatientScores(patientId, config = {}) {
    const res = await apiClient.get(`/uas7-scores/patient/${patientId}`, config);
    return extractArrayData(res);
  },

  async submitUas7Score(payload, config = {}) {
    const res = await apiClient.post("/uas7-scores", payload, config);
    return res?.data || null;
  },

  async getAasPatientScores(patientId, config = {}) {
    const res = await apiClient.get(`/aas-scores/patient/${patientId}`, config);
    return extractArrayData(res);
  },

  async submitAasScore(payload, config = {}) {
    const res = await apiClient.post("/aas-scores", payload, config);
    return res?.data || null;
  },

  async getMyLesionEpisodes(config = {}) {
    const res = await apiClient.get("/lesion-episodes/my", config);
    return extractArrayData(res);
  },

  async createLesionEpisode(payload, config = {}) {
    const res = await apiClient.post("/lesion-episodes", payload, config);
    return res?.data || null;
  },

  async getLesionLocationsByEpisode(episodeId, config = {}) {
    const res = await apiClient.get(`/lesion-locations/episode/${episodeId}`, config);
    return extractArrayData(res);
  },

  async createLesionLocation(payload, config = {}) {
    const res = await apiClient.post("/lesion-locations", payload, config);
    return res?.data || null;
  },

  async getLesionPhotos(params = {}, config = {}) {
    const res = await apiClient.get("/lesion-photos", { params, ...config });
    return extractArrayData(res);
  },

  async uploadImageAttachment(formData, config = {}) {
    const res = await apiClient.post("/image-attachments/upload", formData, config);
    return res?.data || null;
  },

  async createLesionPhoto(payload, config = {}) {
    const res = await apiClient.post("/lesion-photos", payload, config);
    return res?.data || null;
  },

  async runAiInference(photoId, config = {}) {
    const res = await apiClient.post("/ai/inference", { photo_id: Number(photoId) }, config);
    return res?.data || null;
  },
};

export default patientTrackingService;
