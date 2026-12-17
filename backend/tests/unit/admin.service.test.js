const { describe, it, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { stubProp, restoreAllStubs } = require('./_testHelpers');

const db = require('../../src/config/db');
const prisma = require('../../src/config/prisma');
const adminService = require('../../src/modules/admin/admin.service');
const adminRbacService = require('../../src/modules/admin/adminRbac.service');
const topologyService = require('../../src/modules/admin/topology.service');

describe('modules/admin/* services', () => {
  afterEach(() => restoreAllStubs());

  it('adminService queries branches, clinics, and staff from Main DB', async () => {
    mock.method(db, 'query', async (sql) => {
      if (sql.includes('INSERT INTO public.chinhanh')) {
        return { rows: [{ ma_chi_nhanh: 1, ten_chi_nhanh: 'Cơ sở 1' }] };
      }
      if (sql.includes('FROM public.chinhanh')) {
        return { rows: [{ ma_chi_nhanh: 1, ten_chi_nhanh: 'Cơ sở 1' }] };
      }
      if (sql.includes('FROM public.phongkham')) {
        return { rows: [{ ma_phong_kham: 2, ten_phong_kham: 'Phòng 101' }] };
      }
      if (sql.includes('FROM public.nhanvien')) {
        return { rows: [{ ma_nhan_vien: 5, ho_ten: 'BS Lan' }] };
      }
      return { rows: [] };
    });

    assert.equal((await adminService.getChiNhanhList()).length, 1);
    assert.equal((await adminService.createChiNhanh({ ten_chi_nhanh: 'Cơ sở 1' })).ma_chi_nhanh, 1);
    assert.equal((await adminService.getPhongKhamList(1)).length, 1);
    assert.equal((await adminService.getNhanVienList()).length, 1);
  });

  it('adminRbacService validates createUser, createRole, createPermission inputs', async () => {
    await assert.rejects(() => adminRbacService.createUser({}), { code: 1002 });
    await assert.rejects(
      () =>
        adminRbacService.createUser({
          full_name: 'Test <script>',
          phone: '0912345678',
          password: 'Password1',
          role_id: 2,
        }),
      { code: 1004 }
    );

    await assert.rejects(() => adminRbacService.createRole({ name: 'admin' }), { code: 9996 });
    await assert.rejects(() => adminRbacService.createPermission({ name: 'bad permission!' }), {
      code: 1004,
    });
  });

  it('adminRbacService.listRoles & listUsers return formatted records', async () => {
    stubProp(prisma.testSubConnection, 'findMany', async () => []);
    stubProp(prisma.roleMeta, 'findMany', async () => []);
    mock.method(db, 'query', async (sql) => {
      if (sql.includes('FROM public.vaitro')) {
        return { rows: [{ ma_vai_tro: 1, ten_vai_tro: 'admin', mo_ta_vai_tro: 'Quản trị' }] };
      }
      if (sql.includes('COUNT(*)::int AS total')) {
        return { rows: [{ total: 1 }] };
      }
      if (sql.includes('FROM public.taikhoan tk')) {
        return {
          rows: [
            {
              ma_tai_khoan: 1,
              ma_nguoi: 10,
              ten_dang_nhap: '0987987654',
              trang_thai_hoat_dong: true,
              ho_ten: 'BN Final',
              so_dien_thoai: '0987987654',
              ma_vai_tro: 4,
              ten_vai_tro: 'benh_nhan',
            },
          ],
        };
      }
      return { rows: [] };
    });

    const roles = await adminRbacService.listRoles();
    assert.equal(roles.length, 1);
    assert.equal(roles[0].name, 'admin');

    const usersRes = await adminRbacService.listUsers({ page: 1, limit: 10 });
    assert.equal(usersRes.data.length, 1);
    assert.equal(usersRes.data[0].phone, '0987987654');
    assert.equal(usersRes.total, 1);
  });

  it('topologyService validates IDs and lists branches', async () => {
    await assert.rejects(() => topologyService.getBranchById('abc'), { code: 1003 });

    stubProp(prisma.branchMeta, 'findMany', async () => []);
    mock.method(db, 'query', async () => ({
      rows: [
        {
          ma_chi_nhanh: 1,
          ten_chi_nhanh: 'Bệnh viện Da liễu TW',
          dia_chi: '15A Phương Mai',
          so_dien_thoai: '02438522661',
          trang_thai: true,
        },
      ],
    }));

    const branches = await topologyService.listBranches();
    assert.equal(branches.length, 1);
    assert.equal(branches[0].name, 'Bệnh viện Da liễu TW');
  });
});
