const db = require('../../config/db');
const prisma = require('../../config/prisma');
const { createAppError, isStaffRole, parsePositiveIntId } = require('../patient/patient.helpers');

const APP_CODE = process.env.APP_CODE || 'DRMAYDAY_WEB';
const ALLOWED_DEVICE_TYPES = new Set(['WEB', 'ANDROID', 'IOS', 'FLUTTER']);
const ALLOWED_PROVIDERS = new Set(['FCM', 'APNS', 'WEB_PUSH']);
const ALLOWED_NOTIF_TYPES = new Set([
  'SYSTEM', 'INFO', 'PRESCRIPTION', 'UAS7', 'AAS', 'UCT', 'LAB', 'FOLLOWUP',
  'ALERT', 'CRITICAL', 'BAO_DONG_DO', 'DOCTOR', 'LESION', 'TOPOLOGY', 'FORM', 'USER',
  'HE_THONG', 'NHAC_TAI_KHAM', 'NHAC_NHAT_KY', 'KET_QUA_CAN_LAM_SANG', 'DON_THUOC',
]);
const SUBTYPE_CATEGORIES = new Set(['FORM', 'USER', 'TOPOLOGY', 'LESION', 'ALERT']);

function _normalizeSubType(rawType) {
  const t = String(rawType || '').trim().toUpperCase();
  if (t === 'CRITICAL' || t === 'BAO_DONG_DO') return 'ALERT';
  if (SUBTYPE_CATEGORIES.has(t)) return t;
  return null;
}

function _mapNotifTypeToDb(rawType) {
  const t = String(rawType || 'HE_THONG').trim().toUpperCase();
  if (['HE_THONG', 'NHAC_TAI_KHAM', 'NHAC_NHAT_KY', 'KET_QUA_CAN_LAM_SANG', 'DON_THUOC'].includes(t)) {
    return t;
  }
  if (t === 'PRESCRIPTION') return 'DON_THUOC';
  if (t === 'UAS7' || t === 'AAS' || t === 'UCT') return 'NHAC_NHAT_KY';
  if (t === 'LAB') return 'KET_QUA_CAN_LAM_SANG';
  if (t === 'FOLLOWUP') return 'NHAC_TAI_KHAM';
  return 'HE_THONG';
}

function _mapPlatformToDb(deviceType) {
  const upper = String(deviceType || 'WEB').trim().toUpperCase();
  if (upper === 'ANDROID' || upper === 'IOS' || upper === 'WEB') return upper;
  return 'WEB';
}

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

function _formatNotification(row) {
  const payload = row.du_lieu && typeof row.du_lieu === 'object' ? row.du_lieu : null;
  const subType = payload?.sub_type ? _normalizeSubType(payload.sub_type) : null;
  return {
    id: String(row.ma_thong_bao),
    user_id: String(row.ma_tai_khoan),
    title: row.tieu_de,
    message: row.noi_dung,
    body: row.noi_dung,
    type: subType || row.ma_loai_thong_bao || 'HE_THONG',
    is_read: Boolean(row.thoi_diem_doc),
    read_at: row.thoi_diem_doc ? new Date(row.thoi_diem_doc).toISOString() : null,
    data: payload,
    created_at: row.thoi_diem_tao ? new Date(row.thoi_diem_tao).toISOString() : new Date().toISOString(),
  };
}

class NotificationsService {
  /**
   * token01: Đăng ký / cập nhật Device Push Token trên Main DB (14_12 fn_dang_ky_thiet_bi)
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

    const rawProvider = String(body.provider || body.nha_cung_cap || 'FCM').trim().toUpperCase();
    const provider = ALLOWED_PROVIDERS.has(rawProvider) ? rawProvider : 'FCM';
    const appCode =
      typeof body.app_code === 'string' && body.app_code.trim()
        ? body.app_code.trim().slice(0, 64)
        : APP_CODE;
    const nenTang = _mapPlatformToDb(deviceType);
    const maPhien = user?.sid ? Number(user.sid) : null;

    let maThietBi;
    try {
      const res = await db.query(
        'SELECT public.fn_dang_ky_thiet_bi($1, $2, $3, $4, $5, $6, $7::jsonb) AS ma_thiet_bi',
        [Number(user.ma_tai_khoan), appCode, provider, fcmToken, nenTang, maPhien, null]
      );
      maThietBi = Number(res.rows[0].ma_thiet_bi);
    } catch (err) {
      if (err.code === 'P0001') {
        throw createAppError(err.message, 1004, 400);
      }
      throw err;
    }

    return {
      id: String(maThietBi),
      user_id: String(user.ma_tai_khoan),
      fcm_token: fcmToken,
      device_type: deviceType,
      provider,
      app_code: appCode,
      updated_at: new Date().toISOString(),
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
    const rawProvider = String(body.provider || body.nha_cung_cap || 'FCM').trim().toUpperCase();
    const provider = ALLOWED_PROVIDERS.has(rawProvider) ? rawProvider : 'FCM';

    const existingRes = await db.query(
      `SELECT ma_thiet_bi, ma_tai_khoan
       FROM public.thietbinhanthongbao
       WHERE nha_cung_cap = $1 AND token = $2 AND thoi_diem_vo_hieu IS NULL
       LIMIT 1`,
      [provider, fcmToken]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw createAppError('Không tìm thấy device token', 9992, 404);
    }
    if (Number(existing.ma_tai_khoan) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền xóa device token của người dùng khác', 1009, 403);
    }

    const allowedReasons = new Set(['TOKEN_HET_HIEU_LUC', 'NGUOI_DUNG_TAT', 'DANG_XUAT']);
    const rawReason = String(body.reason || body.ly_do || 'NGUOI_DUNG_TAT').trim().toUpperCase();
    const lyDo = allowedReasons.has(rawReason) ? rawReason : 'NGUOI_DUNG_TAT';

    await db.query(
      'SELECT public.fn_go_thiet_bi($1, $2, $3, $4)',
      [provider, fcmToken, lyDo, Number(user.ma_tai_khoan)]
    );
    return {};
  }

  /**
   * notif01: Lấy danh sách thông báo từ Main DB (14_12 public.thongbao)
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

    const maTaiKhoan = Number(user.ma_tai_khoan);
    const appCode =
      typeof queryParams.app_code === 'string' && queryParams.app_code.trim()
        ? queryParams.app_code.trim()
        : APP_CODE;

    await this._syncUpcomingRevisitReminders(user).catch(() => {});
    await this._syncDailyUas7Reminder(user).catch(() => {});

    const conditions = [
      'ma_tai_khoan = $1',
      'thoi_diem_xoa IS NULL',
      '(ma_ung_dung IS NULL OR ma_ung_dung = $2)',
    ];
    const params = [maTaiKhoan, appCode];

    if (queryParams.unread_only === 'true' || queryParams.is_read === 'false') {
      conditions.push('thoi_diem_doc IS NULL');
    } else if (queryParams.is_read === 'true') {
      conditions.push('thoi_diem_doc IS NOT NULL');
    }

    if (queryParams.type !== undefined && queryParams.type !== '') {
      const cleanType = _assertSafeText(String(queryParams.type), 'type', { maxLen: 40 }).toUpperCase();
      const subType = _normalizeSubType(cleanType);
      if (subType) {
        params.push(subType);
        conditions.push(`COALESCE(du_lieu->>'sub_type', '') = $${params.length}`);
      } else if (cleanType === 'HE_THONG' || cleanType === 'SYSTEM') {
        conditions.push(`ma_loai_thong_bao = 'HE_THONG' AND COALESCE(du_lieu->>'sub_type', '') = ''`);
      } else {
        params.push(_mapNotifTypeToDb(cleanType));
        conditions.push(`ma_loai_thong_bao = $${params.length}`);
      }
    }

    const whereSql = conditions.join(' AND ');
    const offset = (page - 1) * limit;

    const [rowsRes, totalRes, unreadRes] = await Promise.all([
      db.query(
        `SELECT * FROM public.thongbao
         WHERE ${whereSql}
         ORDER BY thoi_diem_tao DESC, ma_thong_bao DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      db.query(`SELECT COUNT(*)::int AS total FROM public.thongbao WHERE ${whereSql}`, params),
      db.query(
        `SELECT COUNT(*)::int AS unread
         FROM public.thongbao
         WHERE ma_tai_khoan = $1
           AND thoi_diem_xoa IS NULL
           AND thoi_diem_doc IS NULL
           AND (ma_ung_dung IS NULL OR ma_ung_dung = $2)`,
        [maTaiKhoan, appCode]
      ),
    ]);

    return {
      items: rowsRes.rows.map(_formatNotification),
      total: Number(totalRes.rows[0]?.total || 0),
      unread_count: Number(unreadRes.rows[0]?.unread || 0),
      page,
      limit,
    };
  }

  /**
   * Tạo thông báo trên Main DB (14_12 public.thongbao)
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

    const accRes = await db.query(
      'SELECT ma_tai_khoan FROM public.taikhoan WHERE ma_tai_khoan = $1 LIMIT 1',
      [targetUid]
    );
    if (!accRes.rows[0]) {
      throw createAppError(`Không tìm thấy người dùng #${targetUid}`, 9992, 404);
    }

    const title = _assertSafeText(body.title, 'title', { required: true, maxLen: 200 });
    const rawMsg = body.message !== undefined ? body.message : body.body;
    const message = _assertSafeText(rawMsg, 'message', { required: true, maxLen: 1000 });

    let notifType = 'HE_THONG';
    let subType = null;
    if (body.type !== undefined && body.type !== null) {
      const t = _assertSafeText(body.type, 'type', { maxLen: 40 }).toUpperCase();
      if (!ALLOWED_NOTIF_TYPES.has(t)) {
        throw createAppError('type thông báo không hợp lệ', 1004, 400);
      }
      notifType = _mapNotifTypeToDb(t);
      subType = _normalizeSubType(t);
    }

    if (body.data !== undefined && body.data !== null && (typeof body.data !== 'object' || Array.isArray(body.data))) {
      throw createAppError('data phải là JSON object', 1003, 400);
    }

    const mergedData =
      subType || body.data
        ? { ...(body.data || {}), ...(subType ? { sub_type: subType } : {}) }
        : null;

    const appCode =
      typeof body.app_code === 'string' && body.app_code.trim() ? body.app_code.trim() : null;

    const insertRes = await db.query(
      `INSERT INTO public.thongbao (ma_tai_khoan, ma_loai_thong_bao, ma_ung_dung, tieu_de, noi_dung, du_lieu)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       RETURNING *`,
      [targetUid, notifType, appCode, title, message, mergedData ? JSON.stringify(mergedData) : null]
    );
    return _formatNotification(insertRes.rows[0]);
  }

  /**
   * notif02: Đánh dấu đã đọc 1 thông báo (14_12 fn_danh_dau_da_doc)
   */
  async markAsRead(user, notificationId) {
    const id = parsePositiveIntId(notificationId, 'notification_id');
    const existingRes = await db.query(
      'SELECT * FROM public.thongbao WHERE ma_thong_bao = $1 AND thoi_diem_xoa IS NULL LIMIT 1',
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw createAppError(`Không tìm thấy thông báo #${id}`, 9992, 404);
    }
    if (Number(existing.ma_tai_khoan) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền cập nhật thông báo của người dùng khác', 1009, 403);
    }

    await db.query('SELECT public.fn_danh_dau_da_doc($1, $2)', [id, Number(user.ma_tai_khoan)]);
    const refreshed = await db.query('SELECT * FROM public.thongbao WHERE ma_thong_bao = $1 LIMIT 1', [id]);
    return _formatNotification(refreshed.rows[0]);
  }

  /**
   * Đánh dấu tất cả thông báo của user hiện tại đã đọc (14_12 fn_danh_dau_doc_tat_ca)
   */
  async markAllAsRead(user) {
    const res = await db.query(
      'SELECT public.fn_danh_dau_doc_tat_ca($1, $2) AS updated_count',
      [Number(user.ma_tai_khoan), null]
    );
    return { updated_count: Number(res.rows[0]?.updated_count || 0) };
  }

  /**
   * notif04: Xóa mềm thông báo (14_12 fn_xoa_thong_bao)
   */
  async deleteNotification(user, notificationId) {
    const id = parsePositiveIntId(notificationId, 'notification_id');
    const existingRes = await db.query(
      'SELECT ma_thong_bao, ma_tai_khoan FROM public.thongbao WHERE ma_thong_bao = $1 AND thoi_diem_xoa IS NULL LIMIT 1',
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw createAppError(`Không tìm thấy thông báo #${id}`, 9992, 404);
    }
    if (Number(existing.ma_tai_khoan) !== Number(user.ma_tai_khoan)) {
      throw createAppError('Không có quyền xóa thông báo của người dùng khác', 1009, 403);
    }
    await db.query('SELECT public.fn_xoa_thong_bao($1, $2)', [id, Number(user.ma_tai_khoan)]);
    return {};
  }

  async _syncUpcomingRevisitReminders(user) {
    if (!user?.ma_tai_khoan || !user?.ma_nguoi) return;
    const uid = Number(user.ma_tai_khoan);
    const personId = Number(user.ma_nguoi);

    if (isStaffRole(user)) {
      const dueRes = await db.query(
        `SELECT pk.ma_phien_kham, pk.ma_ho_so, pk.ngay_hen_tai_kham, pk.dan_do,
                ng.ho_ten AS patient_name
         FROM public.phienkham pk
         JOIN public.hosobenhan hs ON pk.ma_ho_so = hs.ma_ho_so
         JOIN public.nguoi ng ON hs.ma_benh_nhan = ng.ma_nguoi
         WHERE hs.trang_thai IN ('pending', 'in_progress')
           AND pk.ma_bac_si = $1
           AND pk.ngay_hen_tai_kham IS NOT NULL
           AND pk.ngay_hen_tai_kham::date >= CURRENT_DATE
           AND pk.ngay_hen_tai_kham::date <= (CURRENT_DATE + INTERVAL '3 days')::date
           AND NOT EXISTS (
             SELECT 1 FROM public.thongbao tb
             WHERE tb.ma_tai_khoan = $2
               AND tb.ma_loai_thong_bao = 'NHAC_TAI_KHAM'
               AND tb.thoi_diem_xoa IS NULL
               AND tb.du_lieu->>'ma_phien_kham' = pk.ma_phien_kham::text
               AND tb.du_lieu->>'reminder_role' = 'doctor'
           )
         ORDER BY pk.ngay_hen_tai_kham ASC
         LIMIT 10`,
        [personId, uid]
      );

      for (const row of dueRes.rows || []) {
        const apptDate = new Date(row.ngay_hen_tai_kham);
        const dateStr = Number.isNaN(apptDate.getTime())
          ? String(row.ngay_hen_tai_kham)
          : apptDate.toLocaleDateString('vi-VN');
        const note = row.dan_do ? ` Ghi chú: ${String(row.dan_do).trim()}` : '';
        await this.sendSystemNotification(uid, {
          title: `Tới hẹn tái khám: ${row.patient_name || `HS-${row.ma_ho_so}`}`,
          message: `Bệnh nhân ${row.patient_name || ''} (HS-${row.ma_ho_so}) có lịch hẹn tái khám ngày ${dateStr}.${note}`,
          type: 'NHAC_TAI_KHAM',
          data: {
            medical_record_id: String(row.ma_ho_so),
            ma_ho_so: Number(row.ma_ho_so),
            ma_phien_kham: Number(row.ma_phien_kham),
            ngay_hen_tai_kham: row.ngay_hen_tai_kham,
            reminder_role: 'doctor',
          },
        });
      }
      return;
    }

    // Nhắc bệnh nhân khi sắp đến ngày hẹn tái khám (trong vòng 3 ngày tới)
    const ptDueRes = await db.query(
      `SELECT pk.ma_phien_kham, pk.ma_ho_so, pk.ngay_hen_tai_kham, pk.dan_do
       FROM public.phienkham pk
       JOIN public.hosobenhan hs ON pk.ma_ho_so = hs.ma_ho_so
       WHERE hs.trang_thai IN ('pending', 'in_progress')
         AND hs.ma_benh_nhan = $1
         AND pk.ngay_hen_tai_kham IS NOT NULL
         AND pk.ngay_hen_tai_kham::date >= CURRENT_DATE
         AND pk.ngay_hen_tai_kham::date <= (CURRENT_DATE + INTERVAL '3 days')::date
         AND NOT EXISTS (
           SELECT 1 FROM public.thongbao tb
           WHERE tb.ma_tai_khoan = $2
             AND tb.ma_loai_thong_bao = 'NHAC_TAI_KHAM'
             AND tb.thoi_diem_xoa IS NULL
             AND tb.du_lieu->>'ma_phien_kham' = pk.ma_phien_kham::text
             AND tb.du_lieu->>'reminder_role' = 'patient_due'
         )
       ORDER BY pk.ngay_hen_tai_kham ASC
       LIMIT 5`,
      [personId, uid]
    );

    for (const row of ptDueRes.rows || []) {
      const apptDate = new Date(row.ngay_hen_tai_kham);
      const dateStr = Number.isNaN(apptDate.getTime())
        ? String(row.ngay_hen_tai_kham)
        : apptDate.toLocaleDateString('vi-VN');
      const note = row.dan_do ? ` Dặn dò: ${String(row.dan_do).trim()}` : '';
      await this.sendSystemNotification(uid, {
        title: `Sắp tới lịch tái khám (HS-${row.ma_ho_so})`,
        message: `Bạn có lịch hẹn tái khám vào ngày ${dateStr} cho hồ sơ HS-${row.ma_ho_so}.${note}`,
        type: 'NHAC_TAI_KHAM',
        data: {
          medical_record_id: String(row.ma_ho_so),
          ma_ho_so: Number(row.ma_ho_so),
          ma_phien_kham: Number(row.ma_phien_kham),
          ngay_hen_tai_kham: row.ngay_hen_tai_kham,
          reminder_role: 'patient_due',
        },
      });
    }
  }

  async _syncDailyUas7Reminder(user) {
    if (!user?.ma_tai_khoan || !user?.ma_nguoi || isStaffRole(user)) return;
    const uid = Number(user.ma_tai_khoan);
    const personId = Number(user.ma_nguoi);

    const activeRes = await db.query(
      `SELECT hs.ma_ho_so
       FROM public.hosobenhan hs
       WHERE hs.ma_benh_nhan = $1
         AND hs.trang_thai = 'in_progress'
         AND hs.loai_benh_an = 'MAN'
         AND NOT EXISTS (
           SELECT 1 FROM public.nhatkyuashangngay nk
           WHERE nk.ma_benh_nhan = $1
             AND nk.ngay_cham_diem = CURRENT_DATE
         )
         AND NOT EXISTS (
           SELECT 1 FROM public.thongbao tb
           WHERE tb.ma_tai_khoan = $2
             AND tb.ma_loai_thong_bao = 'NHAC_NHAT_KY'
             AND tb.thoi_diem_xoa IS NULL
             AND tb.thoi_diem_tao::date = CURRENT_DATE
         )
       ORDER BY hs.ma_ho_so DESC
       LIMIT 1`,
      [personId, uid]
    );
    const row = activeRes.rows?.[0];
    if (!row) return;

    await this.sendSystemNotification(uid, {
      title: `Nhắc ghi nhật ký UAS7 hôm nay (HS-${row.ma_ho_so})`,
      message: 'Bạn chưa chấm điểm sẩn phù & mức độ ngứa hôm nay. Hãy cập nhật nhật ký UAS7 để bác sĩ theo dõi tiến triển điều trị.',
      type: 'NHAC_NHAT_KY',
      data: {
        medical_record_id: String(row.ma_ho_so),
        ma_ho_so: Number(row.ma_ho_so),
      },
    });
  }

  async sendSystemNotification(userId, { title, message, type = 'HE_THONG', data = null }) {
    if (!userId || !title || !message) return null;
    const dbType = _mapNotifTypeToDb(type);
    const subType = _normalizeSubType(type);
    const mergedData =
      subType || data
        ? { ...(data || {}), ...(subType ? { sub_type: subType } : {}) }
        : null;

    return db
      .query(
        `INSERT INTO public.thongbao (ma_tai_khoan, ma_loai_thong_bao, ma_ung_dung, tieu_de, noi_dung, du_lieu)
         VALUES ($1, $2, NULL, $3, $4, $5::jsonb)
         RETURNING *`,
        [
          Number(userId),
          dbType,
          String(title).slice(0, 200),
          String(message).slice(0, 1000),
          mergedData ? JSON.stringify(mergedData) : null,
        ]
      )
      .then((r) => (r.rows[0] ? _formatNotification(r.rows[0]) : null))
      .catch(() => null);
  }

  async notifyAdmins({ title, message, type = 'HE_THONG', data = null }) {
    try {
      const res = await db.query(
        `SELECT DISTINCT tk.ma_tai_khoan
         FROM public.taikhoan tk
         LEFT JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
         WHERE tk.trang_thai_hoat_dong = TRUE
           AND (tk.ma_vai_tro = 1 OR LOWER(COALESCE(vt.ten_vai_tro, '')) IN ('admin', 'quan_tri', 'quan_tri_vien'))
         LIMIT 30`
      );
      const ids = (res.rows || []).map((r) => Number(r.ma_tai_khoan)).filter((n) => n > 0);
      await Promise.all(ids.map((id) => this.sendSystemNotification(id, { title, message, type, data })));
    } catch {
      return null;
    }
  }

  async notifyAllDoctors({ title, message, type = 'HE_THONG', data = null }) {
    try {
      const res = await db.query(
        `SELECT DISTINCT tk.ma_tai_khoan
         FROM public.taikhoan tk
         LEFT JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
         WHERE tk.trang_thai_hoat_dong = TRUE
           AND (tk.ma_vai_tro = 2 OR LOWER(COALESCE(vt.ten_vai_tro, '')) IN ('bac_si', 'doctor'))
         LIMIT 50`
      );
      const ids = (res.rows || []).map((r) => Number(r.ma_tai_khoan)).filter((n) => n > 0);
      await Promise.all(ids.map((id) => this.sendSystemNotification(id, { title, message, type, data })));
    } catch {
      return null;
    }
  }

  async notifyRecordDoctor(maHoSo, { title, message, type = 'HE_THONG', data = null, fallbackAllDoctors = false }) {
    try {
      const rid = Number(maHoSo);
      if (!Number.isInteger(rid) || rid <= 0) {
        if (fallbackAllDoctors) {
          await this.notifyAllDoctors({ title, message, type, data });
        }
        return null;
      }

      let doctorUid = null;
      const meta = await prisma.medicalRecordMeta
        .findUnique({ where: { maHoSo: BigInt(rid) } })
        .catch(() => null);
      if (meta?.assignedDoctorId) {
        doctorUid = Number(meta.assignedDoctorId);
      }

      if (!doctorUid) {
        const pkRes = await db.query(
          `SELECT tk.ma_tai_khoan
           FROM public.phienkham pk
           JOIN public.taikhoan tk ON tk.ma_nguoi = pk.ma_bac_si
           WHERE pk.ma_ho_so = $1 AND tk.trang_thai_hoat_dong = TRUE
           ORDER BY pk.ma_phien_kham DESC
           LIMIT 1`,
          [rid]
        );
        if (pkRes.rows?.[0]?.ma_tai_khoan) {
          doctorUid = Number(pkRes.rows[0].ma_tai_khoan);
        }
      }

      const payloadData = {
        medical_record_id: String(rid),
        ma_ho_so: rid,
        ...(data || {}),
      };

      if (doctorUid) {
        return await this.sendSystemNotification(doctorUid, {
          title,
          message,
          type,
          data: payloadData,
        });
      }

      if (fallbackAllDoctors) {
        await this.notifyAllDoctors({ title, message, type, data: payloadData });
      }
      return null;
    } catch {
      return null;
    }
  }

  async notifyRecordPatient(maHoSo, { title, message, type = 'HE_THONG', data = null }) {
    try {
      const rid = Number(maHoSo);
      if (!Number.isInteger(rid) || rid <= 0) return null;
      const res = await db.query(
        `SELECT tk.ma_tai_khoan
         FROM public.hosobenhan hs
         JOIN public.taikhoan tk ON tk.ma_nguoi = hs.ma_benh_nhan
         WHERE hs.ma_ho_so = $1
         ORDER BY tk.ma_tai_khoan ASC
         LIMIT 1`,
        [rid]
      );
      const patientUid = res.rows?.[0]?.ma_tai_khoan ? Number(res.rows[0].ma_tai_khoan) : null;
      if (!patientUid) return null;
      return await this.sendSystemNotification(patientUid, {
        title,
        message,
        type,
        data: {
          medical_record_id: String(rid),
          ma_ho_so: rid,
          ...(data || {}),
        },
      });
    } catch {
      return null;
    }
  }
}

module.exports = new NotificationsService();

