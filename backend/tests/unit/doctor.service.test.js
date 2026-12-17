const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { createMockRes, createMockNext, createMockClient, stubProp, restoreAllStubs } = require('./_testHelpers');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const docpat01 = require('../../src/modules/doctor/docpat01.service');
const docpat02 = require('../../src/modules/doctor/docpat02.service');
const doctorFlow = require('../../src/modules/doctor/doctorFlow.controller');

describe('modules/doctor/* services & controller', () => {
  afterEach(() => restoreAllStubs());

  it('docpat01.searchPatients returns matching patients from Main DB', async () => {
    mock.method(db, 'query', async () => ({
      rows: [
        {
          ma_benh_nhan: 357,
          ho_ten: 'Bệnh Nhân Final Demo IT4409',
          so_dien_thoai: '0987987654',
          gioi_tinh: 'Nu',
          ngay_sinh: '1995-01-01',
          ma_his: null,
          bhyt_so_the: null,
        },
      ],
    }));

    const res = await docpat01.searchPatients('0987987654');
    const rows = Array.isArray(res) ? res : res?.items || res?.patients || res?.data || [];
    assert.equal(rows.length, 1);
  });

  it('docpat02.createPatient validates required fields and rejects duplicate phone', async () => {
    await assert.rejects(() => docpat02.createPatient({}), { code: 2001 });

    mock.method(db, 'query', async () => ({ rows: [{ ma_tai_khoan: 1 }] }));
    const client = createMockClient(async (sql) => {
      if (sql.includes('SELECT ma_tai_khoan')) return { rows: [{ ma_tai_khoan: 1 }] };
      return { rows: [] };
    });
    mock.method(db.pool, 'connect', async () => client);

    await assert.rejects(
      () =>
        docpat02.createPatient({
          full_name: 'Nguyen Van A',
          phone: '0912345678',
          password: 'Password1',
        }),
      { code: 3006, statusCode: 400 }
    );
  });

  it('doctorFlow.getQueue merges Main DB records with Sub DB meta and UAS7 totals', async () => {
    mock.method(db, 'query', async (sql) => {
      if (sql.includes('FROM public.hosobenhan')) {
        return {
          rows: [
            {
              ma_ho_so: 114,
              ma_benh_nhan: 357,
              loai_benh_an: 'MAN',
              trang_thai_hoat_so: 'DANG_KHAM',
              trang_thai_ho_so: 'DANG_KHAM',
              ho_ten: 'Bệnh Nhân Final Demo IT4409',
              so_dien_thoai: '0987987654',
            },
          ],
        };
      }
      if (sql.includes('FROM public.nhatkyuas7')) {
        return { rows: [{ ma_ho_so: 114, total: 4 }] };
      }
      return { rows: [] };
    });
    stubProp(prisma, '$queryRawUnsafe', async () => [
      { ma_ho_so: 114n, status: 'in_progress', assigned_doctor_id: 2n, doctor_name: 'BS. Lan' },
    ]);

    const res = createMockRes();
    await doctorFlow.getQueue({ query: { status: 'all' }, user: { ma_nguoi: 2 } }, res, createMockNext());
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.code, '1000');
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].record_code, 'HS-114');
  });
});
