const jwt = require('jsonwebtoken');
const { sheetError } = require('../common/response');
const db = require('../config/db');
const prisma = require('../config/prisma');

/**
 * Middleware xác thực người dùng qua JWT & kiểm tra Token Blacklist trên Sub DB.
 * Mã lỗi chuẩn Tab 3 (Bảng mã gộp): 9998 (Token is invalid.), 1009 (Not access.)
 */
const authenticate = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return sheetError(res, 'Token is invalid. (Thiếu header Authorization)', 401, 9998);
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return sheetError(res, 'Token is invalid. (Sai định dạng Bearer <token>)', 401, 9998);
  }

  const token = parts[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'mayday_super_secret_jwt_key_2026');
    if (decoded?.token_type === 'refresh') {
      return sheetError(res, 'Token is invalid. (Không thể dùng refresh_token làm Access Token)', 401, 9998);
    }

    const blacklistKeys = decoded?.ma_tai_khoan
      ? [token, `RESET_ALL_${decoded.ma_tai_khoan}`]
      : [token];

    const sessionId =
      decoded?.sid !== undefined && decoded?.sid !== null && Number.isInteger(Number(decoded.sid)) && Number(decoded.sid) > 0
        ? Number(decoded.sid)
        : null;

    const [blacklistRows, accRes, sessionRes] = await Promise.all([
      prisma.tokenBlacklist
        .findMany({
          where: { token: { in: blacklistKeys } },
        })
        .catch((dbErr) => {
          if (process.env.NODE_ENV === 'development') {
            console.warn('[Token Blacklist Warning]', dbErr.message);
          }
          return [];
        }),
      db
        .query(
          `SELECT tk.ma_tai_khoan, tk.trang_thai_hoat_dong, tk.ten_dang_nhap, ng.so_dien_thoai
           FROM public.taikhoan tk
           LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
           WHERE tk.ma_tai_khoan = $1
           LIMIT 1`,
          [decoded.ma_tai_khoan]
        )
        .catch((accErr) => {
          if (process.env.NODE_ENV === 'development') {
            console.warn('[Auth Account Check Warning]', accErr.message);
          }
          return null;
        }),
      sessionId
        ? db
            .query('SELECT public.fn_phien_con_hieu_luc($1) AS valid', [sessionId])
            .catch((sessErr) => {
              if (process.env.NODE_ENV === 'development') {
                console.warn('[Auth Session Check Warning]', sessErr.message);
              }
              return null;
            })
        : Promise.resolve(null),
    ]);

    if (sessionId && sessionRes && sessionRes.rows[0] && sessionRes.rows[0].valid === false) {
      return sheetError(res, 'Token is invalid. (Phiên đăng nhập đã bị thu hồi hoặc hết hạn)', 401, 9998);
    }

    const exactBlacklisted = blacklistRows.find((r) => r.token === token);
    if (exactBlacklisted) {
      return sheetError(res, 'Token is invalid. (Token đã bị thu hồi)', 401, 9998);
    }

    if (decoded?.ma_tai_khoan) {
      const resetCutoff = blacklistRows.find((r) => r.token === `RESET_ALL_${decoded.ma_tai_khoan}`);
      if (resetCutoff) {
        const tokenIssuedMs = decoded.iat_ms !== undefined ? Number(decoded.iat_ms) : Number(decoded.iat || 0) * 1000;
        if (tokenIssuedMs < new Date(resetCutoff.thoiDiemHetHan).getTime()) {
          return sheetError(res, 'Token is invalid. (Phiên đã bị thu hồi sau khi đặt lại mật khẩu)', 401, 9998);
        }
      }
    }

    if (accRes) {
      const account = accRes.rows[0];
      if (!account) {
        return sheetError(res, 'Token is invalid. (Tài khoản không tồn tại)', 401, 9998);
      }
      if (!account.trang_thai_hoat_dong) {
        const phoneKey = account.so_dien_thoai || account.ten_dang_nhap;
        const softDeleted = phoneKey
          ? await prisma.testSubConnection.findFirst({
              where: { ghiChu: `SOFT_DELETED:${phoneKey}` },
            }).catch(() => null)
          : null;
        if (softDeleted) {
          return sheetError(res, 'Token is invalid. (Tài khoản đã bị xóa)', 401, 9998);
        }
        return sheetError(res, 'Tài khoản hiện đang bị vô hiệu hóa', 403, 1009);
      }
    }

    req.token = token;
    req.user = decoded;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return sheetError(res, 'Token is invalid. (Token đã hết hạn)', 401, 9998);
    }
    return sheetError(res, 'Token is invalid.', 401, 9998);
  }
};

/**
 * Middleware kiểm tra vai trò (RBAC). Trả mã gộp 1009 (Not access.) khi không đủ quyền.
 */
const authorize = (roles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return sheetError(res, 'Token is invalid.', 401, 9998);
    }

    if (roles.length > 0) {
      const userRole = (req.user.vai_tro || '').toLowerCase().trim();
      const allowedRoles = roles.map((r) => r.toLowerCase().trim());

      if (!allowedRoles.includes(userRole)) {
        return sheetError(
          res,
          `Not access. Yêu cầu vai trò: ${roles.join(', ')}`,
          403,
          1009
        );
      }
    }

    return next();
  };
};

module.exports = {
  authenticate,
  authorize,
};
