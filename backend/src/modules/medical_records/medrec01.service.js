const db = require('../../config/db');

const DB_TYPE_TO_API = {
  CHON_MOT: 'radio',
  CHON_NHIEU: 'checkbox',
  CO_KHONG: 'radio',
  CHU: 'text',
  SO: 'number',
  NGAY: 'date',
};

function flattenClassifyFormJson(formJson, { includeOptionalFreeText = false } = {}) {
  if (!formJson || !Array.isArray(formJson.phan)) {
    return [];
  }
  const result = [];
  for (const section of formJson.phan) {
    const questions = Array.isArray(section.cau_hoi) ? section.cau_hoi : [];
    for (const q of questions) {
      let options = Array.isArray(q.lua_chon)
        ? q.lua_chon.map((opt, idx) => ({
            id: idx + 1,
            option_text: opt.noi_dung,
            option_value: opt.ma_code,
          }))
        : [];
      if (q.loai === 'CO_KHONG' && options.length === 0) {
        options = [
          { id: 1, option_text: 'Có', option_value: 'true' },
          { id: 2, option_text: 'Không', option_value: 'false' },
        ];
      }
      if (!includeOptionalFreeText && !q.bat_buoc && options.length === 0) {
        continue;
      }
      result.push({
        question_id: q.ma_code,
        ma_cau_hoi: q.ma_cau_hoi,
        question_text: q.noi_dung,
        type_question: DB_TYPE_TO_API[q.loai] || 'text',
        db_type: q.loai,
        is_required: Boolean(q.bat_buoc),
        section_id: section.ma_phan,
        section_title: section.tieu_de,
        options,
      });
    }
  }
  return result;
}

class Medrec01Service {
  async getRawClassifyForm() {
    const res = await db.query('SELECT public.fn_bo_cau_hoi_phan_loai() AS form_json');
    return res.rows[0]?.form_json || null;
  }

  /**
   * medrec01: Lấy danh sách câu hỏi phân loại bệnh án từ Main DB (14_12 fn_bo_cau_hoi_phan_loai)
   */
  async getClassifyQuestions(options = {}) {
    const formJson = await this.getRawClassifyForm();
    return flattenClassifyFormJson(formJson, options);
  }
}

module.exports = new Medrec01Service();
module.exports.flattenClassifyFormJson = flattenClassifyFormJson;


