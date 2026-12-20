const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../../middlewares/auth.middleware');

// Import controllers từ từng folder chức năng riêng biệt
const docpat01Controller = require('./docpat01.controller');
const docpat02Controller = require('./docpat02.controller');
const doctorFlowController = require('./doctorFlow.controller');
const flowController = require('../patient/patientFlow.controller');
const lesionController = require('../lesion/lesion.controller');

/**
 * Tuyến đường API chuyên biệt dành cho Bác sĩ (Doctor Module)
 * Phân quyền bắt buộc: BAC_SI hoặc ADMIN
 */
router.use(authenticate);
router.use(authorize(['bac_si', 'admin']));

/**
 * ========================================================
 * 1. FOLDER docpat01: Bác sĩ tìm kiếm hồ sơ bệnh nhân
 * Căn cứ: Slide 5 (trang 6 & 7) & Sheet GET apidoctorpatientssearch
 * ========================================================
 */
router.get('/patients/search', docpat01Controller.searchPatients);
router.get('/patients', docpat01Controller.searchPatients); // alias linh hoạt

/**
 * ========================================================
 * 2. FOLDER docpat02: Chỉ quản trị viên tạo tài khoản bệnh nhân tại viện
 * Căn cứ: Slide 5 (trang 10 & 11) & Sheet POST apidoctorpatientscreate
 * ========================================================
 */
router.post('/patients/create', authorize(['admin']), docpat02Controller.createPatient);
router.post('/patients', authorize(['admin']), docpat02Controller.createPatient); // alias linh hoạt

/**
 * 3. Bác sĩ xử lý hàng đợi, hồ sơ, cận lâm sàng, đơn thuốc & ảnh tổn thương
 */
router.get('/queue', doctorFlowController.getQueue);
router.get('/patients/:patientId/history', flowController.getPatientRecordHistory);
router.post('/medical-records/:id/accept', flowController.acceptRecord);
router.post('/medical-records/:id/complete', flowController.completeRecord);
router.get('/medical-records/:recId/lab-results', doctorFlowController.getLabResults);
router.post('/medical-records/:recId/lab-results', doctorFlowController.createLabOrder);
router.patch('/lab-results/:labId', doctorFlowController.updateLabResult);
router.post('/medical-records/:id/prescriptions', doctorFlowController.createPrescription);
router.get('/medical-records/:recId/lesion-images', lesionController.getDoctorRecordLesionImages);
router.post('/lesion-photos/:photoId/analyze-ai', lesionController.analyzeLesionPhotoAi);

module.exports = router;
