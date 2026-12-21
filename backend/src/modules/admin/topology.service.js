const db = require('../../config/db');
const prisma = require('../../config/prisma');
const { createSheetError } = require('../../common/response');
const notificationsService = require('../notifications/notifications.service');

/**
 * Parse and validate a positive integer ID from path, query, or body.
 */
function parsePositiveInt(value, fieldName = 'id') {
  if (typeof value === 'boolean' || value === null || value === undefined) {
    throw createSheetError(`${fieldName} không hợp lệ`, 1003, 400);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      throw createSheetError(`${fieldName} phải là số nguyên`, 1003, 400);
    }
    const num = Number(trimmed);
    if (!Number.isSafeInteger(num) || num <= 0) {
      throw createSheetError(`${fieldName} phải là số nguyên dương`, 1004, 400);
    }
    return num;
  }
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw createSheetError(`${fieldName} phải là số nguyên`, 1003, 400);
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw createSheetError(`${fieldName} phải là số nguyên dương`, 1004, 400);
    }
    return value;
  }
  throw createSheetError(`${fieldName} không đúng kiểu dữ liệu`, 1003, 400);
}

function parsePositiveBodyInt(value, fieldName = 'id') {
  if (typeof value !== 'number') {
    throw createSheetError(`${fieldName} phải là số nguyên`, 1003, 400);
  }
  if (!Number.isInteger(value)) {
    throw createSheetError(`${fieldName} phải là số nguyên`, 1003, 400);
  }
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw createSheetError(`${fieldName} phải là số nguyên dương`, 1004, 400);
  }
  return value;
}

function validateBranchPhone(value, required = true) {
  const clean = required
    ? requireNonEmptyString(value, 'phone', 20)
    : parseOptionalNonEmptyString(value, 'phone', 20);
  if (clean === undefined) return undefined;
  const isValidMobile = /^0(3|5|7|8|9)\d{8}$/.test(clean);
  const isValidLandline = /^02\d{8,9}$/.test(clean);
  if (!isValidMobile && !isValidLandline) {
    throw createSheetError('Số điện thoại chi nhánh không hợp lệ', 1004, 400);
  }
  return clean;
}

const XSS_PATTERN =
  /<\s*\/?\s*[a-zA-Z][^>]*>|<\s*(script|iframe|object|embed|svg|img|body|style|link|meta|form|input|button|a)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|on(?:error|load|click|mouseover|focus|blur|submit|change|input|keydown|keyup|mouseenter|mouseleave)\s*=/i;

/**
 * Validate a required non-empty string parameter.
 */
function requireNonEmptyString(value, fieldName, maxLength = null) {
  if (value === undefined || value === null || value === '') {
    throw createSheetError(`Thiếu tham số bắt buộc: ${fieldName}`, 1002, 400);
  }
  if (typeof value !== 'string') {
    throw createSheetError(`${fieldName} phải là chuỗi ký tự`, 1003, 400);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw createSheetError(`Tham số ${fieldName} không được chỉ chứa khoảng trắng`, 1004, 400);
  }
  if (XSS_PATTERN.test(trimmed)) {
    throw createSheetError(`${fieldName} chứa ký tự hoặc thẻ HTML không hợp lệ`, 1004, 400);
  }
  if (maxLength && trimmed.length > maxLength) {
    throw createSheetError(`${fieldName} vượt quá ${maxLength} ký tự`, 1004, 400);
  }
  return trimmed;
}

/**
 * Validate an optional non-empty string when present on PUT requests.
 */
function parseOptionalNonEmptyString(value, fieldName, maxLength = null) {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== 'string') {
    throw createSheetError(`${fieldName} phải là chuỗi ký tự`, 1003, 400);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw createSheetError(`${fieldName} không được để trống`, 1004, 400);
  }
  if (XSS_PATTERN.test(trimmed)) {
    throw createSheetError(`${fieldName} chứa ký tự hoặc thẻ HTML không hợp lệ`, 1004, 400);
  }
  if (maxLength && trimmed.length > maxLength) {
    throw createSheetError(`${fieldName} vượt quá ${maxLength} ký tự`, 1004, 400);
  }
  return trimmed;
}

/**
 * Validate an optional nullable description field.
 */
function parseOptionalDescription(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') {
    throw createSheetError('description phải là chuỗi ký tự', 1003, 400);
  }
  const trimmed = value.trim();
  if (trimmed.length > 500) {
    throw createSheetError('description không được vượt quá 500 ký tự', 1004, 400);
  }
  if (XSS_PATTERN.test(trimmed)) {
    throw createSheetError('description chứa ký tự hoặc thẻ HTML không hợp lệ', 1004, 400);
  }
  return trimmed;
}

function formatBranchDetail(row, meta) {
  const nowIso = new Date().toISOString();
  return {
    id: Number(row.ma_chi_nhanh),
    name: row.ten_chi_nhanh,
    address: row.dia_chi,
    phone: row.so_dien_thoai ?? '',
    created_at: meta?.createdAt ? meta.createdAt.toISOString() : nowIso,
    updated_at: meta?.updatedAt ? meta.updatedAt.toISOString() : nowIso,
  };
}

function formatDepartmentDetail(row) {
  const nowIso = new Date().toISOString();
  return {
    id: Number(row.ma_khoa_phong),
    name: row.ten_khoa_phong,
    type: row.loai_khoa || 'Lâm sàng',
    description: row.mo_ta ?? null,
    branch_id: Number(row.ma_chi_nhanh),
    created_at: nowIso,
    updated_at: nowIso,
  };
}

function formatRoomDetail(row, meta) {
  const nowIso = new Date().toISOString();
  const deptVal =
    row.ma_khoa_phong !== null && row.ma_khoa_phong !== undefined
      ? Number(row.ma_khoa_phong)
      : meta?.departmentId !== null && meta?.departmentId !== undefined
      ? Number(meta.departmentId)
      : null;
  return {
    id: Number(row.ma_phong_kham),
    name: row.ten_phong_kham,
    description: meta?.description ?? null,
    department_id: deptVal,
    branch_id: row.ma_chi_nhanh !== undefined ? Number(row.ma_chi_nhanh) : null,
    created_at: meta?.createdAt ? meta.createdAt.toISOString() : nowIso,
    updated_at: meta?.updatedAt ? meta.updatedAt.toISOString() : nowIso,
  };
}

const deptCreationLocks = new Map();

async function withDeptCreationLock(key, fn) {
  const prev = deptCreationLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((res) => {
    release = res;
  });
  const chained = prev.then(() => next);
  deptCreationLocks.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (deptCreationLocks.get(key) === chained) {
      deptCreationLocks.delete(key);
    }
  }
}

class TopologyService {
  // =========================================================================
  // 1. BRANCHES (chinhanh + prisma.branchMeta)
  // =========================================================================

  async createBranch(body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createSheetError('Kiểu dữ liệu payload không hợp lệ', 1003, 400);
    }
    const name = requireNonEmptyString(body.name, 'name', 100);
    const address = requireNonEmptyString(body.address, 'address', 255);
    const phone = validateBranchPhone(body.phone, true);

    const dupRes = await db.query(
      'SELECT ma_chi_nhanh FROM public.chinhanh WHERE LOWER(TRIM(ten_chi_nhanh)) = LOWER($1) LIMIT 1',
      [name]
    );
    if (dupRes.rows.length > 0) {
      throw createSheetError('Chi nhánh đã tồn tại', 9996, 409);
    }

    let row;
    try {
      const insertRes = await db.query(
        `
          INSERT INTO public.chinhanh (ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai)
          VALUES ($1, $2, $3, TRUE)
          RETURNING ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai
        `,
        [name, address, phone]
      );
      row = insertRes.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw createSheetError('Chi nhánh đã tồn tại', 9996, 409);
      }
      throw err;
    }

    const meta = await prisma.branchMeta
      .upsert({
        where: { maChiNhanh: BigInt(row.ma_chi_nhanh) },
        create: { maChiNhanh: BigInt(row.ma_chi_nhanh) },
        update: { updatedAt: new Date() },
      })
      .catch(() => null);
    await notificationsService
      .notifyAdmins({
        title: `Khởi tạo cơ sở y tế mới: ${row.ten_chi_nhanh}`,
        message: `Cơ sở CS-${String(row.ma_chi_nhanh).padStart(3, '0')} (${row.ten_chi_nhanh}) đã được thêm vào hệ thống.`,
        type: 'TOPOLOGY',
        data: { branch_id: Number(row.ma_chi_nhanh) },
      })
      .catch(() => null);
    return formatBranchDetail(row, meta);
  }

  async listBranches() {
    const result = await db.query(
      `
        SELECT ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai
        FROM public.chinhanh
        ORDER BY ma_chi_nhanh DESC
      `
    );

    const rows = result.rows;
    if (rows.length === 0) return [];

    const metas = await prisma.branchMeta
      .findMany({
        where: {
          maChiNhanh: { in: rows.map((r) => BigInt(r.ma_chi_nhanh)) },
        },
      })
      .catch(() => []);
    const metaMap = new Map(metas.map((m) => [String(m.maChiNhanh), m]));
    const nowIso = new Date().toISOString();

    return rows.map((row) => {
      const meta = metaMap.get(String(row.ma_chi_nhanh));
      return {
        id: String(row.ma_chi_nhanh),
        name: row.ten_chi_nhanh,
        address: row.dia_chi,
        phone: row.so_dien_thoai ?? '',
        is_active: row.trang_thai ? '1' : '0',
        created_at: meta?.createdAt ? meta.createdAt.toISOString() : nowIso,
        updated_at: meta?.updatedAt ? meta.updatedAt.toISOString() : nowIso,
      };
    });
  }

  async getBranchById(rawId) {
    const branchId = parsePositiveInt(rawId, 'id');
    const result = await db.query(
      `
        SELECT ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai
        FROM public.chinhanh
        WHERE ma_chi_nhanh = $1
      `,
      [branchId]
    );

    if (result.rows.length === 0) {
      throw createSheetError('Không tìm thấy chi nhánh', 9992, 404);
    }

    const meta = await prisma.branchMeta
      .findUnique({
        where: { maChiNhanh: BigInt(branchId) },
      })
      .catch(() => null);

    return formatBranchDetail(result.rows[0], meta);
  }

  async updateBranch(rawId, body = {}) {
    const branchId = parsePositiveInt(rawId, 'id');
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createSheetError('Kiểu dữ liệu payload không hợp lệ', 1003, 400);
    }
    if (body.name === undefined && body.address === undefined && body.phone === undefined) {
      throw createSheetError('Thiếu dữ liệu cập nhật chi nhánh', 1002, 400);
    }
    const name = parseOptionalNonEmptyString(body.name, 'name', 100);
    const address = parseOptionalNonEmptyString(body.address, 'address', 255);
    const phone = validateBranchPhone(body.phone, false);

    const existingRes = await db.query(
      `
        SELECT ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai
        FROM public.chinhanh
        WHERE ma_chi_nhanh = $1
      `,
      [branchId]
    );
    if (existingRes.rows.length === 0) {
      throw createSheetError('Không tìm thấy chi nhánh', 9992, 404);
    }

    const existing = existingRes.rows[0];
    const nextName = name !== undefined ? name : existing.ten_chi_nhanh;
    const nextAddress = address !== undefined ? address : existing.dia_chi;
    const nextPhone = phone !== undefined ? phone : existing.so_dien_thoai;

    if (name !== undefined) {
      const dupRes = await db.query(
        'SELECT ma_chi_nhanh FROM public.chinhanh WHERE LOWER(TRIM(ten_chi_nhanh)) = LOWER($1) AND ma_chi_nhanh <> $2 LIMIT 1',
        [nextName, branchId]
      );
      if (dupRes.rows.length > 0) {
        throw createSheetError('Tên chi nhánh đã tồn tại', 9996, 409);
      }
    }

    const updatedRes = await db.query(
      `
        UPDATE public.chinhanh
        SET ten_chi_nhanh = $1, dia_chi = $2, so_dien_thoai = $3
        WHERE ma_chi_nhanh = $4
        RETURNING ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai
      `,
      [nextName, nextAddress, nextPhone, branchId]
    );

    const meta = await prisma.branchMeta
      .upsert({
        where: { maChiNhanh: BigInt(branchId) },
        create: { maChiNhanh: BigInt(branchId) },
        update: { updatedAt: new Date() },
      })
      .catch(() => null);

    return formatBranchDetail(updatedRes.rows[0], meta);
  }

  async deleteBranch(rawId) {
    const branchId = parsePositiveInt(rawId, 'id');

    const existingRes = await db.query(
      'SELECT ma_chi_nhanh FROM public.chinhanh WHERE ma_chi_nhanh = $1',
      [branchId]
    );
    if (existingRes.rows.length === 0) {
      throw createSheetError('Không tìm thấy chi nhánh', 9992, 404);
    }

    const [deptRes, roomRes, staffRes] = await Promise.all([
      db.query('SELECT COUNT(*)::int AS cnt FROM public.khoaphong WHERE ma_chi_nhanh = $1', [branchId]),
      db.query('SELECT COUNT(*)::int AS cnt FROM public.phongkham WHERE ma_chi_nhanh = $1', [branchId]),
      db.query('SELECT COUNT(*)::int AS cnt FROM public.nhanvien WHERE ma_chi_nhanh = $1', [branchId]),
    ]);

    if (deptRes.rows[0].cnt > 0 || roomRes.rows[0].cnt > 0 || staffRes.rows[0].cnt > 0) {
      throw createSheetError('Chi nhánh đang có khoa/phòng/nhân viên trực thuộc', 1009);
    }

    try {
      await db.query('DELETE FROM public.chinhanh WHERE ma_chi_nhanh = $1', [branchId]);
    } catch (err) {
      if (err.code === '23503') {
        throw createSheetError('Chi nhánh đang có khoa/phòng/nhân viên trực thuộc', 1009);
      }
      throw err;
    }

    await prisma.branchMeta
      .deleteMany({
        where: { maChiNhanh: BigInt(branchId) },
      })
      .catch(() => null);

    return {};
  }

  // =========================================================================
  // 2. DEPARTMENTS (15_12 Main DB public.khoaphong)
  // =========================================================================

  async createDepartment(body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createSheetError('Kiểu dữ liệu payload không hợp lệ', 1003, 400);
    }
    const name = requireNonEmptyString(body.name, 'name', 100);
    if (body.branch_id === undefined || body.branch_id === null || body.branch_id === '') {
      throw createSheetError('Thiếu tham số bắt buộc: branch_id', 1002, 400);
    }
    const branchId = parsePositiveBodyInt(body.branch_id, 'branch_id');
    const description = parseOptionalDescription(body.description);
    const loaiKhoa = parseOptionalNonEmptyString(body.type || body.loai_khoa, 'loai_khoa', 100) || 'Lâm sàng';

    const branchRes = await db.query(
      'SELECT ma_chi_nhanh FROM public.chinhanh WHERE ma_chi_nhanh = $1',
      [branchId]
    );
    if (branchRes.rows.length === 0) {
      throw createSheetError('Chi nhánh không tồn tại', 9992, 404);
    }

    const row = await withDeptCreationLock(`${branchId}:${name.toLowerCase()}`, async () => {
      const dupRes = await db.query(
        'SELECT ma_khoa_phong FROM public.khoaphong WHERE ma_chi_nhanh = $1 AND LOWER(TRIM(ten_khoa_phong)) = LOWER($2) LIMIT 1',
        [branchId, name]
      );
      if (dupRes.rows.length > 0) {
        throw createSheetError('Khoa/phòng ban đã tồn tại trong chi nhánh này', 9996, 409);
      }

      const ins = await db.query(
        `INSERT INTO public.khoaphong (ten_khoa_phong, loai_khoa, mo_ta, ma_chi_nhanh)
         VALUES ($1, $2, $3, $4)
         RETURNING ma_khoa_phong, ten_khoa_phong, loai_khoa, mo_ta, ma_chi_nhanh`,
        [name, loaiKhoa, description !== undefined ? description : null, branchId]
      );
      return ins.rows[0];
    });

    await notificationsService
      .notifyAdmins({
        title: `Khởi tạo khoa chuyên môn mới: ${row.ten_khoa_phong}`,
        message: `Khoa KH-${String(row.ma_khoa_phong).padStart(3, '0')} (${row.ten_khoa_phong}) đã được thêm vào Cơ sở CS-${row.ma_chi_nhanh}.`,
        type: 'TOPOLOGY',
        data: { department_id: Number(row.ma_khoa_phong), branch_id: Number(row.ma_chi_nhanh) },
      })
      .catch(() => null);

    return {
      id: Number(row.ma_khoa_phong),
      name: row.ten_khoa_phong,
      type: row.loai_khoa,
      branch_id: Number(row.ma_chi_nhanh),
      description: row.mo_ta ?? null,
      created_at: new Date().toISOString(),
    };
  }

  async listDepartments(query = {}) {
    const conditions = [];
    const params = [];
    if (query.branch_id !== undefined && query.branch_id !== '') {
      const branchId = parsePositiveInt(query.branch_id, 'branch_id');
      params.push(branchId);
      conditions.push(`ma_chi_nhanh = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    let limitClause = '';
    const hasPage = query.page !== undefined && query.page !== '';
    const hasLimit = query.limit !== undefined && query.limit !== '';
    if (hasPage || hasLimit) {
      const page = hasPage ? parsePositiveInt(query.page, 'page') : 1;
      const limit = hasLimit ? parsePositiveInt(query.limit, 'limit') : 50;
      if (limit > 200) {
        throw createSheetError('limit không được vượt quá 200', 1004, 400);
      }
      const offset = (page - 1) * limit;
      params.push(limit, offset);
      limitClause = `LIMIT $${params.length - 1} OFFSET $${params.length}`;
    }

    const res = await db.query(
      `SELECT ma_khoa_phong, ten_khoa_phong, loai_khoa, mo_ta, ma_chi_nhanh
       FROM public.khoaphong
       ${whereSql}
       ORDER BY ma_khoa_phong DESC
       ${limitClause}`,
      params
    );

    const nowIso = new Date().toISOString();
    return res.rows.map((d) => ({
      id: Number(d.ma_khoa_phong),
      name: d.ten_khoa_phong,
      type: d.loai_khoa,
      branch_id: Number(d.ma_chi_nhanh),
      description: d.mo_ta ?? null,
      created_at: nowIso,
    }));
  }

  async getDepartmentById(rawId) {
    const deptId = parsePositiveInt(rawId, 'id');
    const res = await db.query(
      'SELECT ma_khoa_phong, ten_khoa_phong, loai_khoa, mo_ta, ma_chi_nhanh FROM public.khoaphong WHERE ma_khoa_phong = $1 LIMIT 1',
      [deptId]
    );
    if (!res.rows[0]) {
      throw createSheetError('Không tìm thấy khoa/phòng ban', 9992, 404);
    }

    return formatDepartmentDetail(res.rows[0]);
  }

  async updateDepartment(rawId, body = {}) {
    const deptId = parsePositiveInt(rawId, 'id');
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createSheetError('Kiểu dữ liệu payload không hợp lệ', 1003, 400);
    }
    if (
      body.name === undefined &&
      body.description === undefined &&
      body.branch_id === undefined &&
      body.type === undefined &&
      body.loai_khoa === undefined
    ) {
      throw createSheetError('Thiếu dữ liệu cập nhật khoa/phòng ban', 1002, 400);
    }
    const existingRes = await db.query(
      'SELECT ma_khoa_phong, ten_khoa_phong, loai_khoa, mo_ta, ma_chi_nhanh FROM public.khoaphong WHERE ma_khoa_phong = $1 LIMIT 1',
      [deptId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw createSheetError('Không tìm thấy khoa/phòng ban', 9992, 404);
    }

    const name = parseOptionalNonEmptyString(body.name, 'name', 100);
    const description = parseOptionalDescription(body.description);
    const loaiKhoa = parseOptionalNonEmptyString(body.type || body.loai_khoa, 'loai_khoa', 100);

    let targetBranchId = Number(existing.ma_chi_nhanh);
    if (body.branch_id !== undefined) {
      const newBranchId = parsePositiveBodyInt(body.branch_id, 'branch_id');
      if (newBranchId !== targetBranchId) {
        const branchRes = await db.query(
          'SELECT ma_chi_nhanh FROM public.chinhanh WHERE ma_chi_nhanh = $1',
          [newBranchId]
        );
        if (branchRes.rows.length === 0) {
          throw createSheetError('Chi nhánh không tồn tại', 9992, 404);
        }
        targetBranchId = newBranchId;
      }
    }

    const targetName = name !== undefined ? name : existing.ten_khoa_phong;
    const targetLoai = loaiKhoa !== undefined ? loaiKhoa : existing.loai_khoa;
    const targetMoTa = description !== undefined ? description : existing.mo_ta;

    if (name !== undefined || body.branch_id !== undefined) {
      const dupRes = await db.query(
        'SELECT ma_khoa_phong FROM public.khoaphong WHERE ma_chi_nhanh = $1 AND LOWER(TRIM(ten_khoa_phong)) = LOWER($2) AND ma_khoa_phong <> $3 LIMIT 1',
        [targetBranchId, targetName, deptId]
      );
      if (dupRes.rows.length > 0) {
        throw createSheetError('Khoa/phòng ban đã tồn tại trong chi nhánh này', 9996, 409);
      }
    }

    try {
      const updRes = await db.query(
        `UPDATE public.khoaphong
         SET ten_khoa_phong = $1, loai_khoa = $2, mo_ta = $3, ma_chi_nhanh = $4
         WHERE ma_khoa_phong = $5
         RETURNING ma_khoa_phong, ten_khoa_phong, loai_khoa, mo_ta, ma_chi_nhanh`,
        [targetName, targetLoai, targetMoTa, targetBranchId, deptId]
      );
      return formatDepartmentDetail(updRes.rows[0]);
    } catch (err) {
      if (err.code === '23503') {
        throw createSheetError('Không thể đổi chi nhánh vì khoa đang có phòng khám hoặc nhân viên trực thuộc', 1009, 409);
      }
      throw err;
    }
  }

  async deleteDepartment(rawId) {
    const deptId = parsePositiveInt(rawId, 'id');
    const existingRes = await db.query(
      'SELECT ma_khoa_phong FROM public.khoaphong WHERE ma_khoa_phong = $1 LIMIT 1',
      [deptId]
    );
    if (!existingRes.rows[0]) {
      throw createSheetError('Không tìm thấy khoa/phòng ban', 9992, 404);
    }

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE public.nhanvien SET ma_phong_kham = NULL, ma_khoa_phong = NULL WHERE ma_khoa_phong = $1', [deptId]);
      await client.query('UPDATE public.phongkham SET ma_khoa_phong = NULL WHERE ma_khoa_phong = $1', [deptId]);
      await client.query('DELETE FROM public.khoaphong WHERE ma_khoa_phong = $1', [deptId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      if (err.code === '23503') {
        throw createSheetError('Khoa/phòng ban đang có dữ liệu liên kết, không thể xóa', 1009, 409);
      }
      throw err;
    } finally {
      client.release();
    }

    return {};
  }

  // =========================================================================
  // 3. ROOMS (15_12 Main DB public.phongkham với ma_khoa_phong)
  // =========================================================================

  async createRoom(body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createSheetError('Kiểu dữ liệu payload không hợp lệ', 1003, 400);
    }
    const name = requireNonEmptyString(body.name, 'name', 100);
    if (body.department_id === undefined || body.department_id === null || body.department_id === '') {
      throw createSheetError('Thiếu tham số bắt buộc: department_id', 1002, 400);
    }
    const deptId = parsePositiveBodyInt(body.department_id, 'department_id');
    const description = parseOptionalDescription(body.description);

    const deptRes = await db.query(
      'SELECT ma_khoa_phong, ma_chi_nhanh FROM public.khoaphong WHERE ma_khoa_phong = $1 LIMIT 1',
      [deptId]
    );
    const dept = deptRes.rows[0];
    if (!dept) {
      throw createSheetError('Khoa/phòng ban không tồn tại', 9992, 404);
    }

    const branchId = Number(dept.ma_chi_nhanh);
    const dupInBranch = await db.query(
      'SELECT ma_phong_kham FROM public.phongkham WHERE ma_chi_nhanh = $1 AND LOWER(TRIM(ten_phong_kham)) = LOWER($2) LIMIT 1',
      [branchId, name]
    );
    if (dupInBranch.rows.length > 0) {
      throw createSheetError('Phòng khám đã tồn tại trong chi nhánh này', 9996, 409);
    }

    let row;
    try {
      const insertRes = await db.query(
        `
          INSERT INTO public.phongkham (ma_chi_nhanh, ma_khoa_phong, ten_phong_kham)
          VALUES ($1, $2, $3)
          RETURNING ma_phong_kham, ma_chi_nhanh, ma_khoa_phong, ten_phong_kham
        `,
        [branchId, deptId, name]
      );
      row = insertRes.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw createSheetError('Phòng khám đã tồn tại trong chi nhánh này', 9996, 409);
      }
      if (err.code === '23503') {
        throw createSheetError('Chi nhánh hoặc khoa không tồn tại', 9992, 404);
      }
      throw err;
    }

    const meta = await prisma.roomMeta
      .upsert({
        where: { maPhongKham: BigInt(row.ma_phong_kham) },
        create: {
          maPhongKham: BigInt(row.ma_phong_kham),
          departmentId: deptId,
          description: description !== undefined ? description : null,
        },
        update: {
          departmentId: deptId,
          description: description !== undefined ? description : null,
        },
      })
      .catch(() => null);

    await notificationsService
      .notifyAdmins({
        title: `Khởi tạo phòng khám mới: ${row.ten_phong_kham}`,
        message: `Phòng khám PK-${String(row.ma_phong_kham).padStart(3, '0')} (${row.ten_phong_kham}) đã được thêm vào Khoa KH-${row.ma_khoa_phong}.`,
        type: 'TOPOLOGY',
        data: { room_id: Number(row.ma_phong_kham), department_id: Number(row.ma_khoa_phong) },
      })
      .catch(() => null);

    return {
      id: Number(row.ma_phong_kham),
      name: row.ten_phong_kham,
      department_id: Number(row.ma_khoa_phong),
      branch_id: Number(row.ma_chi_nhanh),
      description: meta?.description ?? description ?? null,
      created_at: meta?.createdAt ? meta.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  async listRooms(query = {}) {
    const conditions = [];
    const params = [];
    if (query.department_id !== undefined && query.department_id !== '') {
      params.push(parsePositiveInt(query.department_id, 'department_id'));
      conditions.push(`ma_khoa_phong = $${params.length}`);
    }
    if (query.branch_id !== undefined && query.branch_id !== '') {
      params.push(parsePositiveInt(query.branch_id, 'branch_id'));
      conditions.push(`ma_chi_nhanh = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT ma_phong_kham, ma_chi_nhanh, ma_khoa_phong, ten_phong_kham
       FROM public.phongkham
       ${whereSql}
       ORDER BY ma_phong_kham DESC`,
      params
    );
    const rows = result.rows;
    if (rows.length === 0) return [];

    const metas = await prisma.roomMeta
      .findMany({
        where: {
          maPhongKham: { in: rows.map((r) => BigInt(r.ma_phong_kham)) },
        },
      })
      .catch(() => []);
    const metaMap = new Map(metas.map((m) => [String(m.maPhongKham), m]));
    const nowIso = new Date().toISOString();

    return rows.map((row) => {
      const meta = metaMap.get(String(row.ma_phong_kham));
      const deptId = row.ma_khoa_phong !== null && row.ma_khoa_phong !== undefined
        ? Number(row.ma_khoa_phong)
        : meta?.departmentId ?? null;
      return {
        id: Number(row.ma_phong_kham),
        name: row.ten_phong_kham,
        department_id: deptId !== null && deptId !== undefined ? Number(deptId) : null,
        branch_id: Number(row.ma_chi_nhanh),
        description: meta?.description ?? null,
        created_at: meta?.createdAt ? meta.createdAt.toISOString() : nowIso,
      };
    });
  }

  async getRoomById(rawId) {
    const roomId = parsePositiveInt(rawId, 'id');
    const result = await db.query(
      `
        SELECT ma_phong_kham, ma_chi_nhanh, ma_khoa_phong, ten_phong_kham
        FROM public.phongkham
        WHERE ma_phong_kham = $1
      `,
      [roomId]
    );
    if (result.rows.length === 0) {
      throw createSheetError('Không tìm thấy phòng khám', 9992, 404);
    }

    const meta = await prisma.roomMeta
      .findUnique({
        where: { maPhongKham: BigInt(roomId) },
      })
      .catch(() => null);

    return formatRoomDetail(result.rows[0], meta);
  }

  async updateRoom(rawId, body = {}) {
    const roomId = parsePositiveInt(rawId, 'id');
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw createSheetError('Kiểu dữ liệu payload không hợp lệ', 1003, 400);
    }
    if (body.name === undefined && body.description === undefined && body.department_id === undefined) {
      throw createSheetError('Thiếu dữ liệu cập nhật phòng khám', 1002, 400);
    }

    const existingRes = await db.query(
      `
        SELECT ma_phong_kham, ma_chi_nhanh, ma_khoa_phong, ten_phong_kham
        FROM public.phongkham
        WHERE ma_phong_kham = $1
      `,
      [roomId]
    );
    if (existingRes.rows.length === 0) {
      throw createSheetError('Không tìm thấy phòng khám', 9992, 404);
    }

    const existing = existingRes.rows[0];
    const existingMeta = await prisma.roomMeta
      .findUnique({
        where: { maPhongKham: BigInt(roomId) },
      })
      .catch(() => null);

    const name = parseOptionalNonEmptyString(body.name, 'name', 100);
    const description = parseOptionalDescription(body.description);

    let nextBranchId = Number(existing.ma_chi_nhanh);
    let nextDeptId =
      existing.ma_khoa_phong !== null && existing.ma_khoa_phong !== undefined
        ? Number(existing.ma_khoa_phong)
        : existingMeta?.departmentId ?? null;

    if (body.department_id !== undefined) {
      if (body.department_id === null) {
        throw createSheetError('department_id không được null', 1004, 400);
      }
      const parsedDeptId = parsePositiveBodyInt(body.department_id, 'department_id');
      const deptRes = await db.query(
        'SELECT ma_khoa_phong, ma_chi_nhanh FROM public.khoaphong WHERE ma_khoa_phong = $1 LIMIT 1',
        [parsedDeptId]
      );
      if (!deptRes.rows[0]) {
        throw createSheetError('Khoa/phòng ban không tồn tại', 9992, 404);
      }
      nextBranchId = Number(deptRes.rows[0].ma_chi_nhanh);
      nextDeptId = parsedDeptId;
    }

    const nextName = name !== undefined ? name : existing.ten_phong_kham;
    const nextDescription = description !== undefined ? description : existingMeta?.description ?? null;

    let updatedRow;
    try {
      const updatedRes = await db.query(
        `
          UPDATE public.phongkham
          SET ten_phong_kham = $1, ma_chi_nhanh = $2, ma_khoa_phong = $3
          WHERE ma_phong_kham = $4
          RETURNING ma_phong_kham, ma_chi_nhanh, ma_khoa_phong, ten_phong_kham
        `,
        [nextName, nextBranchId, nextDeptId, roomId]
      );
      updatedRow = updatedRes.rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw createSheetError('Phòng khám đã tồn tại trong chi nhánh này', 9996, 409);
      }
      if (err.code === '23503') {
        throw createSheetError('Chi nhánh/khoa không tồn tại hoặc có nhân viên đang gán vào phòng khám này', 1009, 409);
      }
      throw err;
    }

    const meta = await prisma.roomMeta
      .upsert({
        where: { maPhongKham: BigInt(roomId) },
        create: {
          maPhongKham: BigInt(roomId),
          departmentId: nextDeptId,
          description: nextDescription,
        },
        update: {
          departmentId: nextDeptId,
          description: nextDescription,
        },
      })
      .catch(() => null);

    return formatRoomDetail(updatedRow, meta);
  }

  async deleteRoom(rawId) {
    const roomId = parsePositiveInt(rawId, 'id');
    const existingRes = await db.query(
      'SELECT ma_phong_kham FROM public.phongkham WHERE ma_phong_kham = $1',
      [roomId]
    );
    if (existingRes.rows.length === 0) {
      throw createSheetError('Không tìm thấy phòng khám', 9992, 404);
    }

    const sessionRes = await db.query(
      'SELECT COUNT(*)::int AS cnt FROM public.phienkham WHERE ma_phong_kham = $1',
      [roomId]
    );
    if (sessionRes.rows[0].cnt > 0) {
      throw createSheetError('Phòng khám đang có phiên khám liên kết', 1010, 409);
    }

    await db.query('UPDATE public.nhanvien SET ma_phong_kham = NULL WHERE ma_phong_kham = $1', [roomId]);
    await prisma.staffAssignmentMeta
      .updateMany({
        where: { roomId: BigInt(roomId) },
        data: { roomId: null },
      })
      .catch(() => null);

    try {
      await db.query('DELETE FROM public.phongkham WHERE ma_phong_kham = $1', [roomId]);
    } catch (err) {
      if (err.code === '23503') {
        throw createSheetError('Phòng khám đang được sử dụng', 1010, 409);
      }
      throw err;
    }

    await prisma.roomMeta
      .deleteMany({
        where: { maPhongKham: BigInt(roomId) },
      })
      .catch(() => null);

    return {};
  }
}

module.exports = new TopologyService();
