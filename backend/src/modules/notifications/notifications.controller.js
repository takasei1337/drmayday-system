const notificationsService = require('./notifications.service');
const { sheetSuccess, handleControllerError } = require('../../common/response');

class NotificationsController {
  async registerDeviceToken(req, res, next) {
    try {
      const data = await notificationsService.registerDeviceToken(req.user, req.body, {
        strictLowercase: req.path === '/register_token',
      });
      return sheetSuccess(res, data, 'Đăng ký device token thành công', 201);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async removeDeviceToken(req, res, next) {
    try {
      const data = await notificationsService.removeDeviceToken(req.user, req.body);
      return sheetSuccess(res, data, 'Hủy đăng ký device token thành công');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async listNotifications(req, res, next) {
    try {
      const data = await notificationsService.listNotifications(req.user, req.query);
      return sheetSuccess(res, data, 'Lấy danh sách thông báo thành công');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async createNotification(req, res, next) {
    try {
      const data = await notificationsService.createNotification(req.user, req.body);
      return sheetSuccess(res, data, 'Tạo thông báo thành công', 201);
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async markAsRead(req, res, next) {
    try {
      const data = await notificationsService.markAsRead(req.user, req.params.id);
      return sheetSuccess(res, data, 'Đã đánh dấu thông báo đã đọc');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async markAllAsRead(req, res, next) {
    try {
      const data = await notificationsService.markAllAsRead(req.user);
      return sheetSuccess(res, data, 'Đã đánh dấu đọc tất cả thông báo');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }

  async deleteNotification(req, res, next) {
    try {
      const data = await notificationsService.deleteNotification(req.user, req.params.id);
      return sheetSuccess(res, data, 'Xóa thông báo thành công');
    } catch (err) {
      return handleControllerError(res, next, err);
    }
  }
}

module.exports = new NotificationsController();
