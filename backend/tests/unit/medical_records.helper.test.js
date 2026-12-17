const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { stubProp, restoreAllStubs } = require('./_testHelpers');
const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const {
  VALID_RECORD_STATUSES,
  createBusinessError,
  parsePositiveRecordId,
  assertRecordOwnership,
  findPatientIdInMainDb,
  extractCreatedAt,
  extractInstructions,
  resolveFallbackTemplate,
  fetchMetaMapByRecordIds,
  upsertMedicalRecordAnswers,
} = require('../../src/modules/medical_records/medical_records.helper');

describe('modules/medical_records/medical_records.helper.js', () => {
  afterEach(() => restoreAllStubs());

  it('VALID_RECORD_STATUSES contains all 5 workflow states', () => {
    assert.deepEqual(VALID_RECORD_STATUSES, ['draft', 'pending', 'in_progress', 'completed', 'cancelled']);
  });

  it('parsePositiveRecordId parses valid positive INT4 and rejects invalid inputs', () => {
    assert.equal(parsePositiveRecordId('114'), 114);
    assert.throws(() => parsePositiveRecordId('0'), { code: 2003, statusCode: 400 });
    assert.throws(() => parsePositiveRecordId('abc'), { code: 2003, statusCode: 400 });
    assert.throws(() => parsePositiveRecordId('9999999999'), { code: 2003, statusCode: 400 });
  });

  it('assertRecordOwnership blocks other patients but allows owner or doctor', () => {
    assert.doesNotThrow(() => assertRecordOwnership(10, { vai_tro: 'benh_nhan', ma_nguoi: 10 }));
    assert.doesNotThrow(() => assertRecordOwnership(10, { vai_tro: 'bac_si', ma_nguoi: 99 }));
    assert.throws(() => assertRecordOwnership(10, { vai_tro: 'benh_nhan', ma_nguoi: 20 }), {
      code: 3102,
      statusCode: 403,
    });
  });

  it('extractCreatedAt, extractInstructions, resolveFallbackTemplate, and createBusinessError work', () => {
    const err = createBusinessError('Not found', 4001, 404);
    assert.equal(err.code, 4001);
    assert.equal(err.statusCode, 404);

    assert.equal(
      extractCreatedAt({ thoi_diem_kham_lan_dau: '2026-12-12T10:00:00Z' }, null),
      '2026-12-12T10:00:00.000Z'
    );
    assert.equal(
      extractInstructions({ chan_doan_ban_dau_phong_kham: 'Default' }, { doctor_conclusion: 'Kết luận BS' }),
      'Kết luận BS'
    );
    assert.equal(resolveFallbackTemplate('CAP'), 'TMPL_URTICARIA_ACUTE');
    assert.equal(resolveFallbackTemplate('MAN'), 'TMPL_URTICARIA_CHRONIC_INIT');
  });

  it('findPatientIdInMainDb queries Main DB and throws 404 when absent', async () => {
    mock.method(db, 'query', async () => ({ rows: [{ ma_benh_nhan: 357 }] }));
    assert.equal(await findPatientIdInMainDb(357), 357);

    mock.restoreAll();
    mock.method(db, 'query', async () => ({ rows: [] }));
    await assert.rejects(() => findPatientIdInMainDb(999), { code: 4002, statusCode: 404 });
  });

  it('fetchMetaMapByRecordIds and upsertMedicalRecordAnswers query Sub DB via Prisma', async () => {
    assert.deepEqual(await fetchMetaMapByRecordIds([]), {});
    stubProp(prisma, '$queryRawUnsafe', async () => [
      { ma_ho_so: 114n, doctor_conclusion: 'Mày đay mạn tính' },
    ]);
    const map = await fetchMetaMapByRecordIds([114]);
    assert.equal(map['114'].doctor_conclusion, 'Mày đay mạn tính');

    stubProp(prisma, '$executeRawUnsafe', async () => 1);
    const count = await upsertMedicalRecordAnswers(
      114,
      [{ question_id: 'Q_RED_1', answer_text: 'KHONG', answer_value: false }],
      357
    );
    assert.equal(count, 1);
  });
});
