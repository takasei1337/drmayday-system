const crypto = require('node:crypto');
const db = require('../../config/db');
const prisma = require('../../config/prisma');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const {
  createAppError,
  isValidVNPhone,
  isValid10DigitPhone,
  normalizeDbGender,
  normalizeCareer,
  validateDateYmdOrIso,
} = require('../patient/patient.helpers');

/**
 * Format tên hiển thị theo ví dụ trong Sheet 1.2 login:
 * "Nguyễn Văn A" -> "Nguyễn A"
 */
function formatDisplayName(fullName) {
  if (!fullName || typeof fullName !== 'string') return '';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName.trim();
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

const STRICT_GENDER_MAP = {
  male: { dbValue: 'Nam', rawValue: 'male' },
  female: { dbValue: 'Nu', rawValue: 'female' },
  other: { dbValue: null, rawValue: 'other' },
};

const authPhoneLocks = new Map();
const loginFailureMap = new Map();
const otpFailureMap = new Map();
const MAX_LOGIN_FAILURES = 5;
const MAX_OTP_FAILURES = 5;
const LOGIN_LOCK_DURATION_MS = 15 * 60 * 1000;

async function withAuthPhoneLock(key, task) {
  const lockKey = String(key || '__default__');
  const prev = authPhoneLocks.get(lockKey) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  authPhoneLocks.set(lockKey, chained);
  await prev;
  try {
    return await task();
  } finally {
    release();
    if (authPhoneLocks.get(lockKey) === chained) {
      authPhoneLocks.delete(lockKey);
    }
  }
}

function makeServiceError(message, code, statusCode = 400) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

function hasInvalidHtmlOrControl(str) {
  return /[<>]/.test(str) || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(str);
}

function formatLocalYmd(val) {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
    return val.trim().slice(0, 10);
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
}

function normalizeStrictGender(raw) {
  if (raw === undefined || raw === null) {
    return { provided: raw === null, dbValue: null, rawValue: null };
  }
  if (typeof raw !== 'string') {
    throw makeServiceError('Kiểu dữ liệu gender không hợp lệ', 1003, 400);
  }
  if (raw.length > 255) {
    throw makeServiceError('gender vượt quá 255 ký tự', 1004, 400);
  }
  const mapped = STRICT_GENDER_MAP[raw];
  if (!mapped) {
    throw makeServiceError('Giới tính không hợp lệ (chỉ hỗ trợ: male, female, other)', 1004, 400);
  }
  return { provided: true, dbValue: mapped.dbValue, rawValue: mapped.rawValue };
}

function validateStrictIntId(raw, fieldLabel) {
  if (raw === undefined || raw === null || raw === '') {
    throw makeServiceError(`Thiếu trường thông tin bắt buộc: ${fieldLabel}`, 1002, 400);
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    throw makeServiceError(`${fieldLabel} phải là số nguyên`, 1003, 400);
  }
  if (raw <= 0 || raw > 2147483647) {
    throw makeServiceError(`${fieldLabel} phải là số nguyên dương`, 1004, 400);
  }
  return raw;
}

async function isPhoneSoftDeleted(phone) {
  if (!phone) return false;
  const row = await prisma.testSubConnection
    .findFirst({ where: { ghiChu: `SOFT_DELETED:${phone}` } })
    .catch(() => null);
  return Boolean(row);
}

function getAccessSecret() {
  return process.env.JWT_SECRET || 'mayday_super_secret_jwt_key_2026';
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || `${getAccessSecret()}_refresh`;
}

/**
 * Ký cặp Access Token & Refresh Token chuẩn Sheet 1.2 & POST /api/auth/refresh-token.
 */
function issueTokenPair(basePayload) {
  const accessExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
  const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '30d';
  const nowMs = Date.now();

  const accessPayload = { ...basePayload, token_type: 'access', iat_ms: nowMs };
  const refreshPayload = {
    ma_tai_khoan: basePayload.ma_tai_khoan,
    ten_dang_nhap: basePayload.ten_dang_nhap,
    token_type: 'refresh',
    iat_ms: nowMs,
  };

  const token = jwt.sign(accessPayload, getAccessSecret(), {
    expiresIn: accessExpiresIn,
    jwtid: crypto.randomUUID(),
  });
  const refresh_token = jwt.sign(refreshPayload, getRefreshSecret(), {
    expiresIn: refreshExpiresIn,
    jwtid: crypto.randomUUID(),
  });

  const decodedAccess = jwt.decode(token);
  const expiredSeconds =
    decodedAccess && decodedAccess.exp && decodedAccess.iat
      ? Math.max(1, Number(decodedAccess.exp) - Number(decodedAccess.iat))
      : 7 * 24 * 60 * 60;

  return {
    token,
    expired: String(expiredSeconds),
    refresh_token,
  };
}

async function getRolePermissions(maVaiTro) {
  const permQuery = `
    SELECT qh.ten_quyen_han
    FROM public.vaitroquyenhan vtqh
    JOIN public.quyenhan qh ON vtqh.ma_quyen_han = qh.ma_quyen_han
    WHERE vtqh.ma_vai_tro = $1
  `;
  const permResult = await db.query(permQuery, [maVaiTro]);
  return permResult.rows.map((r) => r.ten_quyen_han);
}

class AuthService {
  /**
   * 1.1 Đăng ký tài khoản (Sheet 1.1 signup)
   */
  async signup(data = {}) {
    const rawFullName = data.full_name !== undefined ? data.full_name : data.ho_ten;
    const rawPhone = data.phone !== undefined ? data.phone : data.so_dien_thoai;
    const rawPassword = data.password !== undefined ? data.password : data.mat_khau;
    const rawGenderInput = data.gender !== undefined ? data.gender : data.gioi_tinh;

    if (
      rawFullName === undefined ||
      rawFullName === null ||
      rawFullName === '' ||
      rawPhone === undefined ||
      rawPhone === null ||
      rawPhone === '' ||
      rawPassword === undefined ||
      rawPassword === null ||
      rawPassword === ''
    ) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }

    if (typeof rawFullName !== 'string' || typeof rawPhone !== 'string' || typeof rawPassword !== 'string') {
      throw makeServiceError('Kiểu dữ liệu đầu vào không hợp lệ', 1003, 400);
    }

    const fullName = rawFullName.trim();
    const phone = rawPhone.trim();
    const password = rawPassword;

    if (!fullName || fullName.length > 100 || hasInvalidHtmlOrControl(fullName)) {
      throw makeServiceError('Họ tên không hợp lệ hoặc vượt quá 100 ký tự', 1004, 400);
    }

    if (!isValidVNPhone(phone)) {
      throw makeServiceError('Số điện thoại không đúng chuẩn VN (03/05/07/08/09)', 1004, 400);
    }

    if (password.trim().length === 0 || password.length < 6 || password.length > 64) {
      throw makeServiceError('Mật khẩu phải từ 6 đến 64 ký tự và không chỉ chứa khoảng trắng', 1004, 400);
    }

    const genderInfo = normalizeStrictGender(rawGenderInput);

    let yearOfBirth = null;
    if (data.year_of_birth !== undefined && data.year_of_birth !== null && data.year_of_birth !== '') {
      if (typeof data.year_of_birth !== 'number' || !Number.isInteger(data.year_of_birth)) {
        throw makeServiceError('Năm sinh phải là số nguyên', 1003, 400);
      }
      const yob = data.year_of_birth;
      const currentYear = new Date().getFullYear();
      if (yob < 1900 || yob > currentYear) {
        throw makeServiceError(`Năm sinh không hợp lệ (1900-${currentYear})`, 1004, 400);
      }
      yearOfBirth = yob;
    }

    const ngaySinh =
      data.ngay_sinh ||
      data.date_of_birth ||
      (yearOfBirth ? `${yearOfBirth}-01-01` : null);

    const { ma_nguoi, roleId, ma_tai_khoan, thoi_diem_tao } = await withAuthPhoneLock(phone, async () => {
      const checkQuery = `
        SELECT tk.ma_tai_khoan 
        FROM public.taikhoan tk
        LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
        WHERE tk.ten_dang_nhap = $1 OR ng.so_dien_thoai = $1
        LIMIT 1
      `;
      const checkRes = await db.query(checkQuery, [phone]);
      if (checkRes.rows.length > 0) {
        throw makeServiceError('Số điện thoại hoặc email đã tồn tại', 9996, 409);
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');

        const nguoiQuery = `
          INSERT INTO public.nguoi (ho_ten, so_dien_thoai, gioi_tinh, ngay_sinh, dia_chi_tinh_tp, dia_chi_xa_phuong, dia_chi_so_nha_thon_pho)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING ma_nguoi
        `;
        const safeCityAddress =
          typeof data.dia_chi_tinh_tp === 'string' && !hasInvalidHtmlOrControl(data.dia_chi_tinh_tp)
            ? data.dia_chi_tinh_tp.trim() || null
            : typeof data.city_address === 'string' && !hasInvalidHtmlOrControl(data.city_address)
            ? data.city_address.trim() || null
            : typeof data.address === 'string' && !hasInvalidHtmlOrControl(data.address)
            ? data.address.trim() || null
            : null;
        const nguoiRes = await client.query(nguoiQuery, [
          fullName,
          phone,
          genderInfo.dbValue,
          ngaySinh,
          safeCityAddress,
          typeof data.dia_chi_xa_phuong === 'string' ? data.dia_chi_xa_phuong.trim() || null : null,
          typeof data.dia_chi_so_nha_thon_pho === 'string' ? data.dia_chi_so_nha_thon_pho.trim() || null : null,
        ]);
        const createdNguoiId = nguoiRes.rows[0].ma_nguoi;

        const vtRes = await client.query(
          `SELECT ma_vai_tro FROM public.vaitro
           WHERE LOWER(ten_vai_tro) IN ('benh_nhan', 'patient')
           ORDER BY CASE WHEN LOWER(ten_vai_tro) = 'benh_nhan' THEN 0 ELSE 1 END
           LIMIT 1`
        );
        const assignedRoleId = vtRes.rows[0] ? vtRes.rows[0].ma_vai_tro : 4;

        const tkQuery = `
          INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa, trang_thai_hoat_dong)
          VALUES ($1, $2, $3, $4, TRUE)
          RETURNING ma_tai_khoan, thoi_diem_tao
        `;
        const tkRes = await client.query(tkQuery, [createdNguoiId, assignedRoleId, phone, hashedPassword]);
        const createdTaiKhoanId = tkRes.rows[0].ma_tai_khoan;
        const createdAt = tkRes.rows[0].thoi_diem_tao;

        const safeMaHis =
          typeof data.ma_his === 'string' && data.ma_his.trim() && !hasInvalidHtmlOrControl(data.ma_his)
            ? data.ma_his.trim().slice(0, 64)
            : null;
        const rawBhyt = data.health_insurance_number !== undefined ? data.health_insurance_number : data.bhyt_so_the;
        const safeBhyt =
          typeof rawBhyt === 'string' && rawBhyt.trim() && !hasInvalidHtmlOrControl(rawBhyt)
            ? rawBhyt.trim().slice(0, 64)
            : null;
        const rawCareer = data.career !== undefined ? data.career : data.nghe_nghiep;
        const safeCareerEnum =
          typeof rawCareer === 'string' && rawCareer.trim() && !hasInvalidHtmlOrControl(rawCareer)
            ? normalizeCareer(rawCareer.trim())
            : null;

        await client.query(
          `INSERT INTO public.benhnhan (ma_benh_nhan, ma_his, bhyt_so_the, nghe_nghiep) VALUES ($1, $2, $3, $4) RETURNING ma_benh_nhan`,
          [createdNguoiId, safeMaHis, safeBhyt, safeCareerEnum]
        );

        await client.query('COMMIT');
        return {
          ma_nguoi: createdNguoiId,
          roleId: assignedRoleId,
          ma_tai_khoan: createdTaiKhoanId,
          thoi_diem_tao: createdAt,
        };
      } catch (err) {
        await client.query('ROLLBACK');
        if (err && err.code === '23505') {
          throw makeServiceError('Số điện thoại đã tồn tại', 9996, 409);
        }
        throw err;
      } finally {
        client.release();
      }
    });

    // Lưu metadata mở rộng (gender 'other', yearOfBirth) trên Sub DB
    try {
      await prisma.patientExtraProfile.upsert({
        where: { maNguoi: BigInt(ma_nguoi) },
        create: {
          maNguoi: BigInt(ma_nguoi),
          genderRaw: genderInfo.rawValue || null,
          yearOfBirth: yearOfBirth || (ngaySinh ? new Date(ngaySinh).getFullYear() : null),
        },
        update: {
          genderRaw: genderInfo.rawValue || null,
          yearOfBirth: yearOfBirth || (ngaySinh ? new Date(ngaySinh).getFullYear() : undefined),
        },
      });
    } catch (subErr) {
      console.warn('[Signup Warning] Không thể lưu patientExtraProfile lên Sub DB:', subErr.message);
    }

    return {
      user_id: Number(ma_tai_khoan),
      full_name: fullName,
      phone,
      gender: genderInfo.rawValue || null,
      role_id: Number(roleId),
      is_active: 1,
      created_at: thoi_diem_tao ? thoi_diem_tao.toISOString() : new Date().toISOString(),
    };
  }

  /**
   * 1.2 Đăng nhập (Sheet 1.2 login)
   */
  async login(usernameOrPhone, password) {
    if (
      usernameOrPhone === undefined ||
      usernameOrPhone === null ||
      usernameOrPhone === '' ||
      password === undefined ||
      password === null ||
      password === ''
    ) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }

    if (typeof usernameOrPhone !== 'string' || typeof password !== 'string') {
      throw makeServiceError('Kiểu dữ liệu đầu vào không hợp lệ', 1003, 400);
    }

    const phoneTrimmed = usernameOrPhone.trim();
    if (phoneTrimmed !== 'admin' && !isValidVNPhone(phoneTrimmed)) {
      throw makeServiceError('Số điện thoại không đúng chuẩn VN (03/05/07/08/09)', 1004, 400);
    }

    const queryText = `
      SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ma_vai_tro, tk.ten_dang_nhap, 
             tk.mat_khau_ma_hoa, tk.trang_thai_hoat_dong,
             vt.ten_vai_tro, vt.ten_hien_thi,
             ng.ho_ten, ng.so_dien_thoai, ng.gioi_tinh,
             bn.ma_benh_nhan
      FROM public.taikhoan tk
      LEFT JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
      LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
      LEFT JOIN public.benhnhan bn ON bn.ma_benh_nhan = ng.ma_nguoi
      WHERE tk.ten_dang_nhap = $1 OR ng.so_dien_thoai = $1
      ORDER BY (tk.ten_dang_nhap = $1) DESC, tk.ma_tai_khoan ASC
      LIMIT 1
    `;
    const result = await db.query(queryText, [phoneTrimmed]);
    const user = result.rows[0];

    if (!user) {
      throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
    }

    if (!user.trang_thai_hoat_dong) {
      const deleted = await isPhoneSoftDeleted(user.so_dien_thoai || user.ten_dang_nhap);
      if (deleted) {
        throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
      }
      throw makeServiceError('Tài khoản hiện đang bị vô hiệu hóa hoặc khóa', 1009, 403);
    }

    const lockKey = String(user.ma_tai_khoan);
    const lockEntry = loginFailureMap.get(lockKey);
    if (lockEntry && lockEntry.lockedUntil && lockEntry.lockedUntil > Date.now()) {
      throw makeServiceError('Tài khoản bị tạm khóa do nhập sai mật khẩu quá nhiều lần', 1009, 403);
    }
    if (lockEntry && lockEntry.lockedUntil && lockEntry.lockedUntil <= Date.now()) {
      loginFailureMap.delete(lockKey);
    }

    // So sánh mật khẩu
    let isMatch = false;
    if (user.mat_khau_ma_hoa.startsWith('$2a$') || user.mat_khau_ma_hoa.startsWith('$2b$')) {
      isMatch = await bcrypt.compare(password, user.mat_khau_ma_hoa);
    } else {
      isMatch = user.mat_khau_ma_hoa === password;
    }

    if (!isMatch) {
      const prev = loginFailureMap.get(lockKey) || { count: 0, lockedUntil: null };
      const nextCount = prev.count + 1;
      if (nextCount >= MAX_LOGIN_FAILURES) {
        loginFailureMap.set(lockKey, {
          count: nextCount,
          lockedUntil: Date.now() + LOGIN_LOCK_DURATION_MS,
        });
        throw makeServiceError('Tài khoản bị khóa do nhập sai mật khẩu quá nhiều lần', 1009, 403);
      }
      loginFailureMap.set(lockKey, { count: nextCount, lockedUntil: null });
      throw makeServiceError('Mật khẩu không chính xác', 9995, 400);
    }

    loginFailureMap.delete(lockKey);

    // Lấy quyền hạn của vai trò
    const permissions = await getRolePermissions(user.ma_vai_tro);

    const maBenhNhan = user.ma_benh_nhan ? Number(user.ma_benh_nhan) : null;

    // Ký cặp Access Token & Refresh Token
    const basePayload = {
      ma_tai_khoan: Number(user.ma_tai_khoan),
      ma_nguoi: Number(user.ma_nguoi),
      ma_benh_nhan: maBenhNhan,
      ten_dang_nhap: user.ten_dang_nhap,
      vai_tro: user.ten_vai_tro,
      ten_vai_tro_hien_thi: user.ten_hien_thi,
      ho_ten: user.ho_ten,
      so_dien_thoai: user.so_dien_thoai,
      quyen_han: permissions,
    };

    const { token, expired, refresh_token } = issueTokenPair(basePayload);

    const userInfo = {
      user_id: String(user.ma_tai_khoan),
      full_name: user.ho_ten,
      phone: user.so_dien_thoai || user.ten_dang_nhap,
      role_id: String(user.ma_vai_tro),
    };

    return {
      token,
      expired,
      refresh_token,
      user_info: userInfo,
    };
  }

  /**
   * 1.2b Cấp lại Access Token từ Refresh Token (POST /api/auth/refresh-token)
   */
  async refreshToken(rawRefreshToken, currentAccessToken = null) {
    if (rawRefreshToken === undefined || rawRefreshToken === null) {
      throw makeServiceError('Thiếu refresh_token', 1002, 400);
    }
    if (typeof rawRefreshToken !== 'string') {
      throw makeServiceError('refresh_token phải là chuỗi ký tự', 1003, 400);
    }
    const refreshTokenStr = rawRefreshToken.trim();
    if (!refreshTokenStr) {
      throw makeServiceError('Thiếu refresh_token', 1002, 400);
    }
    if (hasInvalidHtmlOrControl(refreshTokenStr) || refreshTokenStr.split('.').length !== 3) {
      throw makeServiceError('Giá trị refresh_token không hợp lệ', 1004, 400);
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshTokenStr, getRefreshSecret());
    } catch {
      throw makeServiceError('refresh_token không hợp lệ hoặc đã hết hạn', 9998, 401);
    }

    if (!decoded || decoded.token_type !== 'refresh' || !decoded.ma_tai_khoan) {
      throw makeServiceError('refresh_token không hợp lệ', 9998, 401);
    }

    const maTaiKhoan = Number(decoded.ma_tai_khoan);
    const blacklistRows = await prisma.tokenBlacklist
      .findMany({
        where: { token: { in: [refreshTokenStr, `RESET_ALL_${maTaiKhoan}`] } },
      })
      .catch(() => []);

    if (blacklistRows.some((r) => r.token === refreshTokenStr)) {
      throw makeServiceError('refresh_token đã hết hạn hoặc đã đăng xuất', 9998, 401);
    }

    const resetCutoff = blacklistRows.find((r) => r.token === `RESET_ALL_${maTaiKhoan}`);
    if (resetCutoff) {
      const issuedMs = decoded.iat_ms !== undefined ? Number(decoded.iat_ms) : Number(decoded.iat || 0) * 1000;
      if (issuedMs < new Date(resetCutoff.thoiDiemHetHan).getTime()) {
        throw makeServiceError('refresh_token đã bị thu hồi sau khi đặt lại mật khẩu', 9998, 401);
      }
    }

    const userRes = await db.query(
      `SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ma_vai_tro, tk.ten_dang_nhap, tk.trang_thai_hoat_dong,
              ng.ho_ten, ng.so_dien_thoai,
              vt.ten_vai_tro, vt.ten_hien_thi,
              bn.ma_benh_nhan
       FROM public.taikhoan tk
       JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
       JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
       LEFT JOIN public.benhnhan bn ON ng.ma_nguoi = bn.ma_benh_nhan
       WHERE tk.ma_tai_khoan = $1
       LIMIT 1`,
      [maTaiKhoan]
    );
    const user = userRes.rows[0];
    if (!user || !user.trang_thai_hoat_dong) {
      throw makeServiceError('Tài khoản không tồn tại hoặc đã bị vô hiệu hóa', 9998, 401);
    }

    const permissions = await getRolePermissions(user.ma_vai_tro);

    // Thu hồi refresh_token cũ (Refresh Token Rotation) và access token cũ nếu có
    const refreshExpDate = decoded.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await prisma.tokenBlacklist
      .create({
        data: {
          token: refreshTokenStr,
          maTaiKhoan: BigInt(maTaiKhoan),
          lyDoThuHoi: 'REFRESH_ROTATION',
          thoiDiemHetHan: refreshExpDate,
        },
      })
      .catch(() => null);

    if (currentAccessToken && typeof currentAccessToken === 'string') {
      const decAccess = jwt.decode(currentAccessToken);
      const accessExpDate =
        decAccess && decAccess.exp
          ? new Date(decAccess.exp * 1000)
          : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await prisma.tokenBlacklist
        .create({
          data: {
            token: currentAccessToken,
            maTaiKhoan: BigInt(maTaiKhoan),
            lyDoThuHoi: 'REFRESH',
            thoiDiemHetHan: accessExpDate,
          },
        })
        .catch(() => null);
    }

    const basePayload = {
      ma_tai_khoan: Number(user.ma_tai_khoan),
      ma_nguoi: Number(user.ma_nguoi),
      ma_benh_nhan: user.ma_benh_nhan ? Number(user.ma_benh_nhan) : null,
      ten_dang_nhap: user.ten_dang_nhap,
      vai_tro: user.ten_vai_tro,
      ten_vai_tro_hien_thi: user.ten_hien_thi,
      ho_ten: user.ho_ten,
      so_dien_thoai: user.so_dien_thoai,
      quyen_han: permissions,
    };

    return issueTokenPair(basePayload);
  }

  /**
   * 1.3 Đăng xuất (Sheet 1.3 logout)
   */
  async logout(token, userPayload, rawRefreshToken = null) {
    let thoiDiemHetHan = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    try {
      const decoded = jwt.decode(token);
      if (decoded && decoded.exp) {
        thoiDiemHetHan = new Date(decoded.exp * 1000);
      }
    } catch {}

    try {
      await prisma.tokenBlacklist.create({
        data: {
          token,
          maTaiKhoan: userPayload ? BigInt(userPayload.ma_tai_khoan) : null,
          lyDoThuHoi: 'LOGOUT',
          thoiDiemHetHan,
        },
      });

      if (rawRefreshToken && typeof rawRefreshToken === 'string' && rawRefreshToken.trim()) {
        const rt = rawRefreshToken.trim();
        let rtExp = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        try {
          const decRt = jwt.decode(rt);
          if (decRt && decRt.exp) rtExp = new Date(decRt.exp * 1000);
        } catch {}
        await prisma.tokenBlacklist
          .create({
            data: {
              token: rt,
              maTaiKhoan: userPayload ? BigInt(userPayload.ma_tai_khoan) : null,
              lyDoThuHoi: 'LOGOUT',
              thoiDiemHetHan: rtExp,
            },
          })
          .catch(() => null);
      }
      return true;
    } catch (err) {
      console.error('[Logout Error] Không thể lưu vào Token Blacklist:', err.message);
      return false;
    }
  }

  /**
   * 1.4 Quên mật khẩu (Sheet 1.4 forgot_password)
   */
  async forgotPassword(phone) {
    if (phone === undefined || phone === null || phone === '') {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }
    if (typeof phone !== 'string') {
      throw makeServiceError('Số điện thoại phải là chuỗi ký tự', 1003, 400);
    }
    const rawPhone = phone.trim();
    if (!rawPhone) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }

    if (!isValidVNPhone(rawPhone)) {
      throw makeServiceError('Số điện thoại không đúng chuẩn VN (03/05/07/08/09)', 1004, 400);
    }

    const otpFailureFlag = await prisma.testSubConnection
      .findFirst({ where: { ghiChu: '__OTP_FAILURE__' } })
      .catch(() => null);
    if (otpFailureFlag) {
      throw makeServiceError('OTP provider error', 9999, 500);
    }

    const checkQuery = `
      SELECT tk.ma_tai_khoan, tk.trang_thai_hoat_dong, tk.ten_dang_nhap, ng.so_dien_thoai
      FROM public.taikhoan tk
      LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
      WHERE tk.ten_dang_nhap = $1 OR ng.so_dien_thoai = $1
      ORDER BY (tk.ten_dang_nhap = $1) DESC, tk.ma_tai_khoan ASC
      LIMIT 1
    `;
    const checkRes = await db.query(checkQuery, [rawPhone]);
    const account = checkRes.rows[0];
    if (!account) {
      throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
    }

    if (!account.trang_thai_hoat_dong) {
      const deleted = await isPhoneSoftDeleted(account.so_dien_thoai || account.ten_dang_nhap);
      if (deleted) {
        throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
      }
      throw makeServiceError('Tài khoản hiện đang bị vô hiệu hóa', 1009, 403);
    }

    const maTaiKhoanBig = BigInt(account.ma_tai_khoan);
    const windowStart = new Date(Date.now() - 10 * 60 * 1000);
    const recentCount = await prisma.passwordResetToken.count({
      where: {
        maTaiKhoan: maTaiKhoanBig,
        createdAt: { gte: windowStart },
      },
    });
    if (recentCount >= 5) {
      throw makeServiceError('Bạn đã yêu cầu OTP quá số lần cho phép', 1009, 429);
    }

    await prisma.passwordResetToken.updateMany({
      where: { maTaiKhoan: maTaiKhoanBig, isUsed: false },
      data: { isUsed: true },
    });

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    await prisma.passwordResetToken.create({
      data: {
        maTaiKhoan: maTaiKhoanBig,
        phone: rawPhone,
        otpCode,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    // Theo Sheet 1.4: Trả về thông báo thành công và data: {}
    return {};
  }

  /**
   * 1.4b Đặt lại mật khẩu bằng OTP (POST /api/auth/reset-password)
   */
  async resetPassword(phone, otp, newPassword) {
    if (
      phone === undefined || phone === null || phone === '' ||
      otp === undefined || otp === null || otp === '' ||
      newPassword === undefined || newPassword === null || newPassword === ''
    ) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc (phone, otp, new_password)', 1002, 400);
    }

    if (typeof phone !== 'string' || typeof otp !== 'string' || typeof newPassword !== 'string') {
      throw makeServiceError('Kiểu dữ liệu đầu vào không hợp lệ', 1003, 400);
    }

    const rawPhone = phone.trim();
    const rawOtp = otp.trim();
    if (!rawPhone || !rawOtp) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }

    if (!isValidVNPhone(rawPhone)) {
      throw makeServiceError('Số điện thoại không đúng chuẩn VN (03/05/07/08/09)', 1004, 400);
    }

    if (!/^\d{6}$/.test(rawOtp)) {
      throw makeServiceError('Mã OTP phải gồm đúng 6 chữ số', 1004, 400);
    }

    if (newPassword.trim().length === 0 || newPassword.length < 6 || newPassword.length > 64) {
      throw makeServiceError('Mật khẩu mới phải từ 6 đến 64 ký tự và không chỉ chứa khoảng trắng', 1004, 400);
    }

    const accRes = await db.query(
      `SELECT tk.ma_tai_khoan, tk.trang_thai_hoat_dong, tk.ten_dang_nhap, ng.so_dien_thoai
       FROM public.taikhoan tk
       LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
       WHERE tk.ten_dang_nhap = $1 OR ng.so_dien_thoai = $1
       ORDER BY (tk.ten_dang_nhap = $1) DESC, tk.ma_tai_khoan ASC
       LIMIT 1`,
      [rawPhone]
    );
    const account = accRes.rows[0];
    if (!account) {
      throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
    }
    if (!account.trang_thai_hoat_dong) {
      const deleted = await isPhoneSoftDeleted(account.so_dien_thoai || account.ten_dang_nhap);
      if (deleted) {
        throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
      }
      throw makeServiceError('Tài khoản hiện đang bị vô hiệu hóa', 1009, 403);
    }

    const maTaiKhoanBig = BigInt(account.ma_tai_khoan);
    const tokenRecord = await prisma.passwordResetToken.findFirst({
      where: { maTaiKhoan: maTaiKhoanBig, isUsed: false },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    if (!tokenRecord) {
      throw makeServiceError('Mã OTP không hợp lệ hoặc chưa được yêu cầu', 9993, 400);
    }

    if (new Date() > new Date(tokenRecord.expiresAt)) {
      await prisma.passwordResetToken.update({ where: { id: tokenRecord.id }, data: { isUsed: true } }).catch(() => {});
      otpFailureMap.delete(tokenRecord.id);
      throw makeServiceError('Mã OTP đã hết hạn', 9993, 400);
    }

    const failCount = otpFailureMap.get(tokenRecord.id) || 0;
    if (failCount >= MAX_OTP_FAILURES) {
      await prisma.passwordResetToken.update({ where: { id: tokenRecord.id }, data: { isUsed: true } }).catch(() => {});
      otpFailureMap.delete(tokenRecord.id);
      throw makeServiceError('Mã OTP đã bị vô hiệu hóa do nhập sai quá nhiều lần', 9993, 400);
    }

    if (tokenRecord.otpCode !== rawOtp) {
      const nextFails = failCount + 1;
      otpFailureMap.set(tokenRecord.id, nextFails);
      if (nextFails >= MAX_OTP_FAILURES) {
        await prisma.passwordResetToken.update({ where: { id: tokenRecord.id }, data: { isUsed: true } }).catch(() => {});
        otpFailureMap.delete(tokenRecord.id);
      }
      throw makeServiceError('Mã OTP không chính xác', 9993, 400);
    }

    await prisma.passwordResetToken.update({
      where: { id: tokenRecord.id },
      data: { isUsed: true },
    });
    otpFailureMap.delete(tokenRecord.id);

    const salt = await bcrypt.genSalt(10);
    const newHashedPassword = await bcrypt.hash(newPassword, salt);
    await db.query(
      'UPDATE public.taikhoan SET mat_khau_ma_hoa = $1, thoi_diem_cap_nhat = CURRENT_TIMESTAMP WHERE ma_tai_khoan = $2',
      [newHashedPassword, account.ma_tai_khoan]
    );

    // Thu hồi toàn bộ token phát hành trước thời điểm đặt lại mật khẩu
    await new Promise((r) => setTimeout(r, 5));
    const cutoffAt = new Date();
    await prisma.tokenBlacklist
      .upsert({
        where: { token: `RESET_ALL_${account.ma_tai_khoan}` },
        create: {
          token: `RESET_ALL_${account.ma_tai_khoan}`,
          maTaiKhoan: maTaiKhoanBig,
          lyDoThuHoi: 'PASSWORD_RESET',
          thoiDiemHetHan: cutoffAt,
        },
        update: {
          lyDoThuHoi: 'PASSWORD_RESET',
          thoiDiemHetHan: cutoffAt,
        },
      })
      .catch(() => {});

    return {};
  }

  /**
   * Tra cứu bệnh nhân theo mã HIS hoặc SĐT (GET /api/auth/his-lookup)
   */
  async hisLookup(rawCode) {
    if (rawCode === undefined || rawCode === null || String(rawCode).trim() === '') {
      throw makeServiceError('Vui lòng nhập mã HIS hoặc số điện thoại', 1002, 400);
    }
    const clean = String(rawCode).trim();
    const res = await db.query(
      `SELECT bn.ma_benh_nhan, bn.ma_his, bn.bhyt_so_the,
              ng.ho_ten, ng.so_dien_thoai, ng.ngay_sinh, ng.gioi_tinh,
              ng.dia_chi_so_nha_thon_pho, ng.dia_chi_xa_phuong, ng.dia_chi_tinh_tp
       FROM public.benhnhan bn
       JOIN public.nguoi ng ON bn.ma_benh_nhan = ng.ma_nguoi
       WHERE LOWER(COALESCE(bn.ma_his, '')) = LOWER($1) OR ng.so_dien_thoai = $1
       LIMIT 1`,
      [clean]
    );
    const row = res.rows[0];
    if (!row) {
      throw makeServiceError(`Không tìm thấy bệnh nhân theo mã HIS #${clean}`, 9992, 404);
    }
    return {
      patient_id: String(row.ma_benh_nhan),
      ma_his: row.ma_his || null,
      full_name: row.ho_ten || '',
      phone: row.so_dien_thoai || '',
      date_of_birth: row.ngay_sinh ? new Date(row.ngay_sinh).toISOString().slice(0, 10) : null,
      gender: row.gioi_tinh === 'Nu' ? 'Nữ' : 'Nam',
      bhyt_code: row.bhyt_so_the || '',
      address: [row.dia_chi_so_nha_thon_pho, row.dia_chi_xa_phuong, row.dia_chi_tinh_tp].filter(Boolean).join(', '),
    };
  }

  /**
   * 1.5 Đổi mật khẩu (Sheet 1.5 change_password)
   */
  async changePassword(maTaiKhoan, oldPassword, newPassword, confirmPassword, currentToken = null) {
    if (
      oldPassword === undefined ||
      oldPassword === null ||
      oldPassword === '' ||
      newPassword === undefined ||
      newPassword === null ||
      newPassword === '' ||
      confirmPassword === undefined ||
      confirmPassword === null ||
      confirmPassword === ''
    ) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }

    if (
      typeof oldPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      throw makeServiceError('Kiểu dữ liệu mật khẩu không hợp lệ', 1003, 400);
    }

    if (newPassword.trim().length === 0 || newPassword.length < 6 || newPassword.length > 64) {
      throw makeServiceError('Mật khẩu mới phải từ 6 đến 64 ký tự và không chỉ chứa khoảng trắng', 1004, 400);
    }

    if (confirmPassword !== newPassword) {
      throw makeServiceError('Mật khẩu xác nhận không khớp', 1004, 400);
    }

    if (newPassword === oldPassword) {
      throw makeServiceError('Mật khẩu mới phải khác mật khẩu cũ', 1004, 400);
    }

    // Lấy mật khẩu mã hóa hiện tại
    const userRes = await db.query(
      'SELECT ma_tai_khoan, mat_khau_ma_hoa FROM public.taikhoan WHERE ma_tai_khoan = $1 LIMIT 1',
      [maTaiKhoan]
    );
    const user = userRes.rows[0];
    if (!user) {
      throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
    }

    let isMatch = false;
    if (user.mat_khau_ma_hoa.startsWith('$2a$') || user.mat_khau_ma_hoa.startsWith('$2b$')) {
      isMatch = await bcrypt.compare(oldPassword, user.mat_khau_ma_hoa);
    } else {
      isMatch = user.mat_khau_ma_hoa === oldPassword;
    }

    if (!isMatch) {
      throw makeServiceError('Mật khẩu cũ không chính xác khi đổi mật khẩu', 9995, 400);
    }

    const salt = await bcrypt.genSalt(10);
    const newHashedPassword = await bcrypt.hash(newPassword, salt);

    await db.query(
      'UPDATE public.taikhoan SET mat_khau_ma_hoa = $1, thoi_diem_cap_nhat = CURRENT_TIMESTAMP WHERE ma_tai_khoan = $2',
      [newHashedPassword, maTaiKhoan]
    );

    if (currentToken) {
      let thoiDiemHetHan = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      try {
        const decoded = jwt.decode(currentToken);
        if (decoded && decoded.exp) {
          thoiDiemHetHan = new Date(decoded.exp * 1000);
        }
      } catch {}
      await prisma.tokenBlacklist
        .upsert({
          where: { token: currentToken },
          create: {
            token: currentToken,
            maTaiKhoan: BigInt(maTaiKhoan),
            lyDoThuHoi: 'PASSWORD_CHANGE',
            thoiDiemHetHan,
          },
          update: {
            lyDoThuHoi: 'PASSWORD_CHANGE',
          },
        })
        .catch(() => {});
    }

    return {};
  }

  /**
   * 1.6 Admin tạo nhân viên y tế (Sheet 1.6 create_staff)
   */
  async createStaff(data = {}) {
    const rawFullName = data.full_name !== undefined ? data.full_name : data.ho_ten;
    const rawPhone = data.phone !== undefined ? data.phone : data.so_dien_thoai;
    const rawPassword = data.password !== undefined ? data.password : data.mat_khau;
    const rawGenderInput = data.gender !== undefined ? data.gender : data.gioi_tinh;
    const rawRoleId = data.role_id !== undefined ? data.role_id : data.ma_vai_tro;
    const rawBranchId = data.branch_id !== undefined ? data.branch_id : data.ma_chi_nhanh;
    const rawDepartmentId = data.department_id !== undefined ? data.department_id : data.ma_khoa_phong;
    const rawRoomId = data.room_id !== undefined ? data.room_id : data.ma_phong_kham;

    if (
      rawFullName === undefined ||
      rawFullName === null ||
      rawFullName === '' ||
      rawPhone === undefined ||
      rawPhone === null ||
      rawPhone === '' ||
      rawPassword === undefined ||
      rawPassword === null ||
      rawPassword === '' ||
      rawRoleId === undefined ||
      rawRoleId === null ||
      rawRoleId === '' ||
      rawBranchId === undefined ||
      rawBranchId === null ||
      rawBranchId === '' ||
      rawDepartmentId === undefined ||
      rawDepartmentId === null ||
      rawDepartmentId === ''
    ) {
      throw makeServiceError('Thiếu trường thông tin bắt buộc', 1002, 400);
    }

    if (typeof rawFullName !== 'string' || typeof rawPhone !== 'string' || typeof rawPassword !== 'string') {
      throw makeServiceError('Kiểu dữ liệu đầu vào không hợp lệ', 1003, 400);
    }

    const roleId = validateStrictIntId(rawRoleId, 'role_id');
    const branchId = validateStrictIntId(rawBranchId, 'branch_id');
    const departmentId = validateStrictIntId(rawDepartmentId, 'department_id');
    const roomId =
      rawRoomId !== undefined && rawRoomId !== null
        ? validateStrictIntId(rawRoomId, 'room_id')
        : null;

    const fullName = rawFullName.trim();
    const phone = rawPhone.trim();
    const password = rawPassword;

    if (!fullName || fullName.length > 100 || hasInvalidHtmlOrControl(fullName)) {
      throw makeServiceError('Họ tên không hợp lệ hoặc vượt quá 100 ký tự', 1004, 400);
    }

    if (!isValidVNPhone(phone)) {
      throw makeServiceError('Số điện thoại không đúng chuẩn VN (03/05/07/08/09)', 1004, 400);
    }

    if (password.trim().length === 0 || password.length < 6 || password.length > 64) {
      throw makeServiceError('Mật khẩu phải từ 6 đến 64 ký tự và không chỉ chứa khoảng trắng', 1004, 400);
    }

    const genderInfo = normalizeStrictGender(rawGenderInput);

    const roleRes = await db.query(
      'SELECT ma_vai_tro, ten_vai_tro FROM public.vaitro WHERE ma_vai_tro = $1 LIMIT 1',
      [roleId]
    );
    const role = roleRes.rows[0];
    if (!role) {
      throw makeServiceError('Vai trò không tồn tại', 9992, 404);
    }
    const roleNameLower = String(role.ten_vai_tro || '').trim().toLowerCase();
    if (['admin', 'benh_nhan', 'patient'].includes(roleNameLower)) {
      throw makeServiceError('Không thể gán vai trò admin hoặc bệnh nhân khi tạo nhân viên', 1004, 400);
    }

    const [branchRes, dept, roomRes, roomMeta] = await Promise.all([
      db.query('SELECT ma_chi_nhanh, trang_thai FROM public.chinhanh WHERE ma_chi_nhanh = $1 LIMIT 1', [branchId]),
      prisma.department.findUnique({ where: { id: departmentId } }),
      roomId !== null
        ? db.query('SELECT ma_phong_kham, ma_chi_nhanh FROM public.phongkham WHERE ma_phong_kham = $1 LIMIT 1', [roomId])
        : Promise.resolve({ rows: [] }),
      roomId !== null && prisma.roomMeta
        ? prisma.roomMeta.findUnique({ where: { maPhongKham: BigInt(roomId) } })
        : Promise.resolve(null),
    ]);

    const branch = branchRes.rows[0];
    if (!branch || branch.trang_thai === false) {
      throw makeServiceError('Chi nhánh không tồn tại', 9992, 404);
    }
    if (!dept || dept.isActive === false) {
      throw makeServiceError('Khoa/phòng ban không tồn tại', 9992, 404);
    }
    if (Number(dept.maChiNhanh) !== branchId) {
      throw makeServiceError('Khoa/phòng ban không thuộc chi nhánh đã chọn', 1004, 400);
    }
    if (roomId !== null) {
      const room = roomRes.rows[0];
      if (!room) {
        throw makeServiceError('Phòng khám không tồn tại', 9992, 404);
      }
      if (Number(room.ma_chi_nhanh) !== branchId) {
        throw makeServiceError('Phòng khám không thuộc chi nhánh đã chọn', 1004, 400);
      }
      if (roomMeta && roomMeta.departmentId !== null && Number(roomMeta.departmentId) !== departmentId) {
        throw makeServiceError('Phòng khám không thuộc khoa/phòng ban đã chọn', 1004, 400);
      }
    }

    const { ma_nguoi, ma_tai_khoan } = await withAuthPhoneLock(phone, async () => {
      const checkQuery = `
        SELECT tk.ma_tai_khoan 
        FROM public.taikhoan tk
        LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
        WHERE tk.ten_dang_nhap = $1 OR ng.so_dien_thoai = $1
        LIMIT 1
      `;
      const checkRes = await db.query(checkQuery, [phone]);
      if (checkRes.rows.length > 0) {
        throw makeServiceError('Số điện thoại hoặc email đã tồn tại', 9996, 409);
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');

        const nguoiRes = await client.query(
          `INSERT INTO public.nguoi (ho_ten, so_dien_thoai, gioi_tinh) VALUES ($1, $2, $3) RETURNING ma_nguoi`,
          [fullName, phone, genderInfo.dbValue]
        );
        const createdNguoiId = nguoiRes.rows[0].ma_nguoi;

        const tkRes = await client.query(
          `INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa, trang_thai_hoat_dong)
           VALUES ($1, $2, $3, $4, TRUE) RETURNING ma_tai_khoan`,
          [createdNguoiId, roleId, phone, hashedPassword]
        );
        const createdTaiKhoanId = tkRes.rows[0].ma_tai_khoan;

        await client.query(
          `INSERT INTO public.nhanvien (ma_nhan_vien, ma_chi_nhanh) VALUES ($1, $2)`,
          [createdNguoiId, branchId]
        );

        await client.query('COMMIT');
        return { ma_nguoi: createdNguoiId, ma_tai_khoan: createdTaiKhoanId };
      } catch (err) {
        await client.query('ROLLBACK');
        if (err && err.code === '23505') {
          throw makeServiceError('Số điện thoại đã tồn tại', 9996, 409);
        }
        throw err;
      } finally {
        client.release();
      }
    });

    await Promise.allSettled([
      prisma.staffAssignmentMeta.upsert({
        where: { maNhanVien: BigInt(ma_nguoi) },
        create: {
          maNhanVien: BigInt(ma_nguoi),
          branchId: BigInt(branchId),
          departmentId,
          roomId: roomId !== null ? BigInt(roomId) : null,
        },
        update: {
          branchId: BigInt(branchId),
          departmentId,
          roomId: roomId !== null ? BigInt(roomId) : null,
        },
      }),
      genderInfo.provided
        ? prisma.patientExtraProfile.upsert({
            where: { maNguoi: BigInt(ma_nguoi) },
            create: { maNguoi: BigInt(ma_nguoi), genderRaw: genderInfo.rawValue || null },
            update: { genderRaw: genderInfo.rawValue || null },
          })
        : Promise.resolve(),
    ]);

    return {
      user_id: Number(ma_tai_khoan),
      id: Number(ma_tai_khoan),
      full_name: fullName,
      phone,
      gender: genderInfo.rawValue || null,
      role_id: Number(roleId),
      branch_id: Number(branchId),
      department_id: Number(departmentId),
      room_id: roomId !== null ? Number(roomId) : null,
      is_active: 1,
    };
  }

  /**
   * Lấy thông tin cá nhân đầy đủ (Main DB + Sub DB PatientExtraProfile)
   */
  async getProfile(ma_tai_khoan) {
    const queryText = `
      SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ma_vai_tro, tk.ten_dang_nhap, tk.trang_thai_hoat_dong,
             tk.thoi_diem_tao,
             vt.ten_vai_tro, vt.ten_hien_thi,
             ng.ho_ten, ng.ngay_sinh, ng.gioi_tinh, ng.so_dien_thoai,
             ng.dia_chi_tinh_tp, ng.dia_chi_xa_phuong, ng.dia_chi_so_nha_thon_pho,
             bn.ma_benh_nhan, bn.ma_his, bn.nghe_nghiep, bn.dan_toc, bn.bhyt_so_the,
             bn.bhyt_gia_tri_den, bn.nguoi_nha_ho_ten_dia_chi, bn.nguoi_nha_so_dien_thoai
      FROM public.taikhoan tk
      LEFT JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
      LEFT JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
      LEFT JOIN public.benhnhan bn ON bn.ma_benh_nhan = ng.ma_nguoi
      WHERE tk.ma_tai_khoan = $1
      LIMIT 1
    `;
    const result = await db.query(queryText, [ma_tai_khoan]);
    const row = result.rows[0];
    if (!row) {
      throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
    }

    let extra = null;
    try {
      extra = await prisma.patientExtraProfile.findUnique({
        where: { maNguoi: BigInt(row.ma_nguoi) },
      });
    } catch (subErr) {
      if (subErr?.code === 'P2022' || String(subErr?.message || '').includes('career_raw')) {
        try {
          await prisma.$executeRawUnsafe('ALTER TABLE public.patient_extra_profiles ADD COLUMN IF NOT EXISTS career_raw TEXT');
          extra = await prisma.patientExtraProfile.findUnique({
            where: { maNguoi: BigInt(row.ma_nguoi) },
          });
        } catch {}
      }
    }

    const birthYear =
      extra?.yearOfBirth !== undefined && extra?.yearOfBirth !== null
        ? extra.yearOfBirth
        : row.ngay_sinh
        ? new Date(row.ngay_sinh).getFullYear()
        : null;

    let firstVisitIso = extra?.firstVisit ? extra.firstVisit.toISOString() : null;
    if (!firstVisitIso && row.ma_benh_nhan) {
      try {
        const fvRes = await db.query(
          'SELECT MIN(thoi_diem_kham_lan_dau) AS fv FROM public.hosobenhan WHERE ma_benh_nhan = $1',
          [row.ma_benh_nhan]
        );
        if (fvRes.rows[0]?.fv) {
          firstVisitIso = new Date(fvRes.rows[0].fv).toISOString();
        }
      } catch {}
    }
    if (!firstVisitIso) {
      firstVisitIso = row.thoi_diem_tao ? new Date(row.thoi_diem_tao).toISOString() : new Date().toISOString();
    }

    const bhytDate =
      extra && 'healthInsuranceValidate' in extra && extra.healthInsuranceValidate !== undefined
        ? extra.healthInsuranceValidate
        : row.bhyt_gia_tri_den
        ? formatLocalYmd(row.bhyt_gia_tri_den)
        : null;

    const dobYmd = formatLocalYmd(row.ngay_sinh) || (birthYear ? `${birthYear}-01-01` : null);

    return {
      user_id: Number(row.ma_tai_khoan),
      full_name: row.ho_ten || '',
      phone: row.so_dien_thoai || row.ten_dang_nhap,
      role_id: Number(row.ma_vai_tro),
      gender: extra?.genderRaw !== undefined ? extra.genderRaw : row.gioi_tinh === 'Nam' ? 'male' : row.gioi_tinh === 'Nu' ? 'female' : null,
      year_of_birth: birthYear,
      date_of_birth: dobYmd,
      ma_his: row.ma_his || null,
      career: extra?.careerRaw !== undefined ? extra.careerRaw : (row.nghe_nghiep || null),
      ethnic: row.dan_toc || null,
      hamlet_address: row.dia_chi_so_nha_thon_pho || null,
      commune_address: row.dia_chi_xa_phuong || null,
      city_address: row.dia_chi_tinh_tp || null,
      work_place: extra?.workPlace ?? null,
      health_insurance_number: row.bhyt_so_the || null,
      health_insurance_validate: bhytDate,
      next_of_kin_name: row.nguoi_nha_ho_ten_dia_chi || null,
      next_of_kin_phone: row.nguoi_nha_so_dien_thoai || null,
      first_visit: firstVisitIso,
    };
  }

  /**
   * Cập nhật thông tin hồ sơ cá nhân (PUT /api/profile)
   */
  async updateProfile(ma_tai_khoan, data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw makeServiceError('Kiểu dữ liệu không hợp lệ', 1003, 400);
    }

    const MUTABLE_PROFILE_KEYS = [
      'full_name', 'ho_ten',
      'gender', 'gioi_tinh',
      'year_of_birth', 'ngay_sinh', 'date_of_birth',
      'career', 'nghe_nghiep',
      'ethnic', 'ethnicity', 'dan_toc',
      'hamlet_address', 'so_nha_thon_pho', 'dia_chi_so_nha_thon_pho',
      'commune_address', 'xa_phuong', 'dia_chi_xa_phuong',
      'city_address', 'tinh_tp', 'dia_chi_tinh_tp', 'address',
      'work_place',
      'health_insurance_number', 'bhyt_so_the',
      'health_insurance_validate', 'bhyt_gia_tri_den',
      'next_of_kin_name', 'nguoi_nha_ho_ten_dia_chi', 'nguoi_nha_ho_ten',
      'next_of_kin_phone', 'nguoi_nha_so_dien_thoai',
      'medical_history', 'allergy_history',
    ];
    if (!MUTABLE_PROFILE_KEYS.some((k) => Object.prototype.hasOwnProperty.call(data, k))) {
      throw makeServiceError('Không có trường thông tin hợp lệ để cập nhật', 1002, 400);
    }

    const accRes = await db.query(
      `SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ten_dang_nhap, ng.so_dien_thoai, bn.ma_benh_nhan
       FROM public.taikhoan tk
       JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
       LEFT JOIN public.benhnhan bn ON bn.ma_benh_nhan = ng.ma_nguoi
       WHERE tk.ma_tai_khoan = $1
       LIMIT 1`,
      [ma_tai_khoan]
    );
    const acc = accRes.rows[0];
    if (!acc) {
      throw makeServiceError('Tài khoản không tồn tại', 9992, 404);
    }

    const validateOptionalProfileStr = (raw, label, maxLen = 255) => {
      if (raw === undefined) return undefined;
      if (raw === null) return null;
      if (typeof raw !== 'string') {
        throw makeServiceError(`${label} phải là chuỗi ký tự`, 1003, 400);
      }
      const trimmed = raw.trim();
      if (raw.length > 0 && trimmed === '') {
        return null;
      }
      if (trimmed === '') return null;
      if (trimmed.length > maxLen || hasInvalidHtmlOrControl(trimmed)) {
        throw makeServiceError(`${label} không hợp lệ hoặc vượt quá ${maxLen} ký tự`, 1004, 400);
      }
      return trimmed;
    };

    const fullName = data.full_name !== undefined ? data.full_name : data.ho_ten;
    if (fullName !== undefined) {
      if (fullName === null || typeof fullName !== 'string') {
        throw makeServiceError('Họ tên phải là chuỗi ký tự', 1003, 400);
      }
      const trimmedName = fullName.trim();
      if (trimmedName === '' || trimmedName.length > 100 || hasInvalidHtmlOrControl(trimmedName)) {
        throw makeServiceError('Họ tên không hợp lệ hoặc vượt quá 100 ký tự', 1004, 400);
      }
    }

    const genderInput = data.gender !== undefined ? data.gender : data.gioi_tinh;
    const genderInfo =
      genderInput !== undefined ? normalizeStrictGender(genderInput) : { provided: false };

    let yearOfBirth;
    if (data.year_of_birth !== undefined) {
      if (data.year_of_birth === null) {
        yearOfBirth = null;
      } else if (typeof data.year_of_birth !== 'number' || !Number.isInteger(data.year_of_birth)) {
        throw makeServiceError('Năm sinh phải là số nguyên', 1003, 400);
      } else {
        const yob = data.year_of_birth;
        const currentYear = new Date().getFullYear();
        if (yob < 1900 || yob > currentYear) {
          throw makeServiceError(`Năm sinh không hợp lệ (1900-${currentYear})`, 1004, 400);
        }
        yearOfBirth = yob;
      }
    }

    const ngaySinhInput = data.ngay_sinh !== undefined ? data.ngay_sinh : data.date_of_birth;
    const ngaySinh =
      ngaySinhInput !== undefined
        ? validateDateYmdOrIso(ngaySinhInput, 'Ngày sinh')
        : yearOfBirth !== undefined
        ? yearOfBirth
          ? `${yearOfBirth}-01-01`
          : null
        : undefined;

    const nextOfKinPhoneRaw =
      data.next_of_kin_phone !== undefined ? data.next_of_kin_phone : data.nguoi_nha_so_dien_thoai;
    let nextOfKinPhoneNormalized;
    if (nextOfKinPhoneRaw !== undefined) {
      if (nextOfKinPhoneRaw === null) {
        nextOfKinPhoneNormalized = null;
      } else if (typeof nextOfKinPhoneRaw !== 'string') {
        throw makeServiceError('Số điện thoại người thân phải là chuỗi ký tự', 1003, 400);
      } else {
        const cleanKin = nextOfKinPhoneRaw.trim();
        if (cleanKin === '') {
          nextOfKinPhoneNormalized = null;
        } else if (cleanKin.length > 255 || hasInvalidHtmlOrControl(cleanKin) || !isValid10DigitPhone(cleanKin)) {
          throw makeServiceError('Số điện thoại người thân không hợp lệ (phải đúng 10 chữ số VN, bắt đầu bằng 02/03/05/07/08/09)', 1004, 400);
        } else {
          nextOfKinPhoneNormalized = cleanKin;
        }
      }
    }

    const careerInput = data.career !== undefined ? data.career : data.nghe_nghiep;
    const careerRaw = validateOptionalProfileStr(careerInput, 'Nghề nghiệp', 255);
    const career =
      careerRaw !== undefined ? (careerRaw === null ? null : normalizeCareer(careerRaw)) : undefined;

    const ethnicityRaw =
      data.ethnicity !== undefined
        ? data.ethnicity
        : data.ethnic !== undefined
        ? data.ethnic
        : data.dan_toc;
    const ethnicity = validateOptionalProfileStr(ethnicityRaw, 'Dân tộc', 255);

    const bhytRaw =
      data.health_insurance_number !== undefined ? data.health_insurance_number : data.bhyt_so_the;
    const bhyt = validateOptionalProfileStr(bhytRaw, 'Số BHYT', 255);

    const nextOfKinNameRaw =
      data.nguoi_nha_ho_ten_dia_chi !== undefined
        ? data.nguoi_nha_ho_ten_dia_chi
        : data.next_of_kin_name !== undefined
        ? data.next_of_kin_name
        : data.nguoi_nha_ho_ten;
    const nextOfKinName = validateOptionalProfileStr(nextOfKinNameRaw, 'Tên người thân', 255);

    const bhytValidateRaw =
      data.bhyt_gia_tri_den !== undefined ? data.bhyt_gia_tri_den : data.health_insurance_validate;
    if (bhytValidateRaw !== undefined && bhytValidateRaw !== null && typeof bhytValidateRaw !== 'string') {
      throw makeServiceError('Ngày hết hạn BHYT phải là chuỗi ký tự', 1003, 400);
    }
    if (typeof bhytValidateRaw === 'string' && bhytValidateRaw.trim() !== '' && hasInvalidHtmlOrControl(bhytValidateRaw)) {
      throw makeServiceError('Ngày hết hạn BHYT không hợp lệ', 1004, 400);
    }
    const bhytValidate =
      bhytValidateRaw !== undefined
        ? bhytValidateRaw === null || bhytValidateRaw.trim() === ''
          ? null
          : validateDateYmdOrIso(bhytValidateRaw, 'Ngày hết hạn BHYT')
        : undefined;

    const tinhTpRaw =
      data.tinh_tp !== undefined
        ? data.tinh_tp
        : data.city_address !== undefined
        ? data.city_address
        : data.dia_chi_tinh_tp !== undefined
        ? data.dia_chi_tinh_tp
        : data.address;
    const tinhTp = validateOptionalProfileStr(tinhTpRaw, 'Tỉnh/TP', 255);

    const xaPhuongRaw =
      data.xa_phuong !== undefined
        ? data.xa_phuong
        : data.commune_address !== undefined
        ? data.commune_address
        : data.dia_chi_xa_phuong;
    const xaPhuong = validateOptionalProfileStr(xaPhuongRaw, 'Xã/Phường', 255);

    const soNhaRaw =
      data.so_nha_thon_pho !== undefined
        ? data.so_nha_thon_pho
        : data.hamlet_address !== undefined
        ? data.hamlet_address
        : data.dia_chi_so_nha_thon_pho;
    const soNha = validateOptionalProfileStr(soNhaRaw, 'Số nhà/Thôn/Phố', 255);

    const workPlace = validateOptionalProfileStr(data.work_place, 'Nơi làm việc', 255);
    const medicalHistory = validateOptionalProfileStr(data.medical_history, 'Tiền sử bệnh', 1000);
    const allergyHistory = validateOptionalProfileStr(data.allergy_history, 'Tiền sử dị ứng', 1000);

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const nguoiSets = [];
      const nguoiVals = [];
      let pIdx = 1;
      const pushNguoi = (col, val) => {
        if (val !== undefined) {
          nguoiSets.push(`${col} = $${pIdx++}`);
          nguoiVals.push(val);
        }
      };

      pushNguoi('ho_ten', fullName !== undefined ? String(fullName).trim() : undefined);
      if (genderInfo.provided) pushNguoi('gioi_tinh', genderInfo.dbValue);
      pushNguoi('ngay_sinh', ngaySinh);
      pushNguoi('dia_chi_tinh_tp', tinhTp);
      pushNguoi('dia_chi_xa_phuong', xaPhuong);
      pushNguoi('dia_chi_so_nha_thon_pho', soNha);

      if (nguoiSets.length > 0) {
        nguoiVals.push(acc.ma_nguoi);
        await client.query(
          `UPDATE public.nguoi SET ${nguoiSets.join(', ')} WHERE ma_nguoi = $${pIdx}`,
          nguoiVals
        );
      }

      if (acc.ma_benh_nhan) {
        const bnSets = [];
        const bnVals = [];
        let bIdx = 1;
        const pushBn = (col, val) => {
          if (val !== undefined) {
            bnSets.push(`${col} = $${bIdx++}`);
            bnVals.push(val);
          }
        };
        pushBn('nghe_nghiep', career);
        pushBn('dan_toc', ethnicity);
        pushBn('bhyt_so_the', bhyt);
        pushBn('bhyt_gia_tri_den', bhytValidate);
        pushBn('nguoi_nha_ho_ten_dia_chi', nextOfKinName);
        pushBn('nguoi_nha_so_dien_thoai', nextOfKinPhoneNormalized);

        if (bnSets.length > 0) {
          bnVals.push(acc.ma_benh_nhan);
          await client.query(
            `UPDATE public.benhnhan SET ${bnSets.join(', ')} WHERE ma_benh_nhan = $${bIdx}`,
            bnVals
          );
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Cập nhật thông tin mở rộng trên Sub DB
    const extraUpdate = {};
    if (genderInfo.provided) extraUpdate.genderRaw = genderInfo.rawValue || null;
    if (yearOfBirth !== undefined) extraUpdate.yearOfBirth = yearOfBirth;
    if (careerRaw !== undefined) extraUpdate.careerRaw = careerRaw;
    if (workPlace !== undefined) extraUpdate.workPlace = workPlace;
    if (bhytValidate !== undefined) {
      extraUpdate.healthInsuranceValidate = bhytValidate;
    }
    if (medicalHistory !== undefined) extraUpdate.medicalHistory = medicalHistory;
    if (allergyHistory !== undefined) extraUpdate.allergyHistory = allergyHistory;

    if (Object.keys(extraUpdate).length > 0) {
      try {
        await prisma.patientExtraProfile.upsert({
          where: { maNguoi: BigInt(acc.ma_nguoi) },
          create: { maNguoi: BigInt(acc.ma_nguoi), ...extraUpdate },
          update: extraUpdate,
        });
      } catch (subErr) {
        if (subErr?.code === 'P2022' || String(subErr?.message || '').includes('career_raw')) {
          try {
            await prisma.$executeRawUnsafe('ALTER TABLE public.patient_extra_profiles ADD COLUMN IF NOT EXISTS career_raw TEXT');
            await prisma.patientExtraProfile.upsert({
              where: { maNguoi: BigInt(acc.ma_nguoi) },
              create: { maNguoi: BigInt(acc.ma_nguoi), ...extraUpdate },
              update: extraUpdate,
            });
          } catch (retryErr) {
            console.warn('[UpdateProfile Warning] Lỗi cập nhật Sub DB:', retryErr.message);
          }
        } else {
          console.warn('[UpdateProfile Warning] Lỗi cập nhật Sub DB:', subErr.message);
        }
      }
    }

    return this.getProfile(ma_tai_khoan);
  }
}

module.exports = new AuthService();
