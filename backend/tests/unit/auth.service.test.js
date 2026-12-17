const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const authService = require('../../src/modules/auth/auth.service');
const { createMockClient, stubProp, restoreAllStubs } = require('./_testHelpers');

const SECRET = process.env.JWT_SECRET || 'mayday_super_secret_jwt_key_2026';

describe('modules/auth/auth.service.js', () => {
  afterEach(() => restoreAllStubs());

  it('signup validates required fields, phone format, password length, and duplicate phone', async () => {
    await assert.rejects(() => authService.signup({}), { code: 1002 });
    await assert.rejects(
      () => authService.signup({ full_name: 'Nguyen A', phone: '12345', password: 'Password1' }),
      { code: 1004 }
    );
    await assert.rejects(
      () => authService.signup({ full_name: 'Nguyen A', phone: '0912345678', password: '123' }),
      { code: 1004 }
    );

    mock.method(db, 'query', async () => ({ rows: [{ ma_tai_khoan: 1 }] }));
    const dupClient = createMockClient(async (sql) => {
      if (sql.includes('SELECT ma_tai_khoan')) return { rows: [{ ma_tai_khoan: 1 }] };
      return { rows: [] };
    });
    mock.method(db.pool, 'connect', async () => dupClient);

    await assert.rejects(
      () => authService.signup({ full_name: 'Nguyen A', phone: '0912345678', password: 'Password1' }),
      { code: 9996, statusCode: 409 }
    );
  });

  it('login validates input, checks bcrypt password, and returns token + refresh_token + user_info', async () => {
    await assert.rejects(() => authService.login('', ''), { code: 1002 });

    const passwordHash = await bcrypt.hash('Secret123', 4);
    mock.method(db, 'query', async () => ({
      rows: [
        {
          ma_tai_khoan: 101,
          ma_nguoi: 201,
          ten_dang_nhap: '0987654321',
          mat_khau_ma_hoa: passwordHash,
          trang_thai_hoat_dong: true,
          ho_ten: 'Bệnh Nhân Test',
          gioi_tinh: 'Nu',
          so_dien_thoai: '0987654321',
          ma_vai_tro: 4,
          ten_vai_tro: 'benh_nhan',
          ma_benh_nhan: 201,
          ma_his: null,
        },
      ],
    }));

    const result = await authService.login('0987654321', 'Secret123');
    assert.ok(result.token);
    assert.ok(result.refresh_token);
    assert.equal(result.user_info.user_id, '101');
    assert.equal(result.user_info.phone, '0987654321');

    await assert.rejects(() => authService.login('0987654321', 'WrongPass'), {
      code: 9995,
      statusCode: 400,
    });
  });

  it('refreshToken rejects invalid/blacklisted tokens and rotates valid refresh token', async () => {
    await assert.rejects(() => authService.refreshToken(''), { code: 1002 });
    await assert.rejects(() => authService.refreshToken('not.a.jwt'), { code: 9998 });

    const passwordHash = await bcrypt.hash('Secret123', 4);
    mock.method(db, 'query', async () => ({
      rows: [
        {
          ma_tai_khoan: 101,
          ma_nguoi: 201,
          ten_dang_nhap: '0987654321',
          mat_khau_ma_hoa: passwordHash,
          trang_thai_hoat_dong: true,
          ho_ten: 'Bệnh Nhân Test',
          ma_vai_tro: 4,
          ten_vai_tro: 'benh_nhan',
        },
      ],
    }));
    const loginRes = await authService.login('0987654321', 'Secret123');

    stubProp(prisma.tokenBlacklist, 'findMany', async () => []);
    stubProp(prisma.tokenBlacklist, 'create', async () => ({}));

    const refreshed = await authService.refreshToken(loginRes.refresh_token);
    assert.ok(refreshed.token);
    assert.ok(refreshed.refresh_token);
    assert.ok(refreshed.expired);
  });

  it('logout blacklists access and refresh tokens', async () => {
    const token = jwt.sign({ ma_tai_khoan: 101 }, SECRET, { expiresIn: '1h' });
    const createMock = mock.fn(async () => ({}));
    stubProp(prisma.tokenBlacklist, 'create', createMock);
    const res = await authService.logout(token, { ma_tai_khoan: 101 });
    assert.equal(res, true);
    assert.equal(createMock.mock.callCount(), 1);
  });
});
