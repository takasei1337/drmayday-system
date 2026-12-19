const authService = require('./auth.service');
const { sheetSuccess, handleControllerError } = require('../../common/response');

function extractClientMeta(req, body = {}) {
  return {
    platform: body.platform || body.nen_tang || req.headers['x-platform'] || 'WEB',
    deviceName: body.device_name || body.ten_thiet_bi || req.headers['x-device-name'] || null,
    userAgent: req.headers['user-agent'] || null,
    ip: req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || null,
  };
}

class AuthController {
  /**
   * 1.1 Đăng ký tài khoản (Sheet 1.1 signup)
   */
  async signup(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const data = await authService.signup(body);
      return sheetSuccess(res, data, 'Created successfully', 201, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.2 Đăng nhập (Sheet 1.2 login)
   */
  async login(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const usernameOrPhone =
        body.phone !== undefined
          ? body.phone
          : body.ten_dang_nhap !== undefined
          ? body.ten_dang_nhap
          : body.so_dien_thoai;
      const pass = body.password !== undefined ? body.password : body.mat_khau;

      const data = await authService.login(usernameOrPhone, pass, extractClientMeta(req, body));
      return sheetSuccess(res, data, 'Đăng nhập thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.2b Cấp lại Access Token (POST /api/auth/refresh-token)
   */
  async refreshToken(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const authHeader = req.headers['authorization'] || '';
      const currentAccessToken =
        typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : null;
      const data = await authService.refreshToken(
        body.refresh_token,
        currentAccessToken,
        extractClientMeta(req, body)
      );
      return sheetSuccess(res, data, 'Làm mới token thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.3 Đăng xuất (Sheet 1.3 logout)
   */
  async logout(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      await authService.logout(req.token, req.user, body.refresh_token);
      return sheetSuccess(res, {}, 'Đăng xuất thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.3b Danh sách thiết bị/phiên đang hoạt động (30_11_ver2)
   */
  async listSessions(req, res, next) {
    try {
      const data = await authService.listActiveSessions(req.user);
      return sheetSuccess(res, data, 'Lấy danh sách phiên đăng nhập thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.3c Thu hồi một phiên đăng nhập theo ID thiết bị
   */
  async revokeSession(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const data = await authService.revokeSession(req.user, req.params.id, body);
      return sheetSuccess(res, data, 'Thu hồi phiên đăng nhập thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.3d Đăng xuất mọi thiết bị khác
   */
  async logoutAllOtherSessions(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const data = await authService.logoutAllOtherSessions(req.user, body);
      return sheetSuccess(res, data, 'Đăng xuất các thiết bị khác thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.4 Quên mật khẩu (Sheet 1.4 forgot_password)
   */
  async forgotPassword(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const targetPhone =
        body.phone !== undefined
          ? body.phone
          : body.ten_dang_nhap !== undefined
          ? body.ten_dang_nhap
          : body.so_dien_thoai;
      const data = await authService.forgotPassword(targetPhone, extractClientMeta(req, body));
      return sheetSuccess(res, data, 'Đã gửi hướng dẫn khôi phục', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async verifyResetOtp(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const targetPhone =
        body.phone !== undefined
          ? body.phone
          : body.ten_dang_nhap !== undefined
          ? body.ten_dang_nhap
          : body.so_dien_thoai;
      const rawOtp = body.otp !== undefined ? body.otp : (body.reset_token !== undefined ? body.reset_token : body.code);
      const data = await authService.verifyResetOtp(targetPhone, rawOtp);
      return sheetSuccess(res, data, 'Mã OTP hợp lệ', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async resetPassword(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const targetPhone =
        body.phone !== undefined
          ? body.phone
          : body.ten_dang_nhap !== undefined
          ? body.ten_dang_nhap
          : body.so_dien_thoai;
      const rawOtp = body.otp !== undefined ? body.otp : (body.reset_token !== undefined ? body.reset_token : body.code);
      const newPassword = body.new_password !== undefined ? body.new_password : body.mat_khau_moi;
      const data = await authService.resetPassword(targetPhone, rawOtp, newPassword);
      return sheetSuccess(res, data, 'Đặt lại mật khẩu thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async hisLookup(req, res, next) {
    try {
      const code = req.query.code !== undefined ? req.query.code : (req.query.ma_his !== undefined ? req.query.ma_his : req.query.phone);
      const data = await authService.hisLookup(code);
      return sheetSuccess(res, data, 'Tra cứu thông tin HIS thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.5 Đổi mật khẩu (Sheet 1.5 change_password)
   */
  async changePassword(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const oldPass = body.old_password !== undefined ? body.old_password : body.mat_khau_cu;
      const newPass = body.new_password !== undefined ? body.new_password : body.mat_khau_moi;
      const confirmPass = body.confirm_password !== undefined ? body.confirm_password : body.xac_nhan_mat_khau;

      const data = await authService.changePassword(
        req.user.ma_tai_khoan,
        oldPass,
        newPass,
        confirmPass,
        req.token,
        extractClientMeta(req, body)
      );
      return sheetSuccess(res, data, 'Đổi mật khẩu thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * 1.6 Admin tạo nhân viên y tế (Sheet 1.6 create_staff)
   */
  async createStaff(req, res, next) {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const data = await authService.createStaff(body);
      return sheetSuccess(res, data, 'Tạo tài khoản nhân viên y tế thành công', 201, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * Lấy thông tin cá nhân hiện tại (Sheet GET apiprofile)
   */
  async getMe(req, res, next) {
    try {
      const data = await authService.getProfile(req.user.ma_tai_khoan);
      return sheetSuccess(res, data, 'Lấy thông tin tài khoản thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  /**
   * Cập nhật thông tin hồ sơ cá nhân (Sheet PUT apiprofile)
   */
  async updateMe(req, res, next) {
    try {
      const data = await authService.updateProfile(req.user.ma_tai_khoan, req.body);
      return sheetSuccess(res, data, 'Cập nhật hồ sơ thành công', 200, 1000);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }
}

module.exports = new AuthController();
