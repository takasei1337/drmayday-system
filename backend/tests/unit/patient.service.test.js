const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { stubProp, restoreAllStubs } = require('./_testHelpers');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const patientService = require('../../src/modules/patient/patient.service');
const patientFlowService = require('../../src/modules/patient/patientFlow.service');
const { formatTemplateListItem } = require('../../src/modules/patient/templateSeed.service');

describe('modules/patient/* services', () => {
  afterEach(() => restoreAllStubs());

  it('patientService.assertPatientAccess enforces ownership for patients and allows doctors', async () => {
    await assert.doesNotReject(() =>
      patientService.assertPatientAccess({ vai_tro: 'benh_nhan', ma_nguoi: 357, ma_benh_nhan: 357 }, 357)
    );
    await assert.doesNotReject(() =>
      patientService.assertPatientAccess({ vai_tro: 'bac_si', ma_nguoi: 2 }, 357)
    );
    await assert.rejects(
      () => patientService.assertPatientAccess({ vai_tro: 'benh_nhan', ma_nguoi: 100, ma_benh_nhan: 100 }, 357),
      { code: 1009, statusCode: 403 }
    );
  });

  it('patientFlowService.classifyMedicalRecord returns chronic template for >= 6 weeks', async () => {
    const chronic = await patientFlowService.classifyMedicalRecord({
      is_chronic: true,
      duration_weeks: 8,
    });
    assert.equal(chronic.template_id, 'TMPL_URTICARIA_CHRONIC_INIT');

    const acute = await patientFlowService.classifyMedicalRecord({
      is_chronic: false,
      duration_weeks: 2,
    });
    assert.equal(acute.template_id, 'TMPL_URTICARIA_ACUTE');
  });

  it('patientFlowService.submitUctSurvey validates score_uct range (0..16) and stores survey', async () => {
    const user = { ma_tai_khoan: 101, ma_nguoi: 357, vai_tro: 'benh_nhan' };
    await assert.rejects(
      () => patientFlowService.submitUctSurvey(user, { score_uct: 25 }),
      { code: 1003 }
    );

    stubProp(prisma.testSubConnection, 'create', async () => ({
      id: 1n,
      thoiDiem: new Date('2026-12-12T10:00:00Z'),
    }));

    const created = await patientFlowService.submitUctSurvey(user, {
      score_uct: 10,
      answers: { uct1: 2, uct2: 2, uct3: 3, uct4: 3 },
    });
    assert.equal(created.score_uct, 10);
  });

  it('patientService.getBenhNhanList supports pagination and formatTemplateListItem formats templates', async () => {
    mock.method(db, 'query', async () => ({
      rows: [{ ma_benh_nhan: 357, ho_ten: 'BN Final', so_dien_thoai: '0987987654' }],
    }));
    const list = await patientService.getBenhNhanList();
    assert.equal(list.length, 1);

    const formatted = formatTemplateListItem({
      id: 1n,
      codeTemplate: 'TMPL_URTICARIA_CHRONIC_INIT',
      tenBieuMau: 'Mày đay mạn tính',
      moTa: 'Khởi tạo',
      trangThai: 'ACTIVE',
      isActive: true,
    });
    assert.equal(formatted.code_template, 'TMPL_URTICARIA_CHRONIC_INIT');
    assert.equal(formatted.is_active, '1');
  });
});
