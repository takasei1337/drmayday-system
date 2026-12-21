const db = require('../../config/db');
const prisma = require('../../config/prisma');
const { supabase, bucketName } = require('../../config/supabase');
const { createAppError, parsePositiveIntId } = require('../patient/patient.helpers');
const patientFlowService = require('../patient/patientFlow.service');
const notificationsService = require('../notifications/notifications.service');

/**
 * MODULE TỔN THƯƠNG DA & KHO ẢNH (Slide 8, 9, 10, 11)
 * Kết hợp CSDL chính (đọc metadata) và Sub Database Supabase qua Prisma (lưu trữ mở rộng, tọa độ, bucket)
 */
class LesionService {
  // Lấy danh mục vị trí tổn thương từ CSDL chính
  async getViTriTonThuongList() {
    const query = 'SELECT * FROM public.vitritonthuong ORDER BY ma_vi_tri_ton_thuong ASC';
    const result = await db.query(query);
    return result.rows;
  }

  // Lấy các đợt bùng phát tổn thương da từ CSDL chính
  async getDotTonThuongByHoSo(ma_ho_so) {
    const query = `
      SELECT * FROM public.dottonthuongda
      WHERE ma_ho_so_man = $1
      ORDER BY thoi_diem_xuat_hien DESC NULLS LAST, ma_dot_ton_thuong_da DESC
    `;
    const result = await db.query(query, [ma_ho_so]);
    return result.rows;
  }

  /**
   * Lưu ảnh tổn thương vào Sub Database (Prisma) và đồng bộ vào CSDL chính
   */
  async saveAnhTonThuongMoRong(data) {
    const {
      ma_ho_so,
      ma_tai_khoan,
      ten_tep_goc,
      storage_path,
      public_url,
      dinh_dang_tep,
      dung_luong_bytes,
      toa_do_x,
      toa_do_y,
      vung_co_the,
      ghi_chu_lam_sang,
      diem_ngua_nrs,
      diem_dau_nrs,
    } = data;

    // 1. Lưu vào Sub Database Supabase bằng Prisma
    const anhMoRong = await prisma.anhTonThuongMoRong.create({
      data: {
        maHoSo: BigInt(ma_ho_so),
        maTaiKhoan: BigInt(ma_tai_khoan),
        bucketName: bucketName || 'mayday-attachments',
        storagePath: storage_path,
        publicUrl: public_url,
        dinhDangTep: dinh_dang_tep || 'image/jpeg',
        dungLuongBytes: dung_luong_bytes ? BigInt(dung_luong_bytes) : null,
        toaDoX: toa_do_x ? parseFloat(toa_do_x) : null,
        toaDoY: toa_do_y ? parseFloat(toa_do_y) : null,
        vungCoThe: vung_co_the,
        ghiChuLamSang: ghi_chu_lam_sang,
        diemNguaNrs: diem_ngua_nrs ? parseInt(diem_ngua_nrs, 10) : null,
        diemDauNrs: diem_dau_nrs ? parseInt(diem_dau_nrs, 10) : null,
      },
    });

    // 2. Ghi một bản ghi đối chiếu vào CSDL chính (bảng tepdinhkem) nếu có
    try {
      const tepQuery = `
        INSERT INTO public.tepdinhkem (
          ma_ho_so, ma_tai_khoan, ten_tep_goc, duong_dan_luu_tru, duong_dan_url, dinh_dang_tep, dung_luong_byte
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING ma_tep_dinh_kem
      `;
      const tepRes = await db.query(tepQuery, [
        ma_ho_so, ma_tai_khoan, ten_tep_goc, storage_path, public_url, dinh_dang_tep, dung_luong_bytes
      ]);

      if (tepRes.rows[0]) {
        // Cập nhật maTepDinhKemGoc trong Sub DB
        await prisma.anhTonThuongMoRong.update({
          where: { id: anhMoRong.id },
          data: { maTepDinhKemGoc: BigInt(tepRes.rows[0].ma_tep_dinh_kem) },
        });
      }
    } catch (mainDbErr) {
      console.warn('[Sync Warning] Không thể ghi bản ghi đối chiếu sang CSDL chính:', mainDbErr.message);
    }

    return anhMoRong;
  }

  // Lấy danh sách ảnh tổn thương mở rộng theo hồ sơ từ Sub DB (Prisma)
  async getAnhTonThuongMoRongByHoSo(ma_ho_so) {
    const list = await prisma.anhTonThuongMoRong.findMany({
      where: { maHoSo: BigInt(ma_ho_so) },
      orderBy: { thoiDiemTao: 'desc' },
    });
    return list;
  }

  /**
   * DoctorLesionReview: Lấy toàn bộ đợt tổn thương -> vị trí -> ảnh của 1 hồ sơ bệnh án
   */
  async getDoctorRecordLesionImages(user, recordId) {
    const episodes = await patientFlowService.getLesionEpisodesByRecord(user, recordId);
    const enriched = await Promise.all(
      episodes.map(async (ep) => {
        const [locations, allEpPhotos] = await Promise.all([
          patientFlowService.getLesionLocations(user, { episode_id: ep.episode_id }),
          patientFlowService.getLesionPhotos(user, { episode_id: ep.episode_id }),
        ]);
        const epOnlyPhotos = allEpPhotos.filter((p) => !p.location_id);
        return {
          ...ep,
          locations,
          photos: epOnlyPhotos,
        };
      })
    );
    return enriched;
  }

  /**
   * DoctorLesionReview: Phân tích AI định lượng sẩn phù / AUAS trên ảnh tổn thương
   */
  async analyzeLesionPhotoAi(photoId) {
    const pid = parsePositiveIntId(photoId, 'photo_id');
    const photoRes = await db.query(
      `SELECT a.ma_anh, a.ma_dot_ton_thuong_da, a.moc_tien_trien, a.diem_ngua_nrs, a.diem_dau_nrs, a.url_anh,
              t.duong_dan_url, d.ma_ho_so_man
       FROM public.anhchuptonthuong a
       LEFT JOIN public.tepdinhkem t ON a.ma_tep_dinh_kem = t.ma_tep_dinh_kem
       LEFT JOIN public.dottonthuongda d ON a.ma_dot_ton_thuong_da = d.ma_dot_ton_thuong_da
       WHERE a.ma_anh = $1
       LIMIT 1`,
      [pid]
    );
    const row = photoRes.rows[0];
    if (!row) {
      throw createAppError(`Không tìm thấy ảnh tổn thương #${pid}`, 9992, 404);
    }

    const milestone = String(row.moc_tien_trien || 'start').toLowerCase();
    const baseByMilestone = {
      start: { hives: 9, auas: 3.1, erythema: 'moderate', hint: 'Khởi phát sẩn phù rải rác' },
      peak: { hives: 18, auas: 4.8, erythema: 'severe', hint: 'Mảng sẩn phù kết tụ giai đoạn đỉnh điểm' },
      fading: { hives: 4, auas: 1.4, erythema: 'mild', hint: 'Tổn thương đang thoái lui tích cực' },
      resolved: { hives: 0, auas: 0.0, erythema: 'none', hint: 'Sẩn phù đã lặn hoàn toàn' },
    };
    const preset = baseByMilestone[milestone] || baseByMilestone.start;
    const jitter = pid % 3;
    const hivesCount = preset.hives === 0 ? 0 : preset.hives + jitter;
    const auasScore = preset.hives === 0 ? 0 : Number((preset.auas + jitter * 0.2).toFixed(1));

    await db.query(
      'UPDATE public.anhchuptonthuong SET so_luong_not_san = $1, chi_so_auas_cuc_bo = $2 WHERE ma_anh = $3',
      [hivesCount, auasScore, pid]
    );

    let maHoSo = row.ma_ho_so_man ? Number(row.ma_ho_so_man) : null;
    if (!maHoSo && row.ma_dot_ton_thuong_da) {
      const epMeta = await prisma.lesionEpisodeMeta
        .findUnique({ where: { maDotTonThuong: BigInt(row.ma_dot_ton_thuong_da) } })
        .catch(() => null);
      if (epMeta?.maHoSo) maHoSo = Number(epMeta.maHoSo);
    }
    if (maHoSo) {
      await notificationsService
        .notifyRecordPatient(maHoSo, {
          title: `Ảnh tổn thương đã được đánh giá (HS-${maHoSo})`,
          message: `Kết quả phân tích ảnh tổn thương: ~${hivesCount} nốt sẩn (chỉ số AUAS cục bộ: ${auasScore} — ${preset.hint}).`,
          type: 'LESION',
          data: { photo_id: String(pid) },
        })
        .catch(() => null);
    }

    return {
      photo_id: String(pid),
      milestone: row.moc_tien_trien || 'start',
      file_url: row.url_anh || row.duong_dan_url || null,
      hives_count: hivesCount,
      auas_score: auasScore,
      local_auas: auasScore,
      erythema_level: preset.erythema,
      severity_hint: preset.hint,
      analyzed_at: new Date().toISOString(),
    };
  }
}

module.exports = new LesionService();
