const express = require('express');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
require('./config/env');

const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware');

// Import routes theo từng domain nghiệp vụ
const authRoutes = require('./modules/auth/auth.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const adminRbacRoutes = require('./modules/admin/adminRbac.routes');
const topologyRoutes = require('./modules/admin/topology.routes');
const templatesRoutes = require('./modules/templates/templates.routes');
const doctorRoutes = require('./modules/doctor/doctor.routes');
const medicalRecordsRoutes = require('./modules/medical_records/medical_records.routes');
const patientRoutes = require('./modules/patient/patient.routes');
const { mountPatientFlowRoutes } = require('./modules/patient/patientFlow.routes');
const clinicalRoutes = require('./modules/clinical/clinical.routes');
const { authenticate } = require('./middlewares/auth.middleware');
const lesionController = require('./modules/lesion/lesion.controller');
const lesionRoutes = require('./modules/lesion/lesion.routes');
const uas7ScoresRoutes = require('./modules/clinical/uas7.routes');
const notificationsRoutes = require('./modules/notifications/notifications.routes');

const app = express();

// Middlewares toàn cục
app.use(compression());
app.use(cors());
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentLength = Number(req.headers['content-length'] || 0);
    const hasChunkedBody = Boolean(req.headers['transfer-encoding']);
    const hasBody = contentLength > 0 || hasChunkedBody;
    const contentType = String(req.headers['content-type'] || '').trim().toLowerCase();
    if (
      hasBody &&
      contentType &&
      !contentType.includes('application/json') &&
      !contentType.includes('multipart/form-data')
    ) {
      return res.status(400).json({
        code: '1003',
        message: 'Parameter type is invalid. (Content-Type must be application/json)',
        data: null,
      });
    }
  }
  return next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Gắn các tuyến đường API (hỗ trợ cả /api và /api/v1 theo chuẩn GoogleSheets_APIs.xlsx)
app.use('/api/auth', authRoutes);                  // Chuẩn theo Google Sheets & đề bài
app.use('/api/v1/auth', authRoutes);               // Tương thích ngược phiên bản v1
app.use('/api', adminRbacRoutes);
app.use('/api/v1', adminRbacRoutes);

app.use('/api', topologyRoutes);
app.use('/api/v1', topologyRoutes);

app.use('/api/templates', templatesRoutes);
app.use('/api/v1/templates', templatesRoutes);

app.use('/api/v1/admin', adminRoutes);                      // Slide 3 & 4 (Admin, Topology, Phòng khám)
app.use('/api/v1/patients', patientRoutes);                 // Slide 5 (Bệnh nhân & Hồ sơ bệnh án)
app.use('/api/v1/patient-mgmt', patientRoutes);             // Alias tương thích Bruno của drmayday-system
mountPatientFlowRoutes(app);                                // Toàn bộ quy trình Backend Bệnh nhân (Slides 1,2,5,6,7,8,9,11)
app.use('/api/v1/doctor', doctorRoutes);                    // Slide 5 (docpat01, docpat02: Bác sĩ tìm kiếm, quản trị viên tạo bệnh nhân)
app.use('/api/doctor', doctorRoutes);                       // Tương thích đường dẫn /api/doctor
app.use('/api/v1/medical_records', medicalRecordsRoutes);   // Slide 5 (fallback routes của backendbacsi)
app.use('/api/medical_records', medicalRecordsRoutes);      // Tương thích đường dẫn /api/medical_records
app.use('/api/v1/clinical', clinicalRoutes);                // Slide 6 & 7 (Lâm sàng, Đơn thuốc, UAS7)
app.use('/api/v1/lesions', lesionRoutes);                   // Slide 8, 9, 10, 11 (Tổn thương da, Ảnh, Supabase)
app.post('/api/ai/inference', authenticate, lesionController.inferAi);
app.post('/api/v1/ai/inference', authenticate, lesionController.inferAi);
app.use('/api/notifications', notificationsRoutes);         // Slide 10 (Thông báo đẩy & FCM Device Tokens)
app.use('/api/v1/notifications', notificationsRoutes);      // Tương thích đường dẫn /api/v1/notifications
app.use('/api/v1/uas7-scores', uas7ScoresRoutes);           // Slide 7 (UAS7 fallback)
app.use('/api/uas7-scores', uas7ScoresRoutes);              // Tương thích đường dẫn /api/uas7-scores

// Xử lý lỗi tập trung
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
