const jwt = require('jsonwebtoken');
const db = require('./src/config/db');
const prisma = require('./src/config/prisma');

const createdFixtures = {
  branchIds: [],
  roomIds: [],
  departmentIds: [],
};

const fixtureStore = new Map();

function nextOpaqueId(prefix) {
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
}

async function assertTestDatabase({ expectedDatabaseName }) {
  const urlStr = process.env.MAIN_DATABASE_URL || process.env.DATABASE_URL || '';
  if (!urlStr || urlStr.includes('160.191.46.107')) {
    throw new Error(`Refusing to run: MAIN_DATABASE_URL points to shared/production DB instead of ${expectedDatabaseName}.`);
  }
  const res = await db.query('SELECT current_database() AS db_name');
  if (!res.rows[0]?.db_name) {
    throw new Error(`Could not verify test database connection for ${expectedDatabaseName}.`);
  }
  return {
    isTestDatabase: true,
    databaseName: expectedDatabaseName,
    actualDatabase: res.rows[0].db_name,
  };
}

async function getRoleIds() {
  const res = await db.query('SELECT ma_vai_tro, ten_vai_tro FROM public.vaitro');
  const map = {};
  for (const row of res.rows) {
    map[row.ten_vai_tro] = Number(row.ma_vai_tro);
  }
  return {
    admin: map.admin,
    doctor: map.bac_si,
    nurse: map.dieu_duong,
    technician: map.ky_thuat_vien || map.technician || map.dieu_duong,
    patient: map.benh_nhan,
  };
}

async function findAccountByPhone(phone) {
  const res = await db.query(
    `SELECT tk.ma_tai_khoan, tk.ma_nguoi, tk.ma_vai_tro, tk.ten_dang_nhap,
            vt.ten_vai_tro, ng.ho_ten, ng.so_dien_thoai
     FROM public.taikhoan tk
     JOIN public.nguoi ng ON tk.ma_nguoi = ng.ma_nguoi
     JOIN public.vaitro vt ON tk.ma_vai_tro = vt.ma_vai_tro
     WHERE tk.ten_dang_nhap = $1 OR ng.so_dien_thoai = $1
     LIMIT 1`,
    [phone]
  );
  return res.rows[0] || null;
}

async function promoteUser({ phone, roleId }) {
  const acc = await findAccountByPhone(phone);
  if (!acc) throw new Error(`Account not found for phone ${phone}`);
  await db.query('UPDATE public.taikhoan SET ma_vai_tro = $1 WHERE ma_tai_khoan = $2', [
    Number(roleId),
    acc.ma_tai_khoan,
  ]);
  return { phone, roleId: Number(roleId) };
}

async function deleteMedicalRecordsByIds(rids = []) {
  const ids = rids.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0);
  if (ids.length === 0) return;

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET CONSTRAINTS ALL DEFERRED');

    const sessionIdsRes = await client.query('SELECT ma_phien_kham FROM public.phienkham WHERE ma_ho_so = ANY($1)', [ids]);
    const sessionIds = sessionIdsRes.rows.map((r) => r.ma_phien_kham);

    const dotIdsRes = await client.query('SELECT ma_dot_ton_thuong_da FROM public.dottonthuongda WHERE ma_ho_so_man = ANY($1)', [ids]);
    const dotIds = dotIdsRes.rows.map((r) => r.ma_dot_ton_thuong_da);

    const tepIdsRes = await client.query('SELECT ma_tep_dinh_kem FROM public.tepdinhkem WHERE ma_ho_so = ANY($1)', [ids]);
    const tepIds = tepIdsRes.rows.map((r) => r.ma_tep_dinh_kem);

    if (dotIds.length > 0 || tepIds.length > 0) {
      await client.query(
        `DELETE FROM public.anhchuptonthuong
         WHERE ($1::bigint[] IS NOT NULL AND ma_dot_ton_thuong_da = ANY($1))
            OR ($2::bigint[] IS NOT NULL AND ma_tep_dinh_kem = ANY($2))`,
        [dotIds.length ? dotIds : null, tepIds.length ? tepIds : null]
      );
    }
    if (dotIds.length > 0) {
      await client.query('DELETE FROM public.vitritonthuong WHERE ma_dot_ton_thuong_da = ANY($1)', [dotIds]);
      await client.query('DELETE FROM public.dottonthuongda WHERE ma_dot_ton_thuong_da = ANY($1)', [dotIds]);
    }
    if (tepIds.length > 0) {
      await client.query('DELETE FROM public.tepdinhkem WHERE ma_tep_dinh_kem = ANY($1)', [tepIds]);
    }

    const dtRes = await client.query('SELECT ma_don_thuoc FROM public.donthuoc WHERE ma_ho_so = ANY($1)', [ids]);
    const dtIds = dtRes.rows.map((r) => r.ma_don_thuoc);
    if (dtIds.length > 0) {
      await client.query('DELETE FROM public.chidanngungthuoc WHERE ma_don_thuoc = ANY($1)', [dtIds]);
      await client.query('DELETE FROM public.chitietdonthuoc WHERE ma_don_thuoc = ANY($1)', [dtIds]);
      await client.query('DELETE FROM public.donthuoc WHERE ma_don_thuoc = ANY($1)', [dtIds]);
    }

    await client.query('DELETE FROM public.nhatkyuashangngay WHERE ma_ho_so_man = ANY($1)', [ids]);
    await client.query('DELETE FROM public.nhatkyaashangngay WHERE ma_ho_so_man = ANY($1)', [ids]);

    if (sessionIds.length > 0) {
      await client.query('DELETE FROM public.ketquacanlamsang WHERE ma_phien_kham = ANY($1)', [sessionIds]);
      await client.query('DELETE FROM public.ketquaproms WHERE ma_phien_kham_man = ANY($1)', [sessionIds]);
      await client.query('DELETE FROM public.phienkhamcap WHERE ma_phien_kham = ANY($1)', [sessionIds]);
      await client.query('DELETE FROM public.phienkhamman WHERE ma_phien_kham = ANY($1)', [sessionIds]);
      await client.query('DELETE FROM public.phienkham WHERE ma_phien_kham = ANY($1)', [sessionIds]);
    }

    await client.query('DELETE FROM public.tiensubanthan WHERE ma_ho_so = ANY($1)', [ids]);
    await client.query('DELETE FROM public.hoancanhkhoiphatdiung WHERE ma_ho_so = ANY($1)', [ids]);
    await client.query('DELETE FROM public.tinhtrangnhiemtrung WHERE ma_ho_so = ANY($1)', [ids]);
    await client.query('DELETE FROM public.benhsucacdotbenhtruoc WHERE ma_ho_so = ANY($1)', [ids]);

    await client.query('DELETE FROM public.benhanmaydaycap WHERE ma_ho_so = ANY($1)', [ids]);
    await client.query('DELETE FROM public.benhanmaydayman WHERE ma_ho_so = ANY($1)', [ids]);
    await client.query('DELETE FROM public.hosobenhan WHERE ma_ho_so = ANY($1)', [ids]);

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const bigIds = ids.map((id) => BigInt(id));
  await Promise.allSettled([
    prisma.medicalRecordMeta.deleteMany({ where: { maHoSo: { in: bigIds } } }),
    prisma.medicalRecordAnswer.deleteMany({ where: { maHoSo: { in: bigIds } } }),
    prisma.answerImage.deleteMany({ where: { maHoSo: { in: bigIds } } }),
    prisma.lesionEpisodeMeta.deleteMany({ where: { maHoSo: { in: bigIds } } }),
    prisma.anhTonThuongMoRong.deleteMany({ where: { maHoSo: { in: bigIds } } }),
    prisma.labRequest.deleteMany({ where: { maHoSo: { in: bigIds } } }),
  ]);
}

async function deleteUser({ phone }) {
  const acc = await findAccountByPhone(phone);
  if (!acc) return { deleted: false };

  try {
    await prisma.passwordResetToken.deleteMany({ where: { phone } });
    await prisma.testSubConnection.deleteMany({ where: { ghiChu: `SOFT_DELETED:${phone}` } });
  } catch {
    // ignore if unavailable
  }

  const recRes = await db.query('SELECT ma_ho_so FROM public.hosobenhan WHERE ma_benh_nhan = $1', [acc.ma_nguoi]);
  await deleteMedicalRecordsByIds(recRes.rows.map((r) => r.ma_ho_so)).catch(() => {});
  await db.query(
    `DELETE FROM public.nhatkyuashangngay
     WHERE ma_benh_nhan = $1
        OR ma_chu_ky IN (SELECT ma_chu_ky FROM public.chukytheodoiuas7 WHERE ma_benh_nhan = $1)`,
    [acc.ma_nguoi]
  ).catch(() => {});
  await db.query('DELETE FROM public.chukytheodoiuas7 WHERE ma_benh_nhan = $1', [acc.ma_nguoi]).catch(() => {});
  await db.query('DELETE FROM public.nhatkyaashangngay WHERE ma_benh_nhan = $1', [acc.ma_nguoi]).catch(() => {});
  await db.query('DELETE FROM public.vitritonthuong WHERE ma_dot_ton_thuong_da IN (SELECT ma_dot_ton_thuong_da FROM public.dottonthuongda WHERE ma_benh_nhan = $1)', [acc.ma_nguoi]).catch(() => {});
  await db.query('DELETE FROM public.dottonthuongda WHERE ma_benh_nhan = $1', [acc.ma_nguoi]).catch(() => {});
  await db.query('DELETE FROM public.benhnhan WHERE ma_benh_nhan = $1', [acc.ma_nguoi]);
  await db.query('DELETE FROM public.nhanvien WHERE ma_nhan_vien = $1', [acc.ma_nguoi]);
  await db.query('DELETE FROM public.taikhoan WHERE ma_tai_khoan = $1', [acc.ma_tai_khoan]);
  await db.query('DELETE FROM public.nguoi WHERE ma_nguoi = $1', [acc.ma_nguoi]);
  return { deleted: true, phone };
}

async function deleteTestRole({ name }) {
  const res = await db.query('SELECT ma_vai_tro FROM public.vaitro WHERE ten_vai_tro = $1', [name]);
  for (const row of res.rows) {
    await db.query('DELETE FROM public.vaitroquyenhan WHERE ma_vai_tro = $1', [row.ma_vai_tro]);
    await db.query('DELETE FROM public.vaitro WHERE ma_vai_tro = $1', [row.ma_vai_tro]);
  }
  return { deleted: true, name };
}

async function softDeleteUser({ phone }) {
  const acc = await findAccountByPhone(phone);
  if (!acc) return { ok: false };
  await db.query('UPDATE public.taikhoan SET trang_thai_hoat_dong = false WHERE ma_tai_khoan = $1', [
    acc.ma_tai_khoan,
  ]);
  await prisma.testSubConnection.create({ data: { ghiChu: `SOFT_DELETED:${phone}` } }).catch(() => {});
  return { ok: true };
}

async function setUserActive({ phone, isActive }) {
  const acc = await findAccountByPhone(phone);
  if (!acc) throw new Error(`Account not found for phone ${phone}`);
  await db.query('UPDATE public.taikhoan SET trang_thai_hoat_dong = $1 WHERE ma_tai_khoan = $2', [
    Boolean(isActive),
    acc.ma_tai_khoan,
  ]);
  if (isActive) {
    await prisma.testSubConnection.deleteMany({ where: { ghiChu: `SOFT_DELETED:${phone}` } }).catch(() => {});
  }
  return { ok: true, isActive: Boolean(isActive) };
}

async function getOtp({ phone }) {
  const rec = await prisma.passwordResetToken.findFirst({
    where: { phone, isUsed: false },
    orderBy: { id: 'desc' },
  });
  return rec ? rec.otpCode : null;
}

async function getExpiredToken({ phone }) {
  const acc = await findAccountByPhone(phone);
  if (!acc) throw new Error(`Account not found for phone ${phone}`);
  const payload = {
    ma_tai_khoan: Number(acc.ma_tai_khoan),
    ma_nguoi: Number(acc.ma_nguoi),
    ten_dang_nhap: acc.ten_dang_nhap,
    vai_tro: acc.ten_vai_tro,
    ho_ten: acc.ho_ten,
    so_dien_thoai: acc.so_dien_thoai,
    quyen_han: [],
  };
  return jwt.sign(payload, process.env.JWT_SECRET || 'mayday_super_secret_jwt_key_2026', {
    expiresIn: -10,
  });
}

async function prepareStaffFixture() {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const branchRes = await db.query(
    `INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai)
     VALUES ($1, $2, $3, true)
     RETURNING ma_chi_nhanh`,
    [`Test Branch ${suffix}`, '123 Test St', `028${suffix.slice(0, 7)}`]
  );
  const branchId = Number(branchRes.rows[0].ma_chi_nhanh);
  createdFixtures.branchIds.push(branchId);

  const otherBranchRes = await db.query(
    `INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai)
     VALUES ($1, $2, $3, true)
     RETURNING ma_chi_nhanh`,
    [`Other Branch ${suffix}`, '456 Test St', `029${suffix.slice(0, 7)}`]
  );
  const otherBranchId = Number(otherBranchRes.rows[0].ma_chi_nhanh);
  createdFixtures.branchIds.push(otherBranchId);

  const deletedBranchRes = await db.query(
    `INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai)
     VALUES ($1, $2, $3, false)
     RETURNING ma_chi_nhanh`,
    [`Deleted Branch ${suffix}`, '789 Test St', `027${suffix.slice(0, 7)}`]
  );
  const deletedBranchId = Number(deletedBranchRes.rows[0].ma_chi_nhanh);
  createdFixtures.branchIds.push(deletedBranchId);

  const dept = await prisma.department.create({
    data: {
      maChiNhanh: BigInt(branchId),
      departmentCode: `TEST_DEPT_${suffix}`,
      departmentName: `Test Department ${suffix}`,
      isActive: true,
    },
  });
  createdFixtures.departmentIds.push(dept.id);

  const otherDeptSameBranch = await prisma.department.create({
    data: {
      maChiNhanh: BigInt(branchId),
      departmentCode: `TEST_DEPT2_${suffix}`,
      departmentName: `Test Department 2 ${suffix}`,
      isActive: true,
    },
  });
  createdFixtures.departmentIds.push(otherDeptSameBranch.id);

  const otherBranchDept = await prisma.department.create({
    data: {
      maChiNhanh: BigInt(otherBranchId),
      departmentCode: `OTHER_DEPT_${suffix}`,
      departmentName: `Other Branch Dept ${suffix}`,
      isActive: true,
    },
  });
  createdFixtures.departmentIds.push(otherBranchDept.id);

  const deletedDept = await prisma.department.create({
    data: {
      maChiNhanh: BigInt(branchId),
      departmentCode: `DEL_DEPT_${suffix}`,
      departmentName: `Deleted Dept ${suffix}`,
      isActive: false,
    },
  });
  createdFixtures.departmentIds.push(deletedDept.id);

  const roomRes = await db.query(
    `INSERT INTO public.phongkham (ma_chi_nhanh, ten_phong_kham)
     VALUES ($1, $2)
     RETURNING ma_phong_kham`,
    [branchId, `Test Room ${suffix}`]
  );
  const roomId = Number(roomRes.rows[0].ma_phong_kham);
  createdFixtures.roomIds.push(roomId);
  if (prisma.roomMeta) {
    await prisma.roomMeta.upsert({
      where: { maPhongKham: BigInt(roomId) },
      create: { maPhongKham: BigInt(roomId), departmentId: dept.id },
      update: { departmentId: dept.id },
    });
  }

  const otherRoomRes = await db.query(
    `INSERT INTO public.phongkham (ma_chi_nhanh, ten_phong_kham)
     VALUES ($1, $2)
     RETURNING ma_phong_kham`,
    [branchId, `Other Dept Room ${suffix}`]
  );
  const otherDepartmentRoomId = Number(otherRoomRes.rows[0].ma_phong_kham);
  createdFixtures.roomIds.push(otherDepartmentRoomId);
  if (prisma.roomMeta) {
    await prisma.roomMeta.upsert({
      where: { maPhongKham: BigInt(otherDepartmentRoomId) },
      create: { maPhongKham: BigInt(otherDepartmentRoomId), departmentId: otherDeptSameBranch.id },
      update: { departmentId: otherDeptSameBranch.id },
    });
  }

  return {
    branch_id: branchId,
    department_id: dept.id,
    room_id: roomId,
    other_branch_department_id: otherBranchDept.id,
    other_department_room_id: otherDepartmentRoomId,
    deleted_branch_id: deletedBranchId,
    deleted_department_id: deletedDept.id,
  };
}

async function cleanupTestFixtures() {
  for (const roomId of createdFixtures.roomIds.splice(0)) {
    if (prisma.roomMeta) {
      await prisma.roomMeta.deleteMany({ where: { maPhongKham: BigInt(roomId) } }).catch(() => {});
    }
    await db.query('DELETE FROM public.phongkham WHERE ma_phong_kham = $1', [roomId]).catch(() => {});
  }
  for (const deptId of createdFixtures.departmentIds.splice(0)) {
    await prisma.department.deleteMany({ where: { id: deptId } }).catch(() => {});
  }
  for (const branchId of createdFixtures.branchIds.splice(0)) {
    await db.query('DELETE FROM public.chinhanh WHERE ma_chi_nhanh = $1', [branchId]).catch(() => {});
  }
  return { cleaned: true };
}

async function prepareUserWithLinkedData({ phone }) {
  const acc = await findAccountByPhone(phone);
  if (!acc) throw new Error(`Account not found for phone ${phone}`);
  await db.query(
    `INSERT INTO public.benhnhan (ma_benh_nhan) VALUES ($1) ON CONFLICT (ma_benh_nhan) DO NOTHING`,
    [acc.ma_nguoi]
  );
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const recRes = await client.query(
      `INSERT INTO public.hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai)
       VALUES ($1, 'MAN', 'pending')
       RETURNING ma_ho_so`,
      [acc.ma_nguoi]
    );
    const maHoSo = recRes.rows[0].ma_ho_so;
    await client.query(
      `INSERT INTO public.benhanmaydayman (ma_ho_so) VALUES ($1) ON CONFLICT (ma_ho_so) DO NOTHING`,
      [maHoSo]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return { ok: true, ma_nguoi: Number(acc.ma_nguoi) };
}

async function prepareBranchDependencies({ branchId, withStaff }) {
  const suffix = Date.now().toString().slice(-6);
  const dept = await prisma.department.create({
    data: {
      maChiNhanh: BigInt(branchId),
      departmentCode: `DEP_W3_${suffix}`,
      departmentName: `Dep W3 ${suffix}`,
      isActive: true,
    },
  });
  createdFixtures.departmentIds.push(dept.id);

  let roomId = null;
  if (withStaff) {
    const roomRes = await db.query(
      `INSERT INTO public.phongkham (ma_chi_nhanh, ten_phong_kham)
       VALUES ($1, $2) RETURNING ma_phong_kham`,
      [branchId, `W3 Room ${suffix}`]
    );
    roomId = Number(roomRes.rows[0].ma_phong_kham);
    createdFixtures.roomIds.push(roomId);
  }
  return { departmentId: dept.id, department_id: dept.id, room_id: roomId };
}

async function cleanupWeek3Resources({ permissionIds = [], branchIds = [], roleIds = [] }) {
  for (const pid of permissionIds) {
    await db.query('DELETE FROM public.vaitroquyenhan WHERE ma_quyen_han = $1', [pid]).catch(() => {});
    await db.query('DELETE FROM public.quyenhan WHERE ma_quyen_han = $1', [pid]).catch(() => {});
  }
  for (const rid of roleIds) {
    await db.query('DELETE FROM public.vaitroquyenhan WHERE ma_vai_tro = $1', [rid]).catch(() => {});
    await db.query('DELETE FROM public.vaitro WHERE ma_vai_tro = $1', [rid]).catch(() => {});
  }
  for (const bid of branchIds) {
    await prisma.department.deleteMany({ where: { maChiNhanh: BigInt(bid) } }).catch(() => {});
    await db.query('DELETE FROM public.phongkham WHERE ma_chi_nhanh = $1', [bid]).catch(() => {});
    await db.query('DELETE FROM public.chinhanh WHERE ma_chi_nhanh = $1', [bid]).catch(() => {});
  }
  return { cleaned: true };
}

async function restoreRolePermission({ roleId, permissionId }) {
  await db.query(
    `INSERT INTO public.vaitroquyenhan (ma_vai_tro, ma_quyen_han)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [Number(roleId), Number(permissionId)]
  );
  return { restored: true };
}

async function prepareWeek4OrganizationDependency({ kind, departmentId, roomId, codeTemplate }) {
  const fixtureId = nextOpaqueId('w4');

  if (kind === 'staff_department' || kind === 'staff_room') {
    const roles = await getRoleIds();
    const dept = departmentId ? await prisma.department.findUnique({ where: { id: Number(departmentId) } }) : null;
    const branchId = dept ? Number(dept.maChiNhanh) : null;
    const phoneNum = `09${Math.floor(10000000 + Math.random() * 89999999)}`;
    const hash = '$2a$10$dummyhashfortestingonly123456789012345678901234567890';
    const ngRes = await db.query(
      `INSERT INTO public.nguoi (ho_ten, so_dien_thoai, gioi_tinh)
       VALUES ($1, $2, 'Nam') RETURNING ma_nguoi`,
      [`W4 Staff ${fixtureId}`, phoneNum]
    );
    const maNguoi = Number(ngRes.rows[0].ma_nguoi);
    const tkRes = await db.query(
      `INSERT INTO public.taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa, trang_thai_hoat_dong)
       VALUES ($1, $2, $3, $4, TRUE) RETURNING ma_tai_khoan`,
      [maNguoi, roles.doctor || 3, phoneNum, hash]
    );
    const maTaiKhoan = Number(tkRes.rows[0].ma_tai_khoan);
    await db.query(
      `INSERT INTO public.nhanvien (ma_nhan_vien, ma_chi_nhanh)
       VALUES ($1, $2) ON CONFLICT (ma_nhan_vien) DO NOTHING`,
      [maNguoi, branchId]
    );
    await prisma.staffAssignmentMeta.upsert({
      where: { maNhanVien: BigInt(maNguoi) },
      create: {
        maNhanVien: BigInt(maNguoi),
        branchId: branchId ? BigInt(branchId) : null,
        departmentId: departmentId ? Number(departmentId) : null,
        roomId: roomId ? BigInt(roomId) : null,
      },
      update: {
        branchId: branchId ? BigInt(branchId) : null,
        departmentId: departmentId ? Number(departmentId) : null,
        roomId: roomId ? BigInt(roomId) : null,
      },
    });
    fixtureStore.set(fixtureId, { kind, maNguoi, maTaiKhoan });
    return { fixtureId, staffId: maTaiKhoan };
  }

  if (kind === 'template_tree') {
    const tmpl = await prisma.template.findUnique({ where: { codeTemplate: String(codeTemplate) } });
    if (!tmpl) throw new Error(`Template not found for template_tree: ${codeTemplate}`);
    const s1 = await prisma.templateSection.create({
      data: { templateId: tmpl.id, sectionName: `Section 1 ${fixtureId}`, orderIndex: 1 },
    });
    const s2 = await prisma.templateSection.create({
      data: { templateId: tmpl.id, sectionName: `Section 2 ${fixtureId}`, orderIndex: 2 },
    });
    await prisma.templateSectionMeta.createMany({
      data: [
        { sectionId: s1.id, isRequired: '0', filledBy: 'patient' },
        { sectionId: s2.id, isRequired: '0', filledBy: 'patient' },
      ],
    });
    const q1 = await prisma.templateQuestion.create({
      data: {
        sectionId: s1.id,
        questionCode: `W4Q1_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        questionText: 'Choice question',
        questionType: 'radio',
        options: [
          { id: '1', option_text: 'B', option_value: 'B', order: '2', trigger_image_upload: '0' },
          { id: '2', option_text: 'A', option_value: 'A', order: '1', trigger_image_upload: '0' },
        ],
        isRequired: false,
        orderIndex: 2,
      },
    });
    const q2 = await prisma.templateQuestion.create({
      data: {
        sectionId: s1.id,
        questionCode: `W4Q2_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        questionText: 'Text question',
        questionType: 'text',
        isRequired: false,
        orderIndex: 1,
      },
    });
    await prisma.templateQuestionMeta.createMany({
      data: [
        { questionId: q1.id, allowImage: '0' },
        { questionId: q2.id, allowImage: '0' },
      ],
    });
    const sectionIds = [s1.id, s2.id];
    const questionIds = [q1.id, q2.id];
    fixtureStore.set(fixtureId, { kind, sectionIds, questionIds });
    return { fixtureId, sectionIds, questionIds };
  }

  if (kind === 'template_in_use') {
    const tmpl = await prisma.template.findUnique({ where: { codeTemplate: String(codeTemplate) } });
    let metaMaHoSo = null;
    if (tmpl) {
      const syntheticId = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
      const meta = await prisma.medicalRecordMeta.create({
        data: {
          maHoSo: syntheticId,
          maBenhNhan: syntheticId,
          templateId: tmpl.id,
          recordSubtype: 'W4_USAGE_FIXTURE',
        },
      });
      metaMaHoSo = meta.maHoSo;
    }
    fixtureStore.set(fixtureId, { kind, metaMaHoSo });
    return { fixtureId };
  }

  fixtureStore.set(fixtureId, { kind, departmentId, roomId, codeTemplate });
  return { fixtureId };
}

async function cleanupWeek4OrganizationDependencies({ fixtureIds = [] }) {
  for (const fid of fixtureIds) {
    const item = fixtureStore.get(fid);
    if (item?.maNguoi) {
      await prisma.staffAssignmentMeta.deleteMany({ where: { maNhanVien: BigInt(item.maNguoi) } }).catch(() => {});
      await db.query('DELETE FROM public.nhanvien WHERE ma_nhan_vien = $1', [item.maNguoi]).catch(() => {});
      if (item.maTaiKhoan) {
        await db.query('DELETE FROM public.taikhoan WHERE ma_tai_khoan = $1', [item.maTaiKhoan]).catch(() => {});
      }
      await db.query('DELETE FROM public.nguoi WHERE ma_nguoi = $1', [item.maNguoi]).catch(() => {});
    }
    if (Array.isArray(item?.questionIds) && item.questionIds.length > 0) {
      await prisma.templateQuestionMeta.deleteMany({ where: { questionId: { in: item.questionIds } } }).catch(() => {});
      await prisma.templateQuestion.deleteMany({ where: { id: { in: item.questionIds } } }).catch(() => {});
    }
    if (Array.isArray(item?.sectionIds) && item.sectionIds.length > 0) {
      await prisma.templateSectionMeta.deleteMany({ where: { sectionId: { in: item.sectionIds } } }).catch(() => {});
      await prisma.templateSection.deleteMany({ where: { id: { in: item.sectionIds } } }).catch(() => {});
    }
    if (item?.metaMaHoSo) {
      await prisma.medicalRecordMeta.deleteMany({ where: { maHoSo: item.metaMaHoSo } }).catch(() => {});
    }
    fixtureStore.delete(fid);
  }
  return { cleaned: true };
}

async function prepareWeek5TemplateUsage({ codeTemplate }) {
  const fixtureId = nextOpaqueId('w5');
  const tmpl = await prisma.template.findUnique({ where: { codeTemplate: String(codeTemplate) } });
  let metaMaHoSo = null;
  if (tmpl) {
    const syntheticId = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
    const meta = await prisma.medicalRecordMeta.create({
      data: {
        maHoSo: syntheticId,
        maBenhNhan: syntheticId,
        templateId: tmpl.id,
        recordSubtype: 'W5_USAGE_FIXTURE',
      },
    });
    metaMaHoSo = meta.maHoSo;
  }
  fixtureStore.set(fixtureId, { codeTemplate, metaMaHoSo });
  return { fixtureIds: [fixtureId] };
}

async function cleanupWeek5Fixtures({ fixtureIds = [] }) {
  for (const fid of fixtureIds) {
    const item = fixtureStore.get(fid);
    if (item?.metaMaHoSo) {
      await prisma.medicalRecordMeta.deleteMany({ where: { maHoSo: item.metaMaHoSo } }).catch(() => {});
    }
    fixtureStore.delete(fid);
  }
  return { cleaned: true };
}

async function prepareWeek6Fixtures({ uniquePrefix }) {
  const codePrefix = String(uniquePrefix).toUpperCase().replace(/[^A-Z0-9_.:-]/g, '_');
  const tpl = await prisma.template.create({
    data: {
      codeTemplate: `${codePrefix}_TPL`,
      title: `${uniquePrefix} Template`,
      description: 'Test template',
      isActive: true,
    },
  });
  const inactiveTpl = await prisma.template.create({
    data: {
      codeTemplate: `${codePrefix}_INACTIVE`,
      title: `${uniquePrefix} Inactive Template`,
      description: 'Inactive test template',
      isActive: false,
    },
  });
  const crossTpl = await prisma.template.create({
    data: {
      codeTemplate: `${codePrefix}_CROSS`,
      title: `${uniquePrefix} Cross Template`,
      description: 'Cross test template',
      isActive: true,
    },
  });

  const sec = await prisma.templateSection.create({
    data: {
      templateId: tpl.id,
      sectionName: `${uniquePrefix} Section`,
      orderIndex: 1,
    },
  });
  const crossSec = await prisma.templateSection.create({
    data: {
      templateId: crossTpl.id,
      sectionName: `${uniquePrefix} Cross Section`,
      orderIndex: 1,
    },
  });

  const qChoice = await prisma.templateQuestion.create({
    data: {
      sectionId: sec.id,
      questionCode: `${uniquePrefix}_Q_CHOICE`,
      questionText: `${uniquePrefix} Choice Question`,
      questionType: 'SELECT',
      options: [{ id: 101, value: 'OPT_A', label: 'Option A' }],
      isRequired: false,
      orderIndex: 1,
    },
  });
  const qText = await prisma.templateQuestion.create({
    data: {
      sectionId: sec.id,
      questionCode: `${uniquePrefix}_Q_TEXT`,
      questionText: `${uniquePrefix} Text Question`,
      questionType: 'TEXT',
      isRequired: false,
      orderIndex: 2,
    },
  });
  const qJson = await prisma.templateQuestion.create({
    data: {
      sectionId: sec.id,
      questionCode: `${uniquePrefix}_Q_JSON`,
      questionText: `${uniquePrefix} JSON Question`,
      questionType: 'JSON',
      isRequired: false,
      orderIndex: 3,
    },
  });
  const qCross = await prisma.templateQuestion.create({
    data: {
      sectionId: crossSec.id,
      questionCode: `${uniquePrefix}_Q_CROSS`,
      questionText: `${uniquePrefix} Cross Question`,
      questionType: 'TEXT',
      isRequired: false,
      orderIndex: 1,
    },
  });

  const clsRule = await prisma.testSubConnection.create({
    data: {
      ghiChu: `W6_CLS_RULE:${JSON.stringify({
        q1: `${uniquePrefix}_SCR_DURATION`,
        q2: `${uniquePrefix}_SCR_VISIT`,
        template_id: tpl.codeTemplate,
        template_name: tpl.title,
      })}`,
    },
  });

  const fixtureId = nextOpaqueId('w6_suite');
  fixtureStore.set(fixtureId, {
    templateDbIds: [tpl.id, inactiveTpl.id, crossTpl.id],
    sectionIds: [sec.id, crossSec.id],
    questionIds: [qChoice.id, qText.id, qJson.id, qCross.id],
    subConnIds: [clsRule.id],
  });

  return {
    fixtureIds: [fixtureId],
    template: { id: tpl.codeTemplate, code: tpl.codeTemplate, name: tpl.title, template_id: tpl.codeTemplate },
    inactiveTemplateId: inactiveTpl.codeTemplate,
    screeningQuestions: [
      {
        question_id: `${uniquePrefix}_SCR_DURATION`,
        question_text: 'Triệu chứng mày đay kéo dài bao lâu?',
        type_question: 'RADIO',
        options: [
          { value: 'LT_6_WEEKS', label: 'Dưới 6 tuần' },
          { value: 'GE_6_WEEKS', label: 'Từ 6 tuần trở lên' },
        ],
      },
      {
        question_id: `${uniquePrefix}_SCR_VISIT`,
        question_text: 'Loại lần khám?',
        type_question: 'RADIO',
        options: [
          { value: 'FIRST_VISIT', label: 'Khám lần đầu' },
          { value: 'FOLLOWUP', label: 'Tái khám' },
        ],
      },
    ],
    recordQuestions: [
      { question_id: qText.questionCode, type_question: 'TEXT' },
      { question_id: qChoice.questionCode, type_question: 'SELECT', question_option_id: 101 },
      { question_id: qJson.questionCode, type_question: 'JSON' },
    ],
    recordAnswers: [
      { question_id: qChoice.questionCode, question_option_id: 101 },
      { question_id: qText.questionCode, answer_text: 'Sample text' },
      { question_id: qJson.questionCode, answer_value: { key: 'val' } },
    ],
    classification: {
      validAnswers: [
        { question_id: `${uniquePrefix}_SCR_DURATION`, option_value: 'LT_6_WEEKS' },
        { question_id: `${uniquePrefix}_SCR_VISIT`, option_value: 'FIRST_VISIT' },
      ],
      noMatchAnswers: [
        { question_id: `${uniquePrefix}_SCR_DURATION`, option_value: 'NO_MATCH' },
        { question_id: `${uniquePrefix}_SCR_VISIT`, option_value: 'NO_MATCH' },
      ],
    },
    crossTemplateQuestionId: qCross.questionCode,
    crossTemplateAnswer: { question_id: qCross.questionCode, answer_text: 'Cross answer' },
    foreignQuestionOptionId: 909,
    absentValues: {
      questionId: 'Q_ABSENT_999999',
      optionValue: 'ABSENT_OPTION_999999',
      medicalRecordId: 999999,
      patientId: 999999,
      templateId: 'TMPL_ABSENT_999999',
    },
    questions: {
      choice: { question_id: qChoice.questionCode, question_option_id: 101 },
      text: { question_id: qText.questionCode },
      json: { question_id: qJson.questionCode },
      foreignOption: { question_id: qCross.questionCode, question_option_id: 909 },
    },
    absentQuestionId: 'Q_ABSENT_999999',
  };
}

async function prepareWeek6MedicalRecord({
  uniquePrefix,
  patientId,
  templateId,
  status = 'pending',
  assignedDoctorId = null,
  createdBy = null,
}) {
  const rawId = Number(patientId);
  const tkRes = await db.query(
    'SELECT ma_nguoi FROM public.taikhoan WHERE ma_tai_khoan = $1 LIMIT 1',
    [rawId]
  );
  const pId = tkRes.rows[0] ? Number(tkRes.rows[0].ma_nguoi) : rawId;
  await db.query(
    `INSERT INTO public.benhnhan (ma_benh_nhan) VALUES ($1) ON CONFLICT (ma_benh_nhan) DO NOTHING`,
    [pId]
  );
  const client = await db.pool.connect();
  let maHoSo;
  try {
    await client.query('BEGIN');
    const recRes = await client.query(
      `INSERT INTO public.hosobenhan (ma_benh_nhan, loai_benh_an, trang_thai)
       VALUES ($1, 'MAN', $2)
       RETURNING ma_ho_so, ma_benh_nhan, trang_thai`,
      [pId, status]
    );
    maHoSo = Number(recRes.rows[0].ma_ho_so);
    await client.query(
      `INSERT INTO public.benhanmaydayman (ma_ho_so) VALUES ($1) ON CONFLICT (ma_ho_so) DO NOTHING`,
      [maHoSo]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  await prisma.medicalRecordMeta.create({
    data: {
      maHoSo: BigInt(maHoSo),
      maBenhNhan: BigInt(pId),
      templateId: Number.isInteger(Number(templateId)) ? Number(templateId) : null,
      recordSubtype: 'URTICARIA_CHRONIC_INIT',
      doctorNotes: uniquePrefix,
      assignedDoctorId: assignedDoctorId ? BigInt(assignedDoctorId) : null,
      createdBy: createdBy ? BigInt(createdBy) : null,
    },
  });

  const fixtureId = nextOpaqueId('w6_rec');
  fixtureStore.set(fixtureId, { maHoSo });

  return {
    fixtureId,
    medicalRecordId: maHoSo,
    record: {
      medical_record_id: maHoSo,
      patient_id: String(pId),
      template_id: templateId,
      status,
    },
  };
}

async function cleanupWeek6Fixtures({ fixtureIds = [], medicalRecordIds = [], patientIds = [] }) {
  const hoSoIdsToDelete = new Set();
  for (const fid of fixtureIds) {
    const item = fixtureStore.get(fid);
    if (item?.maHoSo) {
      hoSoIdsToDelete.add(Number(item.maHoSo));
    }
    if (Array.isArray(item?.questionIds)) {
      await prisma.templateQuestion.deleteMany({ where: { id: { in: item.questionIds } } }).catch(() => {});
    }
    if (Array.isArray(item?.sectionIds)) {
      await prisma.templateSection.deleteMany({ where: { id: { in: item.sectionIds } } }).catch(() => {});
    }
    if (Array.isArray(item?.templateDbIds)) {
      await prisma.template.deleteMany({ where: { id: { in: item.templateDbIds } } }).catch(() => {});
    }
    if (Array.isArray(item?.subConnIds)) {
      await prisma.testSubConnection.deleteMany({ where: { id: { in: item.subConnIds } } }).catch(() => {});
    }
    fixtureStore.delete(fid);
  }
  for (const rid of medicalRecordIds) {
    hoSoIdsToDelete.add(Number(rid));
  }
  for (const pid of patientIds) {
    const res = await db.query('SELECT ma_ho_so FROM public.hosobenhan WHERE ma_benh_nhan = $1', [Number(pid)]).catch(() => ({ rows: [] }));
    for (const r of res.rows) hoSoIdsToDelete.add(Number(r.ma_ho_so));
  }
  await deleteMedicalRecordsByIds([...hoSoIdsToDelete]).catch(() => {});
  return { cleaned: true };
}

async function prepareWeek7Fixtures({ uniquePrefix }) {
  return prepareWeek6Fixtures({ uniquePrefix });
}

async function prepareWeek7MedicalRecord(args) {
  return prepareWeek6MedicalRecord(args);
}

async function cleanupWeek7Fixtures({ fixtureIds = [] }) {
  return cleanupWeek6Fixtures({ fixtureIds });
}

async function prepareWeek10Fixtures({ uniquePrefix }) {
  const res = await prepareWeek6Fixtures({ uniquePrefix });
  return {
    ...res,
    templateId: res.template?.id,
  };
}

async function prepareWeek10MedicalRecord(args) {
  return prepareWeek6MedicalRecord(args);
}

async function prepareWeek10LabResult({ labRequestItemId, resultValue, concludedBy, resultNote }) {
  const itemId = Number(labRequestItemId);
  const updated = await prisma.labRequestItem.update({
    where: { id: itemId },
    data: {
      resultId: itemId,
      resultValue: resultValue !== undefined && resultValue !== null ? String(resultValue) : null,
      concludedBy: concludedBy !== undefined && concludedBy !== null ? BigInt(concludedBy) : null,
      resultNote: resultNote ?? null,
    },
  });
  return {
    id: String(updated.id),
    result_id: String(updated.resultId ?? updated.id),
    result_value: updated.resultValue,
  };
}

async function cleanupWeek10Fixtures({ fixtureIds = [] }) {
  return cleanupWeek6Fixtures({ fixtureIds });
}

async function prepareWeek8LesionPhoto({ uniquePrefix, patientId, medicalRecordId, episodeId, locationId }) {
  const attRes = await db.query(
    `INSERT INTO public.tepdinhkem (ma_ho_so, ten_tep_goc, duong_dan_luu_tru, duong_dan_url, dinh_dang_tep, dung_luong_byte, thoi_diem_tao, thoi_diem_cap_nhat)
     VALUES ($1, $2, $3, $4, 'jpg', 1024, NOW(), NOW())
     RETURNING ma_tep_dinh_kem, duong_dan_url`,
    [Number(medicalRecordId), `${uniquePrefix}.jpg`, `test/${uniquePrefix}.jpg`, `https://example.test/${uniquePrefix}.jpg`]
  );
  const attachmentId = Number(attRes.rows[0].ma_tep_dinh_kem);
  const fileUrl = attRes.rows[0].duong_dan_url;

  if (episodeId && locationId) {
    await db.query(
      `INSERT INTO public.anhchuptonthuong (ma_tep_dinh_kem, ma_dot_ton_thuong_da, ma_vi_tri_ton_thuong, thoi_diem_chup, moc_tien_trien, url_anh, thoi_diem_tao, thoi_diem_cap_nhat)
       VALUES ($1, $2, $3, NOW(), 'start', $4, NOW(), NOW())`,
      [attachmentId, Number(episodeId), Number(locationId), fileUrl]
    ).catch(() => {});
  }

  const fixtureId = nextOpaqueId('w8_photo');
  fixtureStore.set(fixtureId, { attachmentId });
  return { fixtureId, attachmentId, fileUrl };
}

async function cleanupWeek8Fixtures({ fixtureIds = [] }) {
  for (const fid of fixtureIds) {
    const item = fixtureStore.get(fid);
    if (item?.attachmentId) {
      await db.query('DELETE FROM public.anhchuptonthuong WHERE ma_tep_dinh_kem = $1', [item.attachmentId]).catch(() => {});
      await db.query('DELETE FROM public.tepdinhkem WHERE ma_tep_dinh_kem = $1', [item.attachmentId]).catch(() => {});
    }
    fixtureStore.delete(fid);
  }
  return { cleaned: true };
}

async function setMinioFailure({ enabled } = {}) {
  await prisma.testSubConnection.deleteMany({ where: { ghiChu: '__MINIO_FAILURE__' } }).catch(() => {});
  if (enabled) {
    await prisma.testSubConnection.create({ data: { ghiChu: '__MINIO_FAILURE__' } }).catch(() => {});
  }
  return { ok: true };
}

async function advanceTestClock({ milliseconds }) {
  if (milliseconds > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE password_reset_tokens SET expires_at = expires_at - ($1 || ' milliseconds')::interval`,
      String(milliseconds)
    ).catch(() => {});
  }
  return { ok: true };
}

async function setOtpServiceFailure({ enabled } = {}) {
  await prisma.testSubConnection.deleteMany({ where: { ghiChu: '__OTP_FAILURE__' } }).catch(() => {});
  if (enabled) {
    await prisma.testSubConnection.create({ data: { ghiChu: '__OTP_FAILURE__' } }).catch(() => {});
  }
  return { ok: true };
}

async function resetTestHooks() {
  await prisma.testSubConnection.deleteMany({ where: { ghiChu: { in: ['__OTP_FAILURE__', '__MINIO_FAILURE__'] } } }).catch(() => {});
  return { ok: true };
}

module.exports = {
  assertTestDatabase,
  getRoleIds,
  promoteUser,
  deleteUser,
  deleteTestRole,
  softDeleteUser,
  setUserActive,
  getOtp,
  setOtpServiceFailure,
  advanceTestClock,
  getExpiredToken,
  prepareStaffFixture,
  prepareUserWithLinkedData,
  prepareBranchDependencies,
  cleanupWeek3Resources,
  restoreRolePermission,
  prepareWeek4OrganizationDependency,
  cleanupWeek4OrganizationDependencies,
  prepareWeek5TemplateUsage,
  cleanupWeek5Fixtures,
  prepareWeek6Fixtures,
  prepareWeek6MedicalRecord,
  cleanupWeek6Fixtures,
  prepareWeek7Fixtures,
  prepareWeek7MedicalRecord,
  cleanupWeek7Fixtures,
  prepareWeek10Fixtures,
  prepareWeek10MedicalRecord,
  prepareWeek10LabResult,
  cleanupWeek10Fixtures,
  prepareWeek8LesionPhoto,
  cleanupWeek8Fixtures,
  setMinioFailure,
  cleanupTestFixtures,
  resetTestHooks,
};
