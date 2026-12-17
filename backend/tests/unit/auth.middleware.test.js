const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createMockRes, createMockNext, stubProp, restoreAllStubs } = require('./_testHelpers');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const { authenticate, authorize } = require('../../src/middlewares/auth.middleware');

const SECRET = process.env.JWT_SECRET || 'mayday_super_secret_jwt_key_2026';

describe('middlewares/auth.middleware.js', () => {
  afterEach(() => {
    restoreAllStubs();
  });

  it('authenticate rejects missing or malformed Authorization header with 401 / 9998', async () => {
    const res1 = createMockRes();
    await authenticate({ headers: {} }, res1, createMockNext());
    assert.equal(res1.statusCode, 401);
    assert.equal(res1.body.code, '9998');

    const res2 = createMockRes();
    await authenticate({ headers: { authorization: 'Basic abc' } }, res2, createMockNext());
    assert.equal(res2.statusCode, 401);
    assert.equal(res2.body.code, '9998');
  });

  it('authenticate rejects refresh tokens and invalid/expired JWTs', async () => {
    const refreshTok = jwt.sign({ ma_tai_khoan: 1, token_type: 'refresh' }, SECRET);
    const resRefresh = createMockRes();
    await authenticate({ headers: { authorization: `Bearer ${refreshTok}` } }, resRefresh, createMockNext());
    assert.equal(resRefresh.statusCode, 401);
    assert.equal(resRefresh.body.code, '9998');

    const resBad = createMockRes();
    await authenticate({ headers: { authorization: 'Bearer invalid.jwt.token' } }, resBad, createMockNext());
    assert.equal(resBad.statusCode, 401);
    assert.equal(resBad.body.code, '9998');
  });

  it('authenticate rejects blacklisted tokens and tokens issued before password reset', async () => {
    const token = jwt.sign({ ma_tai_khoan: 10, vai_tro: 'benh_nhan', iat_ms: 1000 }, SECRET);
    stubProp(prisma.tokenBlacklist, 'findMany', async () => [{ token }]);
    mock.method(db, 'query', async () => ({
      rows: [{ ma_tai_khoan: 10, trang_thai_hoat_dong: true, ten_dang_nhap: '0911111111' }],
    }));

    const resBlack = createMockRes();
    await authenticate({ headers: { authorization: `Bearer ${token}` } }, resBlack, createMockNext());
    assert.equal(resBlack.statusCode, 401);
    assert.equal(resBlack.body.code, '9998');

    restoreAllStubs();
    stubProp(prisma.tokenBlacklist, 'findMany', async () => [
      { token: 'RESET_ALL_10', thoiDiemHetHan: new Date(5000) },
    ]);
    mock.method(db, 'query', async () => ({
      rows: [{ ma_tai_khoan: 10, trang_thai_hoat_dong: true, ten_dang_nhap: '0911111111' }],
    }));

    const resReset = createMockRes();
    await authenticate({ headers: { authorization: `Bearer ${token}` } }, resReset, createMockNext());
    assert.equal(resReset.statusCode, 401);
    assert.equal(resReset.body.code, '9998');
  });

  it('authenticate rejects disabled or soft-deleted accounts and accepts active users', async () => {
    const token = jwt.sign({ ma_tai_khoan: 12, ma_nguoi: 20, vai_tro: 'benh_nhan' }, SECRET);

    stubProp(prisma.tokenBlacklist, 'findMany', async () => []);
    mock.method(db, 'query', async () => ({
      rows: [{ ma_tai_khoan: 12, trang_thai_hoat_dong: false, ten_dang_nhap: '0922222222', so_dien_thoai: '0922222222' }],
    }));
    stubProp(prisma.testSubConnection, 'findFirst', async () => null);

    const resDisabled = createMockRes();
    await authenticate({ headers: { authorization: `Bearer ${token}` } }, resDisabled, createMockNext());
    assert.equal(resDisabled.statusCode, 403);
    assert.equal(resDisabled.body.code, '1009');

    restoreAllStubs();
    stubProp(prisma.tokenBlacklist, 'findMany', async () => []);
    mock.method(db, 'query', async () => ({
      rows: [{ ma_tai_khoan: 12, trang_thai_hoat_dong: true, ten_dang_nhap: '0922222222' }],
    }));

    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = createMockNext();
    await authenticate(req, createMockRes(), next);
    assert.equal(next.calls.length, 1);
    assert.equal(req.user.ma_tai_khoan, 12);
    assert.equal(req.token, token);
  });

  it('authorize enforces RBAC roles case-insensitively', () => {
    const mw = authorize(['admin', 'bac_si']);

    const resNoUser = createMockRes();
    mw({}, resNoUser, createMockNext());
    assert.equal(resNoUser.statusCode, 401);
    assert.equal(resNoUser.body.code, '9998');

    const resForbidden = createMockRes();
    mw({ user: { vai_tro: 'benh_nhan' } }, resForbidden, createMockNext());
    assert.equal(resForbidden.statusCode, 403);
    assert.equal(resForbidden.body.code, '1009');

    const nextOk = createMockNext();
    mw({ user: { vai_tro: 'BAC_SI' } }, createMockRes(), nextOk);
    assert.equal(nextOk.calls.length, 1);
  });
});
