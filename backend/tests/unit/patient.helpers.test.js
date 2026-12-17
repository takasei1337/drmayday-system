const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const {
  createAppError,
  isValidVNPhone,
  isValid10DigitPhone,
  normalizeDbGender,
  normalizeCareer,
  getUserRoleLower,
  isStaffRole,
  isDoctorOrAdmin,
  isPatientRole,
  toNumber,
  resolvePatientIdForUser,
  parsePositiveIntId,
  validateDateYmdOrIso,
  parseValidDateTime,
  decodeMulterFilename,
} = require('../../src/modules/patient/patient.helpers');

describe('modules/patient/patient.helpers.js', () => {
  afterEach(() => mock.restoreAll());

  it('createAppError resolves merged code and statusCode', () => {
    const err = createAppError('Invalid param', 2003, 400);
    assert.equal(err.message, 'Invalid param');
    assert.equal(err.code, 1004);
    assert.equal(err.statusCode, 400);
  });

  it('isValidVNPhone and isValid10DigitPhone validate Vietnamese mobile numbers', () => {
    assert.equal(isValidVNPhone('0912345678'), true);
    assert.equal(isValidVNPhone('0387654321'), true);
    assert.equal(isValidVNPhone('0241234567'), false);
    assert.equal(isValidVNPhone('12345'), false);
    assert.equal(isValid10DigitPhone('0241234567'), true);
    assert.equal(isValid10DigitPhone(null), false);
  });

  it('parsePositiveIntId validates positive 32-bit integers', () => {
    assert.equal(parsePositiveIntId('42', 'ID'), 42);
    assert.equal(parsePositiveIntId(7, 'ID'), 7);
    assert.throws(() => parsePositiveIntId(null, 'ID'), { code: 1002 });
    assert.throws(() => parsePositiveIntId('abc', 'ID'), { code: 1003 });
    assert.throws(() => parsePositiveIntId(true, 'ID'), { code: 1003 });
    assert.throws(() => parsePositiveIntId('-5', 'ID'), { code: 1004 });
    assert.throws(() => parsePositiveIntId('9999999999', 'ID'), { code: 1004 });
  });

  it('validateDateYmdOrIso and parseValidDateTime validate calendar dates', () => {
    assert.equal(validateDateYmdOrIso(null), null);
    assert.equal(validateDateYmdOrIso('2026-12-14'), '2026-12-14');
    assert.equal(validateDateYmdOrIso('2026-12-14T10:30:00Z'), '2026-12-14');
    assert.throws(() => validateDateYmdOrIso(12345), { code: 1003 });
    assert.throws(() => validateDateYmdOrIso('14-12-2026'), { code: 1004 });
    assert.throws(() => validateDateYmdOrIso('2026-02-30'), { code: 1004 });

    assert.equal(parseValidDateTime(undefined), undefined);
    assert.equal(parseValidDateTime(''), null);
    assert.ok(parseValidDateTime('2026-12-14T08:00:00Z') instanceof Date);
    assert.throws(() => parseValidDateTime(123), { code: 1003 });
  });

  it('normalizeDbGender and normalizeCareer map inputs to Main DB constraints', () => {
    assert.deepEqual(normalizeDbGender(undefined), { provided: false, dbValue: undefined, rawValue: undefined });
    assert.deepEqual(normalizeDbGender('male'), { provided: true, dbValue: 'Nam', rawValue: 'male' });
    assert.deepEqual(normalizeDbGender('Nữ'), { provided: true, dbValue: 'Nu', rawValue: 'Nữ' });
    assert.deepEqual(normalizeDbGender('other'), { provided: true, dbValue: null, rawValue: 'other' });
    assert.throws(() => normalizeDbGender('unknown'), { code: 1004 });

    assert.equal(normalizeCareer('Công nhân'), 'Cong nhan');
    assert.equal(normalizeCareer('Học sinh - Sinh viên'), 'Hoc sinh - Sinh vien');
    assert.equal(normalizeCareer('Nhân viên văn phòng'), 'Khac');
    assert.equal(normalizeCareer(''), null);
  });

  it('role helpers and toNumber behave accurately', () => {
    assert.equal(getUserRoleLower({ vai_tro: ' BAC_SI ' }), 'bac_si');
    assert.equal(isStaffRole({ vai_tro: 'dieu_duong' }), true);
    assert.equal(isStaffRole({ vai_tro: 'benh_nhan' }), false);
    assert.equal(isDoctorOrAdmin({ role_name: 'admin' }), true);
    assert.equal(isPatientRole({ vai_tro: 'patient' }), true);
    assert.equal(toNumber('12.5'), 12.5);
    assert.equal(toNumber(null), null);
    assert.equal(toNumber('abc'), null);
  });

  it('decodeMulterFilename and resolvePatientIdForUser work as expected', async () => {
    assert.equal(decodeMulterFilename('anh_benh_an.png'), 'anh_benh_an.png');
    assert.equal(await resolvePatientIdForUser({ query: async () => ({ rows: [] }) }, { ma_benh_nhan: 9 }), 9);
    const mockDb = { query: mock.fn(async () => ({ rows: [{ ma_benh_nhan: 55 }] })) };
    assert.equal(await resolvePatientIdForUser(mockDb, { ma_nguoi: 55 }), 55);
  });
});
