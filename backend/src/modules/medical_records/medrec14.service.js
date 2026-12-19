const db = require('../../config/db');
const { createBusinessError, parsePositiveRecordId } = require('./medical_records.helper');

class Medrec14Service {
  /**
   * medrec14: Hủy (xóa mềm) hồ sơ bệnh án theo 14_12 (fn_huy_ho_so).
   * Hồ sơ bệnh án phải lưu trữ lâu dài theo quy định, chuyển trang_thai = 'cancelled'
   * và ghi nhận ma_nguoi_huy (FK nguoi.ma_nguoi), thoi_diem_huy, ly_do_huy.
   */
  async deleteMedicalRecord(idParam, user = null, body = {}) {
    const recordId = parsePositiveRecordId(idParam);
    const maNguoiHuy = user?.ma_nguoi ? Number(user.ma_nguoi) : null;
    if (!maNguoiHuy) {
      throw createBusinessError('Không xác định được người thực hiện hủy hồ sơ', 3003, 401);
    }

    const rawReason = body?.ly_do ?? body?.reason ?? body?.ly_do_huy ?? null;
    const lyDo =
      typeof rawReason === 'string' && rawReason.trim() !== '' ? rawReason.trim().slice(0, 500) : null;

    const res = await db.query(
      'SELECT public.fn_huy_ho_so($1, $2, $3) AS cancelled',
      [recordId, maNguoiHuy, lyDo]
    );

    if (!res.rows[0]?.cancelled) {
      throw createBusinessError('Medical record not found', 4001, 404);
    }

    return {
      medical_record_id: recordId,
      status: 'cancelled',
      cancelled_by: maNguoiHuy,
      reason: lyDo,
    };
  }
}

module.exports = new Medrec14Service();


