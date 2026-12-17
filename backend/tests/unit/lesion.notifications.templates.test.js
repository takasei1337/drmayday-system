const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { stubProp, restoreAllStubs } = require('./_testHelpers');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const lesionService = require('../../src/modules/lesion/lesion.service');
const notificationsService = require('../../src/modules/notifications/notifications.service');
const templatesService = require('../../src/modules/templates/templates.service');

describe('modules/lesion, notifications, templates services', () => {
  afterEach(() => restoreAllStubs());

  it('lesionService.getViTriTonThuongList returns body lesion locations', async () => {
    mock.method(db, 'query', async () => ({
      rows: [{ ma_vi_tri: 1, ten_vi_tri: 'Cánh tay trái' }],
    }));
    const res = await lesionService.getViTriTonThuongList();
    assert.equal(res.length, 1);
    assert.equal(res[0].ten_vi_tri, 'Cánh tay trái');
  });

  it('notificationsService.createNotification & markAllAsRead operate via Prisma', async () => {
    mock.method(db, 'query', async () => ({ rows: [{ ma_tai_khoan: 357 }] }));
    stubProp(prisma.notification, 'create', async ({ data }) => ({
      id: 99n,
      maTaiKhoan: data.maTaiKhoan,
      title: data.title,
      message: data.message,
      type: data.type,
      isRead: false,
      createdAt: new Date('2026-12-12T08:00:00Z'),
    }));

    const notif = await notificationsService.createNotification(
      { ma_tai_khoan: 2, vai_tro: 'bac_si' },
      {
        user_id: 357,
        title: 'Có đơn thuốc mới',
        message: 'Bác sĩ đã kê đơn',
        type: 'prescription',
      }
    );
    assert.equal(notif.title, 'Có đơn thuốc mới');
    assert.equal(notif.type, 'PRESCRIPTION');

    stubProp(prisma.notification, 'updateMany', async () => ({ count: 3 }));
    const marked = await notificationsService.markAllAsRead({ ma_tai_khoan: 357 });
    assert.equal(marked.updated_count, 3);
  });

  it('templatesService.listTemplates formats active clinical form templates', async () => {
    stubProp(prisma, '$queryRawUnsafe', async () => [
      {
        id: 1n,
        code_template: 'UAS7',
        ten_bieu_mau: 'Thang điểm UAS7',
        mo_ta: 'Theo dõi mày đay',
        trang_thai: 'ACTIVE',
        is_active: true,
        sections_count: 2n,
        questions_count: 2n,
      },
    ]);

    const res = await templatesService.listTemplates({});
    const items = Array.isArray(res) ? res : res.items || [];
    assert.ok(items.length >= 1);
  });
});
