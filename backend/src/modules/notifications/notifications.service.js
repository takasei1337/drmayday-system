const db = require('../../config/db');
const prisma = require('../../config/prisma');
const { createAppError, isStaffRole, parsePositiveIntId } = require('../patient/patient.helpers');

const ALLOWED_DEVICE_TYPES = new Set(['WEB', 'ANDROID', 'IOS', 'FLUTTER']);
const ALLOWED_NOTIF_TYPES = new Set(['SYSTEM', 'INFO', 'PRESCRIPTION', 'UAS7', 'ALERT', 'DOCTOR', 'LESION', 'TOPOLOGY', 'FORM', 'USER']);

function _assertSafeText(raw, label, { required = false, maxLen = 500 } = {}) {
  if (raw === undefined || raw === null) {
    if (required) throw createAppError(`Thiếu ${label}`, 1002, 400);
    return null;
  }
  if (typeof raw !== 'string') {
    throw createAppError(`${label} phải là chuỗi ký tự`, 1003, 400);
  }
  const trimmed = raw.trim();
  if (required && !trimmed) {
    throw createAppError(`Thiếu ${label}`, 1002, 400);
  }
  if (trimmed.length > maxLen || /<[^>]*>/.test(trimmed)) {
    throw createAppError(`${label} không hợp lệ (tối đa ${maxLen} ký tự, không chứa HTML)`, 1004, 400);
  }
  return trimmed;
}

function _formatNotification(n) {
  return {
    id: String(n.id),
    user_id: String(n.userId),
    title: n.title,
    message: n.body,
    body: n.body,
    type: n.type || 'SYSTEM',
    is_read: Boolean(n.isRead),
    data: n.data ?? null,
    created_at: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
  };
}

class NotificationsService {
  /**
   * token01: Đăng ký / cập nhật FCM Device Token cho thiết bị của người dùng
   */
  async registerDeviceToken(user, body = {}, { strictLowercase = false } = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }

    const rawToken =
      body.fcm_token !== undefined
        ? body.fcm_token
        : body.device_token !== undefined
        ? body.device_token
        : body.token;
    const fcmToken = _assertSafeText(rawToken, 'fcm_token', { required: true, maxLen: 512 });

    const rawType = body.device_type !== undefined ? body.device_type : body.platform;
    let deviceType = 'WEB';
    if (strictLowercase) {
      if (rawType === undefined || rawType === null) {
        throw createAppError('Thiếu device_type', 1002, 400);
      }
      if (typeof rawType !== 'string') {
        throw createAppError('device_type phải là chuỗi ký tự', 1003, 400);
      }
      if (!['android', 'ios', 'web'].includes(rawType)) {
        throw createAppError('device_type phải là android, ios hoặc web', 1004, 400);
      }
      deviceType = rawType;
    } else if (rawType !== undefined && rawType !== null) {
      const checked = _assertSafeText(rawType, 'device_type', { required: false, maxLen: 30 });
      const upper = (checked || 'WEB').toUpperCase();
      if (!ALLOWED_DEVICE_TYPES.has(upper)) {
        throw createAppError('device_type phải là WEB, ANDROID, IOS hoặc FLUTTER', 1004, 400);
      }
      deviceType = upper;
    }

    const saved = await prisma.deviceToken.upsert({
      where: { fcmToken },
      create: {
        userId: BigInt(user.ma_tai_khoan),
        fcmToken,
        deviceType,
      },
      update: {
        userId: BigInt(user.ma_tai_khoan),
        deviceType,
      },
    });

    return {
      id: String(saved.id),
      user_id: String(saved.userId),
      fcm_token: saved.fcmToken,
      device_type: saved.deviceType,
      updated_at: saved.updatedAt ? saved.updatedAt.toISOString() : new Date().toISOString(),
    };
  }

  async removeDeviceToken(user, body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    const rawToken =
      body.fcm_token !== undefined
        ? body.fcm_token
        : body.device_token !== undefined
        ? body.device_token
        : body.token;
    const fcmToken = _assertSafeText(rawToken, 'fcm_token', { required: true, maxLen: 1000 });

    const existing = await prisma.deviceToken.findUnique({ where: { fcmToken } });
    if (!existing) {
      throw createAppError('Không tìm thấy device token', 9992, 404);
    }
    if (Number(existing.userId) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền xóa device token của người dùng khác', 1009, 403);
    }
    await prisma.deviceToken.delete({ where: { fcmToken } });
    return {};
  }

  /**
   * notif01: Lấy danh sách thông báo của người dùng hiện tại
   */
  async listNotifications(user, queryParams = {}) {
    let page = 1;
    let limit = 20;
    if (queryParams.page !== undefined && queryParams.page !== '') {
      page = parsePositiveIntId(queryParams.page, 'page');
    }
    if (queryParams.limit !== undefined && queryParams.limit !== '') {
      limit = parsePositiveIntId(queryParams.limit, 'limit');
      if (limit > 100) {
        throw createAppError('limit không được vượt quá 100', 1004, 400);
      }
    }

    const where = { userId: BigInt(user.ma_tai_khoan) };
    if (queryParams.unread_only === 'true' || queryParams.is_read === 'false') {
      where.isRead = false;
    } else if (queryParams.is_read === 'true') {
      where.isRead = true;
    }

    if (queryParams.type !== undefined && queryParams.type !== '') {
      const cleanType = _assertSafeText(String(queryParams.type), 'type', { maxLen: 30 }).toUpperCase();
      where.type = cleanType;
    }

    const skip = (page - 1) * limit;
    const [rows, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId: BigInt(user.ma_tai_khoan), isRead: false } }),
    ]);

    return {
      items: rows.map(_formatNotification),
      total,
      unread_count: unreadCount,
      page,
      limit,
    };
  }

  /**
   * Tạo thông báo (dành cho Admin/Staff hoặc nội bộ)
   */
  async createNotification(actor, body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createAppError('Payload không hợp lệ', 1003, 400);
    }
    const rawTargetUid = body.user_id !== undefined ? body.user_id : actor.ma_tai_khoan;
    const targetUid = parsePositiveIntId(rawTargetUid, 'user_id');

    if (!isStaffRole(actor) && targetUid !== Number(actor.ma_tai_khoan)) {
      throw createAppError('Không có quyền gửi thông báo cho người dùng khác', 1009, 403);
    }

    const accRes = await db.query('SELECT ma_tai_khoan FROM public.taikhoan WHERE ma_tai_khoan = $1 LIMIT 1', [targetUid]);
    if (!accRes.rows[0]) {
      throw createAppError(`Không tìm thấy người dùng #${targetUid}`, 9992, 404);
    }

    const title = _assertSafeText(body.title, 'title', { required: true, maxLen: 200 });
    const rawMsg = body.message !== undefined ? body.message : body.body;
    const message = _assertSafeText(rawMsg, 'message', { required: true, maxLen: 1000 });

    let notifType = 'SYSTEM';
    if (body.type !== undefined && body.type !== null) {
      const t = _assertSafeText(body.type, 'type', { maxLen: 30 }).toUpperCase();
      if (!ALLOWED_NOTIF_TYPES.has(t)) {
        throw createAppError('type thông báo không hợp lệ', 1004, 400);
      }
      notifType = t;
    }

    if (body.data !== undefined && body.data !== null && (typeof body.data !== 'object' || Array.isArray(body.data))) {
      throw createAppError('data phải là JSON object', 1003, 400);
    }

    const created = await prisma.notification.create({
      data: {
        userId: BigInt(targetUid),
        title,
        body: message,
        type: notifType,
        data: body.data || undefined,
      },
    });
    return _formatNotification(created);
  }

  /**
   * notif02: Đánh dấu đã đọc 1 thông báo
   */
  async markAsRead(user, notificationId) {
    const id = parsePositiveIntId(notificationId, 'notification_id');
    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      throw createAppError(`Không tìm thấy thông báo #${id}`, 9992, 404);
    }
    if (Number(existing.userId) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền cập nhật thông báo của người dùng khác', 1009, 403);
    }
    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
    return _formatNotification(updated);
  }

  /**
   * Đánh dấu tất cả thông báo của user hiện tại đã đọc
   */
  async markAllAsRead(user) {
    const result = await prisma.notification.updateMany({
      where: { userId: BigInt(user.ma_tai_khoan), isRead: false },
      data: { isRead: true },
    });
    return { updated_count: result.count };
  }

  /**
   * notif03: Xóa thông báo
   */
  async deleteNotification(user, notificationId) {
    const id = parsePositiveIntId(notificationId, 'notification_id');
    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      throw createAppError(`Không tìm thấy thông báo #${id}`, 9992, 404);
    }
    if (Number(existing.userId) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền xóa thông báo của người dùng khác', 1009, 403);
    }
    await prisma.notification.delete({ where: { id } });
    return {};
  }

  async sendSystemNotification(userId, { title, message, type = 'SYSTEM', data = null, preserveCase = false }) {
    if (!userId || !title || !message) return null;
    const formattedType = preserveCase
      ? String(type || 'SYSTEM').slice(0, 30)
      : String(type || 'SYSTEM').toUpperCase().slice(0, 30);
    return prisma.notification
      .create({
        data: {
          userId: BigInt(userId),
          title: String(title).slice(0, 200),
          body: String(message).slice(0, 1000),
          type: formattedType,
          data: data || undefined,
        },
      })
      .catch(() => null);
  }
}

module.exports = new NotificationsService();
