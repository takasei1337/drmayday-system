const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { stubProp, restoreAllStubs } = require('./_testHelpers');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const clinicalService = require('../../src/modules/clinical/clinical.service');
const uas701Service = require('../../src/modules/clinical/uas701.service');
const uas702Service = require('../../src/modules/clinical/uas702.service');
const uas704Service = require('../../src/modules/clinical/uas704.service');

describe('modules/clinical/* services', () => {
  afterEach(() => restoreAllStubs());

  it('clinicalService.getThuocList & getChuKyUAS7 query Main DB', async () => {
    mock.method(db, 'query', async (sql) => {
      if (sql.includes('FROM public.thuoc')) {
        return { rows: [{ ma_thuoc: 1, ten_thuoc: 'Fexofenadine 180mg' }] };
      }
      if (sql.includes('FROM public.chukyuas7')) {
        return { rows: [{ ma_chu_ky: 10, trang_thai_chu_ky: 'DANG_THEO_DOI' }] };
      }
      return { rows: [] };
    });

    const drugs = await clinicalService.getThuocList();
    assert.equal(drugs.length, 1);
    assert.equal(drugs[0].ten_thuoc, 'Fexofenadine 180mg');

    const cycles = await clinicalService.getChuKyUAS7(357);
    assert.ok(cycles);
  });

  it('uas701Service.checkEligibility returns eligible true only for active chronic record', async () => {
    mock.method(db, 'query', async () => ({
      rows: [{ ma_ho_so: 114, loai_benh_an: 'MAN', trang_thai_ho_so: 'DANG_KHAM' }],
    }));
    const ok = await uas701Service.checkEligibility({ ma_nguoi: 357 });
    assert.equal(ok.eligible, 'true');
    assert.equal(ok.medical_record_id, '114');

    mock.restoreAll();
    mock.method(db, 'query', async () => ({ rows: [] }));
    const notOk = await uas701Service.checkEligibility({ ma_nguoi: 357 });
    assert.equal(notOk.eligible, 'false');
  });

  it('uas702Service.createUas7Score validates HSS/ISS range (0..3) and date', async () => {
    await assert.rejects(
      () =>
        uas702Service.createUas7Score(
          { medical_record_id: 114, score_date: '2026-12-14', hss7: 5, iss7: 1 },
          { ma_nguoi: 357 }
        ),
      { code: 5004, statusCode: 400 }
    );

    await assert.rejects(
      () =>
        uas702Service.createUas7Score(
          { medical_record_id: 114, score_date: '14-12-2026', hss7: 2, iss7: 2 },
          { ma_nguoi: 357 }
        ),
      { code: 2003, statusCode: 400 }
    );
  });

  it('uas704Service.getPatientUas7History enforces patient ownership and merges Main/Sub DB scores', async () => {
    await assert.rejects(
      () => uas704Service.getPatientUas7History('999', { vai_tro: 'benh_nhan', ma_nguoi: 357 }),
      { code: 3106, statusCode: 403 }
    );

    mock.method(db, 'query', async (sql) => {
      if (sql.includes('FROM public.benhnhan')) return { rows: [{ ma_benh_nhan: 357 }] };
      if (sql.includes('FROM public.nhatkyuashangngay')) {
        return {
          rows: [
            {
              ma_nhat_ky_uas: 1,
              ma_benh_nhan: 357,
              ma_ho_so_man: 114,
              ngay_cham_diem: '2026-12-12',
              diem_san_phu_hss: 2,
              diem_ngua_iss: 2,
              diem_uas_ngay: 4,
            },
          ],
        };
      }
      return { rows: [] };
    });
    stubProp(prisma, '$queryRawUnsafe', async () => []);

    const history = await uas704Service.getPatientUas7History('357', {
      vai_tro: 'benh_nhan',
      ma_nguoi: 357,
    });
    assert.equal(history.length, 1);
    assert.equal(history[0].daily_score, '4');
    assert.equal(history[0].hss7, '2');
    assert.equal(history[0].iss7, '2');
  });
});
