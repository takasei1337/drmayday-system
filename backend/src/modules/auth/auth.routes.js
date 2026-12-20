const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');

// 1.1 Đăng ký tài khoản (Sheet 1.1 signup)
router.post('/signup', authController.signup);
router.post('/register', authController.signup);
router.post('/register-patient', authController.signup);

// 1.2 Đăng nhập (Sheet 1.2 login)
router.post('/login', authController.login);

// 1.2b Làm mới Access Token (Sheet POST /api/auth/refresh-token)
router.post('/refresh-token', authController.refreshToken);
router.post('/refresh_token', authController.refreshToken);

// 1.3 Đăng xuất & Quản lý phiên thiết bị (Sheet 1.3 + 30_11_ver2)
router.post('/logout', authenticate, authController.logout);
router.post('/logout-all', authenticate, authController.logoutAllOtherSessions);
router.post('/logout_all', authenticate, authController.logoutAllOtherSessions);
router.get('/sessions', authenticate, authController.listSessions);
router.delete('/sessions/:id', authenticate, authController.revokeSession);

router.get('/his-lookup', authController.hisLookup);
router.get('/his_lookup', authController.hisLookup);

// 1.4 Quên mật khẩu, Xác minh OTP & Đặt lại mật khẩu (14_12 makhoiphuc)
router.post('/forgot_password', authController.forgotPassword);
router.post('/forgot-password', authController.forgotPassword);
router.post('/verify_otp', authController.verifyResetOtp);
router.post('/verify-otp', authController.verifyResetOtp);
router.post('/reset_password', authController.resetPassword);
router.post('/reset-password', authController.resetPassword);

// 1.5 Đổi mật khẩu (Sheet 1.5 change_password)
router.post('/change_password', authenticate, authController.changePassword);
router.post('/change-password', authenticate, authController.changePassword);
router.put('/change_password', authenticate, authController.changePassword);
router.put('/change-password', authenticate, authController.changePassword);

// 1.6 Admin tạo nhân viên y tế (Sheet 1.6 create_staff)
router.post('/create_staff', authenticate, authorize(['ADMIN']), authController.createStaff);
router.post('/create-staff', authenticate, authorize(['ADMIN']), authController.createStaff);

// Lấy & cập nhật thông tin tài khoản hiện tại (Authenticated Profile)
router.get('/me', authenticate, authController.getMe);
router.get('/profile', authenticate, authController.getMe);
router.put('/profile', authenticate, authController.updateMe);
router.patch('/profile', authenticate, authController.updateMe);

module.exports = router;
