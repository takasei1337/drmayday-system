import { getStoredUser } from "./apiClient.js";

const STORAGE_KEY = "drmayday_fe_mock_state_v3";

function isoDaysAgo(daysAgo, hour = 9, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateDaysAgo(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function createInitialState() {
  return {
    nextIds: {
      user: 400,
      branch: 10,
      department: 20,
      room: 30,
      record: 1060,
      session: 200,
      lab: 300,
      rx: 400,
      episode: 500,
      location: 600,
      photo: 700,
      notif: 800,
      section: 900,
      question: 1000,
      template: 50,
    },
    users: [
      {
        user_id: 101,
        employee_code: "AD-101",
        full_name: "ThS. Trần Minh Quân",
        phone: "0901000001",
        gender: "male",
        role_id: 1,
        role_name: "admin",
        specialty: "Quản trị hệ thống y tế",
        branch_id: 1,
        department_id: null,
        room_id: null,
        is_active: 1,
      },
      {
        user_id: 201,
        employee_code: "BS-201",
        full_name: "TS.BS. Nguyễn Văn Hùng",
        phone: "0902000001",
        gender: "male",
        role_id: 2,
        role_name: "bac_si",
        specialty: "Dị ứng & Miễn dịch lâm sàng",
        branch_id: 1,
        department_id: 2,
        room_id: 2,
        is_active: 1,
      },
      {
        user_id: 202,
        employee_code: "BS-202",
        full_name: "ThS.BS. Lê Thị Mai",
        phone: "0902000002",
        gender: "female",
        role_id: 2,
        role_name: "bac_si",
        specialty: "Da liễu tổng quát",
        branch_id: 1,
        department_id: 1,
        room_id: 1,
        is_active: 1,
      },
      {
        user_id: 301,
        employee_code: "BN-301",
        full_name: "Nguyễn Thị Mai",
        phone: "0912345678",
        gender: "female",
        year_of_birth: 1994,
        date_of_birth: "1994-05-18",
        career: "Can bo cong chuc",
        ethnic: "Kinh",
        health_insurance_number: "DN4010123456789",
        health_insurance_validate: "2027-12-31",
        city_address: "Thành phố Hà Nội",
        commune_address: "Phường Phương Mai",
        hamlet_address: "Số 15A Phương Mai, Đống Đa",
        next_of_kin_name: "Nguyễn Văn Bình",
        next_of_kin_phone: "0988111222",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
      {
        user_id: 302,
        employee_code: "BN-302",
        full_name: "Trần Văn Nam",
        phone: "0988765432",
        gender: "male",
        year_of_birth: 1998,
        date_of_birth: "1998-09-10",
        career: "Hoc sinh - Sinh vien",
        ethnic: "Kinh",
        health_insurance_number: "GD4010987654321",
        health_insurance_validate: "2027-06-30",
        city_address: "Thành phố Hà Nội",
        commune_address: "Phường Bách Khoa",
        hamlet_address: "Số 24 Tạ Quang Bửu",
        next_of_kin_name: "Trần Thị Lan",
        next_of_kin_phone: "0913444555",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
      {
        user_id: 303,
        employee_code: "BN-303",
        full_name: "Lê Hoàng Yến",
        phone: "0903112233",
        gender: "female",
        year_of_birth: 1981,
        date_of_birth: "1981-02-22",
        career: "Khac",
        ethnic: "Kinh",
        health_insurance_number: "HT4010112233445",
        health_insurance_validate: "2028-01-15",
        city_address: "Tỉnh Hưng Yên",
        commune_address: "Phường Hiến Nam",
        hamlet_address: "Số 8 Lê Lợi",
        next_of_kin_name: "Phạm Minh Đức",
        next_of_kin_phone: "0977666888",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
      {
        user_id: 304,
        employee_code: "BN-304",
        full_name: "Phạm Minh Tuấn",
        phone: "0914556677",
        gender: "male",
        year_of_birth: 1988,
        date_of_birth: "1988-03-14",
        career: "Cong nhan",
        ethnic: "Kinh",
        health_insurance_number: "DN4010887766551",
        health_insurance_validate: "2027-10-31",
        city_address: "Thành phố Hà Nội",
        commune_address: "Phường Láng Thượng",
        hamlet_address: "Số 42 Chùa Láng, Đống Đa",
        next_of_kin_name: "Phạm Thị Hoa",
        next_of_kin_phone: "0914001122",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
      {
        user_id: 305,
        employee_code: "BN-305",
        full_name: "Đỗ Thị Hương Giang",
        phone: "0936223344",
        gender: "female",
        year_of_birth: 1992,
        date_of_birth: "1992-11-05",
        career: "Can bo cong chuc",
        ethnic: "Kinh",
        health_insurance_number: "GD4010923344556",
        health_insurance_validate: "2028-04-30",
        city_address: "Thành phố Hải Phòng",
        commune_address: "Phường Lạch Tray",
        hamlet_address: "Số 19 Lạch Tray, Ngô Quyền",
        next_of_kin_name: "Đỗ Văn Minh",
        next_of_kin_phone: "0936998877",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
      {
        user_id: 306,
        employee_code: "BN-306",
        full_name: "Vũ Hoàng Long",
        phone: "0975889900",
        gender: "male",
        year_of_birth: 1979,
        date_of_birth: "1979-07-21",
        career: "Khac",
        ethnic: "Kinh",
        health_insurance_number: "DN4010798899001",
        health_insurance_validate: "2027-08-15",
        city_address: "Tỉnh Bắc Ninh",
        commune_address: "Phường Suối Hoa",
        hamlet_address: "Số 5 Nguyễn Gia Thiều",
        next_of_kin_name: "Nguyễn Thị Thu",
        next_of_kin_phone: "0975112233",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
      {
        user_id: 307,
        employee_code: "BN-307",
        full_name: "Bùi Ngọc Ánh",
        phone: "0909445566",
        gender: "female",
        year_of_birth: 2001,
        date_of_birth: "2001-12-09",
        career: "Hoc sinh - Sinh vien",
        ethnic: "Kinh",
        health_insurance_number: "SV4010014455662",
        health_insurance_validate: "2027-09-30",
        city_address: "Thành phố Hà Nội",
        commune_address: "Phường Dịch Vọng",
        hamlet_address: "Số 12 Trần Thái Tông, Cầu Giấy",
        next_of_kin_name: "Bùi Văn Dũng",
        next_of_kin_phone: "0909778899",
        role_id: 4,
        role_name: "benh_nhan",
        specialty: "Hồ sơ người bệnh",
        is_active: 1,
      },
    ],
    branches: [
      {
        id: 1,
        name: "Cơ sở 1 - Trung tâm Da liễu Trung ương",
        address: "15A Phương Mai, Đống Đa, Hà Nội",
        phone: "02432238888",
        is_active: 1,
      },
      {
        id: 2,
        name: "Cơ sở 2 - Trung tâm Kỹ thuật cao",
        address: "320 Giải Phóng, Thanh Xuân, Hà Nội",
        phone: "02432239999",
        is_active: 1,
      },
    ],
    departments: [
      {
        id: 1,
        branch_id: 1,
        name: "Khoa Khám bệnh Chuyên sâu",
        type: "Lâm sàng",
        description: "Tiếp đón, phân luồng và sàng lọc mày đay ban đầu",
      },
      {
        id: 2,
        branch_id: 1,
        name: "Khoa Miễn dịch & Dị ứng Da",
        type: "Lâm sàng",
        description: "Quản lý chuyên sâu mày đay mạn tính, theo dõi UAS7/AAS7",
      },
      {
        id: 3,
        branch_id: 2,
        name: "Khoa Xét nghiệm Miễn dịch",
        type: "Cận lâm sàng",
        description: "Định lượng IgE toàn phần, hs-CRP, Anti-TPO và test tự miễn",
      },
    ],
    rooms: [
      { id: 1, branch_id: 1, department_id: 1, name: "Phòng 301 - Khám Ban đầu" },
      { id: 2, branch_id: 1, department_id: 2, name: "Phòng 302 - Chuyên đề Mày đay" },
      { id: 3, branch_id: 2, department_id: 3, name: "Phòng Xét nghiệm IgE & Sinh hóa" },
    ],
    templates: [
      {
        template_id: "TMPL_URTICARIA_CHRONIC_INIT",
        code_template: "TMPL_URTICARIA_CHRONIC_INIT",
        name: "Bệnh án Mày đay Mạn tính (Khởi tạo)",
        description: "Mẫu bệnh án Mày đay Mạn tính chuẩn Bộ Y tế (≥ 6 tuần)",
        loai_benh_an: "MAN",
        version: "2.0",
        is_active: "1",
        sections: [
          {
            section_id: 10,
            title: "I. Khởi phát & Đặc điểm sẩn phù",
            order: 1,
            filled_by: "both",
            questions: [
              {
                question_id: 101,
                question_text: "Thời gian mỗi nốt sẩn phù tồn tại rồi lặn hoàn toàn?",
                type_question: "radio",
                options: [
                  { id: 1001, option_text: "Dưới 1 giờ", option_value: "lt_1h" },
                  { id: 1002, option_text: "Từ 1 – 24 giờ (điển hình)", option_value: "1_24h" },
                  { id: 1003, option_text: "Trên 24 giờ (cần loại trừ viêm mạch)", option_value: "gt_24h" },
                ],
              },
              {
                question_id: 102,
                question_text: "Triệu chứng phù mạch kèm theo (sưng môi, mí mắt, bàn tay)?",
                type_question: "radio",
                options: [
                  { id: 1004, option_text: "Không có phù mạch", option_value: "no" },
                  { id: 1005, option_text: "Có phù mạch từng đợt", option_value: "yes" },
                ],
              },
            ],
          },
          {
            section_id: 11,
            title: "II. Yếu tố khởi phát & Bệnh đồng mắc",
            order: 2,
            filled_by: "doctor",
            questions: [
              {
                question_id: 103,
                question_text: "Tiền sử dùng thuốc NSAID / Kháng sinh trước khởi phát?",
                type_question: "text",
                options: [],
              },
            ],
          },
        ],
      },
      {
        template_id: "TMPL_URTICARIA_ACUTE",
        code_template: "TMPL_URTICARIA_ACUTE",
        name: "Bệnh án Mày đay Cấp tính",
        description: "Mẫu bệnh án Mày đay Cấp tính chuẩn Bộ Y tế (< 6 tuần)",
        loai_benh_an: "CAP",
        version: "2.0",
        is_active: "1",
        sections: [
          {
            section_id: 20,
            title: "I. Khai thác yếu tố dị nguyên cấp tính",
            order: 1,
            filled_by: "patient",
            questions: [
              {
                question_id: 201,
                question_text: "Nghi ngờ thức ăn / thuốc / côn trùng tiếp xúc trong 48 giờ qua?",
                type_question: "text",
                options: [],
              },
            ],
          },
        ],
      },
    ],
    classifyQuestions: [
      {
        question_id: "CLF_DURATION",
        question_text: "Các đợt nổi sẩn phù hoặc phù mạch của bạn đã kéo dài trong bao lâu?",
        type_question: "radio",
        options: [
          { id: 1, option_text: "Dưới 6 tuần (Khởi phát cấp tính)", option_value: "UNDER_6_WEEKS" },
          { id: 2, option_text: "Từ 6 tuần trở lên (Diễn tiến mạn tính)", option_value: "OVER_6_WEEKS" },
        ],
      },
      {
        question_id: "CLF_FREQUENCY",
        question_text: "Tần suất xuất hiện sẩn phù trong 2 tuần gần nhất?",
        type_question: "radio",
        options: [
          { id: 3, option_text: "Hầu hết các ngày trong tuần", option_value: "MOST_DAYS" },
          { id: 4, option_text: "Thỉnh thoảng 1–2 lần", option_value: "OCCASIONAL" },
        ],
      },
    ],
    medicalRecords: [
      {
        medical_record_id: 1042,
        record_code: "HS-1042",
        patient_id: 301,
        patient_name: "Nguyễn Thị Mai",
        phone: "0912345678",
        gender: "female",
        dob: "1994-05-18",
        bhyt: "DN4010123456789",
        template_id: "TMPL_URTICARIA_CHRONIC_INIT",
        loai_benh_an: "MAN",
        clinical_type: "chronic",
        status: "in_progress",
        assigned_doctor_id: 201,
        assigned_doctor_name: "TS.BS. Nguyễn Văn Hùng",
        room_name: "Phòng 302 - Chuyên đề Mày đay",
        uas7_total: 24,
        instructions: "Mày đay mạn tính tự phát (CSU) mức độ trung bình",
        allergies: "Dị ứng nhẹ thời tiết lạnh, chưa ghi nhận dị ứng thuốc",
        created_at: isoDaysAgo(10, 8, 30),
        updated_at: isoDaysAgo(0, 9, 15),
      },
      {
        medical_record_id: 1043,
        record_code: "HS-1043",
        patient_id: 302,
        patient_name: "Trần Văn Nam",
        phone: "0988765432",
        gender: "male",
        dob: "1998-09-10",
        bhyt: "GD4010987654321",
        template_id: "TMPL_URTICARIA_ACUTE",
        loai_benh_an: "CAP",
        clinical_type: "acute",
        status: "pending",
        assigned_doctor_id: null,
        assigned_doctor_name: "Chưa phân công",
        room_name: "Phòng 301 - Khám Ban đầu",
        uas7_total: 18,
        instructions: "Mày đay cấp tính nghi do dị ứng hải sản",
        allergies: "Nghi dị ứng tôm biển",
        created_at: isoDaysAgo(1, 14, 10),
        updated_at: isoDaysAgo(1, 14, 10),
      },
      {
        medical_record_id: 1044,
        record_code: "HS-1044",
        patient_id: 304,
        patient_name: "Phạm Minh Tuấn",
        phone: "0914556677",
        patient_phone: "0914556677",
        gender: "male",
        dob: "1988-03-14",
        bhyt: "DN4010887766551",
        template_id: "TMPL_URTICARIA_CHRONIC_INIT",
        loai_benh_an: "MAN",
        clinical_type: "chronic",
        status: "pending",
        assigned_doctor_id: null,
        assigned_doctor_name: "Chưa phân công",
        room_name: "Phòng 302 - Chuyên đề Mày đay",
        uas7_total: 34,
        instructions: "Mày đay mạn tính bùng phát nặng kèm phù mạch môi nhẹ",
        allergies: "Nhạy cảm với thuốc giảm đau NSAID",
        created_at: isoDaysAgo(0, 7, 45),
        updated_at: isoDaysAgo(0, 7, 45),
      },
      {
        medical_record_id: 1045,
        record_code: "HS-1045",
        patient_id: 305,
        patient_name: "Đỗ Thị Hương Giang",
        phone: "0936223344",
        patient_phone: "0936223344",
        gender: "female",
        dob: "1992-11-05",
        bhyt: "GD4010923344556",
        template_id: "TMPL_URTICARIA_CHRONIC_INIT",
        loai_benh_an: "MAN",
        clinical_type: "chronic",
        status: "pending",
        assigned_doctor_id: null,
        assigned_doctor_name: "Chưa phân công",
        room_name: "Phòng 302 - Chuyên đề Mày đay",
        uas7_total: 22,
        instructions: "Sẩn phù tái phát hằng ngày hơn 10 tuần, ngứa nhiều về tối",
        allergies: "Chưa ghi nhận dị ứng thuốc",
        created_at: isoDaysAgo(0, 8, 20),
        updated_at: isoDaysAgo(0, 8, 20),
      },
      {
        medical_record_id: 1046,
        record_code: "HS-1046",
        patient_id: 306,
        patient_name: "Vũ Hoàng Long",
        phone: "0975889900",
        patient_phone: "0975889900",
        gender: "male",
        dob: "1979-07-21",
        bhyt: "DN4010798899001",
        template_id: "TMPL_URTICARIA_ACUTE",
        loai_benh_an: "CAP",
        clinical_type: "acute",
        status: "pending",
        assigned_doctor_id: null,
        assigned_doctor_name: "Chưa phân công",
        room_name: "Phòng 301 - Khám Ban đầu",
        uas7_total: 11,
        instructions: "Mày đay cấp tính xuất hiện 4 ngày sau dùng kháng sinh",
        allergies: "Nghi dị ứng nhóm Beta-lactam",
        created_at: isoDaysAgo(0, 9, 5),
        updated_at: isoDaysAgo(0, 9, 5),
      },
      {
        medical_record_id: 1047,
        record_code: "HS-1047",
        patient_id: 307,
        patient_name: "Bùi Ngọc Ánh",
        phone: "0909445566",
        patient_phone: "0909445566",
        gender: "female",
        dob: "2001-12-09",
        bhyt: "SV4010014455662",
        template_id: "TMPL_URTICARIA_ACUTE",
        loai_benh_an: "CAP",
        clinical_type: "acute",
        status: "pending",
        assigned_doctor_id: null,
        assigned_doctor_name: "Chưa phân công",
        room_name: "Phòng 301 - Khám Ban đầu",
        uas7_total: null,
        instructions: "Nổi sẩn phù rải rác vùng cánh tay và cổ sau thay đổi thời tiết",
        allergies: "Không rõ",
        created_at: isoDaysAgo(0, 10, 15),
        updated_at: isoDaysAgo(0, 10, 15),
      },
      {
        medical_record_id: 1040,
        record_code: "HS-1040",
        patient_id: 303,
        patient_name: "Lê Hoàng Yến",
        phone: "0903112233",
        gender: "female",
        dob: "1981-02-22",
        bhyt: "HT4010112233445",
        template_id: "TMPL_URTICARIA_CHRONIC_INIT",
        loai_benh_an: "MAN",
        clinical_type: "chronic",
        status: "completed",
        assigned_doctor_id: 201,
        assigned_doctor_name: "TS.BS. Nguyễn Văn Hùng",
        room_name: "Phòng 302 - Chuyên đề Mày đay",
        uas7_total: 5,
        instructions: "Mày đay mạn tính đã kiểm soát tốt với liều chuẩn",
        allergies: "Không rõ tiền sử dị ứng thuốc",
        created_at: isoDaysAgo(21, 10, 0),
        updated_at: isoDaysAgo(3, 16, 40),
      },
    ],
    answersByRecord: {
      1042: [
        {
          question_id: 101,
          question_text: "Thời gian mỗi nốt sẩn phù tồn tại rồi lặn hoàn toàn?",
          answer_text: "Từ 1 – 24 giờ (điển hình)",
          question_option_id: 1002,
        },
        {
          question_id: 102,
          question_text: "Triệu chứng phù mạch kèm theo (sưng môi, mí mắt, bàn tay)?",
          answer_text: "Có phù mạch từng đợt",
          question_option_id: 1005,
        },
      ],
      1043: [
        {
          question_id: 201,
          question_text: "Nghi ngờ thức ăn / thuốc / côn trùng tiếp xúc trong 48 giờ qua?",
          answer_text: "Ăn hải sản (tôm, cua) tối hôm trước",
        },
      ],
      1044: [
        {
          question_id: 101,
          question_text: "Thời gian mỗi nốt sẩn phù tồn tại rồi lặn hoàn toàn?",
          answer_text: "Từ 1 – 24 giờ (điển hình)",
          question_option_id: 1002,
        },
        {
          question_id: 102,
          question_text: "Triệu chứng phù mạch kèm theo (sưng môi, mí mắt, bàn tay)?",
          answer_text: "Có phù mạch từng đợt",
          question_option_id: 1005,
        },
      ],
      1045: [
        {
          question_id: 101,
          question_text: "Thời gian mỗi nốt sẩn phù tồn tại rồi lặn hoàn toàn?",
          answer_text: "Từ 1 – 24 giờ (điển hình)",
          question_option_id: 1002,
        },
        {
          question_id: 102,
          question_text: "Triệu chứng phù mạch kèm theo (sưng môi, mí mắt, bàn tay)?",
          answer_text: "Không có phù mạch",
          question_option_id: 1004,
        },
      ],
      1046: [
        {
          question_id: 201,
          question_text: "Nghi ngờ thức ăn / thuốc / côn trùng tiếp xúc trong 48 giờ qua?",
          answer_text: "Uống thuốc kháng sinh điều trị viêm họng 4 ngày trước",
        },
      ],
      1047: [
        {
          question_id: 201,
          question_text: "Nghi ngờ thức ăn / thuốc / côn trùng tiếp xúc trong 48 giờ qua?",
          answer_text: "Tiếp xúc gió lạnh buổi tối, chưa dùng thuốc điều trị",
        },
      ],
    },
    sessionsByRecord: {
      1042: [
        {
          ma_phien_kham: 151,
          lan_kham_thu: 1,
          ngay_kham: isoDaysAgo(10, 9, 0),
          ten_bac_si: "TS.BS. Nguyễn Văn Hùng",
          tom_tat_buoi_kham: "Khởi tạo bệnh án mạn tính, đánh giá UAS7 nền 24 điểm.",
          dan_do: "Ghi nhật ký UAS7 hằng ngày và tránh các thuốc NSAID.",
          huong_xu_tri_lan_sau: "Đánh giá đáp ứng kháng Histamine H1 thế hệ 2 sau 2 tuần.",
          ngay_hen_tai_kham: dateDaysAgo(-4),
        },
      ],
      1040: [
        {
          ma_phien_kham: 140,
          lan_kham_thu: 1,
          ngay_kham: isoDaysAgo(21, 10, 30),
          ten_bac_si: "TS.BS. Nguyễn Văn Hùng",
          tom_tat_buoi_kham: "Đánh giá đáp ứng tốt, UAS7 giảm còn 5 điểm.",
          dan_do: "Tiếp tục duy trì thuốc kháng histamine thế hệ 2.",
          huong_xu_tri_lan_sau: "Tái khám định kỳ sau 1 tháng.",
        },
      ],
    },
    prescriptionsByRecord: {
      1042: [
        {
          ma_don_thuoc: 310,
          ma_phien_kham: 151,
          notes: "Uống đều đặn, theo dõi buồn ngủ hoặc khô miệng.",
          created_at: isoDaysAgo(10, 9, 30),
          items: [
            {
              ten_thuoc: "Fexofenadine 180mg",
              lieu_dung: "Uống 1 viên/ngày sau ăn sáng",
              thoi_gian_dung: "30 viên (30 ngày)",
            },
            {
              ten_thuoc: "Montelukast 10mg",
              lieu_dung: "Uống 1 viên vào buổi tối",
              thoi_gian_dung: "30 viên (30 ngày)",
            },
          ],
        },
      ],
      1040: [
        {
          ma_don_thuoc: 305,
          ma_phien_kham: 140,
          notes: "Duy trì kiểm soát ổn định.",
          created_at: isoDaysAgo(21, 11, 0),
          items: [
            {
              ten_thuoc: "Levocetirizine 5mg",
              lieu_dung: "Uống 1 viên/ngày buổi tối",
              thoi_gian_dung: "15 viên",
            },
          ],
        },
      ],
    },
    labResultsByRecord: {
      1042: [
        {
          ma_ket_qua_can_lam_sang: 221,
          medical_record_id: 1042,
          ige_toan_phan: 245,
          wbc: 7.4,
          eo: 0.42,
          crp: 3.1,
          anti_tpo: 18.5,
          tsh: 2.1,
          can_lam_sang_khac_ghi_chu: "IgE toàn phần tăng nhẹ, công thức bạch cầu bình thường",
          thoi_diem_thuc_hien: isoDaysAgo(8, 10, 20),
          trang_thai: "HOAN_THANH",
        },
      ],
      1040: [
        {
          ma_ket_qua_can_lam_sang: 210,
          medical_record_id: 1040,
          ige_toan_phan: 82,
          wbc: 6.2,
          crp: 1.4,
          can_lam_sang_khac_ghi_chu: "Các chỉ số trong giới hạn bình thường",
          thoi_diem_thuc_hien: isoDaysAgo(18, 11, 0),
          trang_thai: "HOAN_THANH",
        },
      ],
    },
    uas7ScoresByPatient: {
      301: [
        { medical_record_id: 1042, score_date: dateDaysAgo(6), hss7: 2, iss7: 2, daily_score: 4 },
        { medical_record_id: 1042, score_date: dateDaysAgo(5), hss7: 2, iss7: 1, daily_score: 3 },
        { medical_record_id: 1042, score_date: dateDaysAgo(4), hss7: 3, iss7: 2, daily_score: 5 },
        { medical_record_id: 1042, score_date: dateDaysAgo(3), hss7: 1, iss7: 1, daily_score: 2 },
        { medical_record_id: 1042, score_date: dateDaysAgo(2), hss7: 2, iss7: 2, daily_score: 4 },
        { medical_record_id: 1042, score_date: dateDaysAgo(1), hss7: 2, iss7: 1, daily_score: 3 },
      ],
      303: [
        { medical_record_id: 1040, score_date: dateDaysAgo(3), hss7: 0, iss7: 1, daily_score: 1 },
      ],
    },
    aasScoresByPatient: {
      301: [
        {
          ma_ho_so_man: 1042,
          ngay_theo_doi: dateDaysAgo(2),
          co_dot_sung_phu: true,
          diem_aas_ngay: 5,
          muc_kho_chiu: 2,
          han_che_hoat_dong: 1,
          anh_huong_ngoai_hinh: 1,
          do_nang_tong_the: 1,
        },
        {
          ma_ho_so_man: 1042,
          ngay_theo_doi: dateDaysAgo(1),
          co_dot_sung_phu: false,
          diem_aas_ngay: 0,
          muc_kho_chiu: 0,
          han_che_hoat_dong: 0,
          anh_huong_ngoai_hinh: 0,
          do_nang_tong_the: 0,
        },
      ],
    },
    uctSurveysByPatient: {
      301: [
        {
          id: 1,
          patient_id: 301,
          medical_record_id: 1042,
          score_uct: 11,
          created_at: isoDaysAgo(7, 15, 0),
          answers: { uct1: 3, uct2: 3, uct3: 2, uct4: 3 },
        },
      ],
      303: [
        {
          id: 2,
          patient_id: 303,
          medical_record_id: 1040,
          score_uct: 14,
          created_at: isoDaysAgo(16, 10, 0),
          answers: { uct1: 4, uct2: 3, uct3: 3, uct4: 4 },
        },
      ],
    },
    lesionEpisodes: [
      {
        episode_id: 501,
        patient_id: 301,
        medical_record_id: 1042,
        name: "Đợt bùng phát tháng 12",
        created_at: isoDaysAgo(5, 18, 0),
        locations: [
          {
            location_id: 601,
            episode_id: 501,
            body_part: "Cẳng tay trái",
            photos: [
              {
                photo_id: 701,
                image_url: "/images/clinic/clinic-urticaria-rash.jpg",
                milestone: "start",
                taken_at: isoDaysAgo(5, 18, 15),
                hives_count: 14,
                auas_score: 4,
                ai_analysis: "Ghi nhận nhiều mảng sẩn phù ranh giới rõ trên vùng cẳng tay trái.",
              },
              {
                photo_id: 702,
                image_url: "/images/clinic/clinic-examination.jpg",
                milestone: "peak",
                taken_at: isoDaysAgo(3, 20, 10),
                hives_count: null,
                auas_score: null,
                ai_analysis: null,
              },
            ],
          },
        ],
        photos: [],
      },
    ],
    notifications: [
      { id: 801, recipient: 201, title: "Có ca khám mới chờ tiếp nhận",
        body: "HS-1043 đang chờ tiếp nhận tại Phòng 301.", type: "HE_THONG",
        is_read: false, created_at: isoDaysAgo(0, 8, 45) },
      { id: 802, recipient: 301, title: "Đã có kết quả xét nghiệm",
        body: "Xem kết quả của hồ sơ HS-1042.", type: "KET_QUA_CAN_LAM_SANG",
        data: { medical_record_id: 1042 }, is_read: false, created_at: isoDaysAgo(1, 16, 20) },
      { id: 803, recipient: 301, title: "Nhật ký triệu chứng hôm nay",
        body: "Ghi điểm sẩn phù và ngứa cho hồ sơ HS-1042.", type: "NHAC_NHAT_KY",
        data: { medical_record_id: 1042 }, is_read: false, created_at: isoDaysAgo(0, 9, 0) },
      { id: 804, recipient: 101, title: "Cập nhật biểu mẫu",
        body: "Xem các biểu mẫu khám đang sử dụng.", type: "FORM",
        is_read: false, created_at: isoDaysAgo(1, 10, 0) },
      { id: 805, recipient: 201, title: "Đã có kết quả xét nghiệm",
        body: "Xem kết quả của HS-1042.", type: "KET_QUA_CAN_LAM_SANG",
        data: { medical_record_id: 1042 }, is_read: true, created_at: isoDaysAgo(1, 16, 20) },
    ],
  };
}

function loadState() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const state = JSON.parse(raw);
      // Upgrade old shared demo notifications without resetting other mock work.
      if (state.notifications?.some(item => !item.recipient)) {
        state.notifications = createInitialState().notifications;
        saveState(state);
      }
      return state;
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function resetMockState() {
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function ok(data, extra = {}) {
  return { code: 1000, message: "Success", data, ...extra };
}

function fail(message, status = 400, code = 1003) {
  const err = new Error(message);
  err.response = {
    status,
    data: { code, message, data: null },
  };
  return Promise.reject(err);
}

function parseBody(raw) {
  if (!raw) return {};
  if (typeof FormData !== "undefined" && raw instanceof FormData) return raw;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw;
}

function paginate(list, params = {}) {
  const page = Math.max(1, Number(params.page || 1));
  const limit = Math.max(1, Number(params.limit || 20));
  const start = (page - 1) * limit;
  return {
    items: list.slice(start, start + limit),
    total: list.length,
  };
}

function currentMockUser(state) {
  const stored = getStoredUser();
  if (stored?.user_id) {
    return state.users.find((u) => Number(u.user_id) === Number(stored.user_id)) || stored;
  }
  return state.users[0];
}

export async function mockAxiosAdapter(config) {
  await new Promise((r) => setTimeout(r, 60));

  const state = loadState();
  const method = String(config.method || "get").toUpperCase();
  const rawUrl = String(config.url || "");
  const cleanPath = rawUrl.replace(/^https?:\/\/[^/]+/, "").replace(/^\/api(\/v1)?/, "").split("?")[0] || "/";
  const params = config.params || {};
  const body = parseBody(config.data);

  const respond = (payload, status = 200) => ({
    data: payload,
    status,
    statusText: "OK",
    headers: {},
    config,
  });

  // 1. AUTH & PROFILE
  if (method === "POST" && cleanPath === "/auth/login") {
    const phone = String(body.phone || "").trim();
    const user =
      state.users.find((u) => u.phone === phone) ||
      state.users.find((u) => Number(u.role_id) === 4);
    if (!body.password) return fail("Vui lòng nhập mật khẩu.", 400, 1003);
    if (!user) return fail("Không tìm thấy tài khoản.", 404, 9992);
    const token = `mock-jwt-${user.user_id}-${Date.now()}`;
    return respond(
      ok({
        token,
        refresh_token: `mock-refresh-${user.user_id}`,
        user_info: {
          user_id: user.user_id,
          full_name: user.full_name,
          phone: user.phone,
          role_id: user.role_id,
          role_name: user.role_name,
          ma_his: user.ma_his || null,
        },
      })
    );
  }

  if (method === "POST" && cleanPath === "/auth/signup") {
    const id = ++state.nextIds.user;
    const newUser = {
      user_id: id,
      employee_code: `BN-${id}`,
      full_name: body.full_name || "Bệnh nhân mới",
      phone: body.phone || `09${String(id).padStart(8, "0")}`,
      gender: body.gender || "female",
      year_of_birth: body.year_of_birth || 1995,
      date_of_birth: body.date_of_birth || null,
      role_id: 4,
      role_name: "Bệnh nhân",
      specialty: "Hồ sơ người bệnh",
      is_active: 1,
    };
    state.users.push(newUser);
    saveState(state);
    return respond(ok(newUser));
  }

  if (method === "GET" && cleanPath === "/auth/his-lookup") {
    const matched = state.users.find((u) => u.phone === String(params.phone || "").trim());
    return respond(ok(matched ? { found: true, full_name: matched.full_name, ma_his: "HIS-2026-001" } : { found: false }));
  }

  if (method === "POST" && cleanPath === "/auth/forgot-password") {
    return respond(ok({ sent: true, demo_otp: "123456" }));
  }

  if (method === "POST" && (cleanPath === "/auth/reset-password" || cleanPath === "/auth/change-password" || cleanPath === "/auth/logout")) {
    return respond(ok({ success: true }));
  }

  if (method === "GET" && cleanPath === "/profile") {
    const u = currentMockUser(state);
    if (Number(u.role_id) === 1 || Number(u.role_id) === 2) {
      const nameOf = (units, id) => units.find(unit => Number(unit.id) === Number(id))?.name;
      return respond(ok({ ...u, branch_name: nameOf(state.branches, u.branch_id),
        department_name: nameOf(state.departments, u.department_id),
        room_name: nameOf(state.rooms, u.room_id) }));
    }
    return respond(ok({ ...u }));
  }

  if (method === "PUT" && cleanPath === "/profile") {
    const u = currentMockUser(state);
    const idx = state.users.findIndex((x) => Number(x.user_id) === Number(u.user_id));
    if (idx >= 0) {
      state.users[idx] = { ...state.users[idx], ...body };
      saveState(state);
      return respond(ok(state.users[idx]));
    }
    return respond(ok({ ...u, ...body }));
  }

  // 2. ADMIN USERS & TOPOLOGY
  if (method === "GET" && cleanPath === "/admin/users") {
    const roleId = params.role_id ? Number(params.role_id) : null;
    const list = roleId ? state.users.filter((u) => Number(u.role_id) === roleId) : state.users;
    const { items, total } = paginate(list, params);
    return respond(ok(items, { total }));
  }

  if (method === "POST" && cleanPath === "/admin/users") {
    if (Number(getStoredUser()?.role_id) !== 1) return fail("Bạn không có quyền tạo tài khoản.",403,1009);
    const id = ++state.nextIds.user;
    const rId = Number(body.role_id || 2);
    const prefix = rId === 1 ? "AD" : rId === 2 ? "BS" : "BN";
    const user = {
      user_id: id,
      employee_code: `${prefix}-${id}`,
      full_name: body.full_name || "Nhân sự mới",
      phone: body.phone || "",
      gender: body.gender || "female",
      role_id: rId,
      role_name: rId === 1 ? "admin" : rId === 2 ? "bac_si" : "benh_nhan",
      specialty: rId === 2 ? "Bác sĩ lâm sàng" : "Quản trị hệ thống",
      branch_id: body.branch_id ? Number(body.branch_id) : null,
      department_id: body.department_id ? Number(body.department_id) : null,
      room_id: body.room_id ? Number(body.room_id) : null,
      is_active: 1,
    };
    state.users.unshift(user);
    saveState(state);
    return respond(ok(user));
  }

  let m;
  if ((m = cleanPath.match(/^\/admin\/users\/(\d+)\/assign$/)) && method === "PUT") {
    const uid = Number(m[1]);
    const user = state.users.find((u) => Number(u.user_id) === uid);
    if (!user) return fail("Không tìm thấy nhân sự.", 404, 9992);
    user.branch_id = body.branch_id ? Number(body.branch_id) : user.branch_id;
    user.department_id = body.department_id ? Number(body.department_id) : user.department_id;
    user.room_id = body.room_id ? Number(body.room_id) : user.room_id;
    saveState(state);
    return respond(ok(user));
  }

  if ((m = cleanPath.match(/^\/admin\/users\/(\d+)$/))) {
    const uid = Number(m[1]);
    const idx = state.users.findIndex((u) => Number(u.user_id) === uid);
    if (idx < 0) return fail("Không tìm thấy người dùng.", 404, 9992);
    if (method === "GET") return respond(ok(state.users[idx]));
    if (method === "PUT") {
      state.users[idx] = { ...state.users[idx], ...body };
      saveState(state);
      return respond(ok(state.users[idx]));
    }
    if (method === "DELETE") {
      const [removed] = state.users.splice(idx, 1);
      saveState(state);
      return respond(ok(removed));
    }
  }

  // Topology CRUD
  if (cleanPath === "/branches" && method === "GET") return respond(ok(state.branches));
  if (cleanPath === "/branches" && method === "POST") {
    const item = { id: ++state.nextIds.branch, is_active: 1, ...body };
    state.branches.push(item);
    saveState(state);
    return respond(ok(item));
  }
  if ((m = cleanPath.match(/^\/branches\/(\d+)$/))) {
    const id = Number(m[1]);
    const idx = state.branches.findIndex((b) => Number(b.id) === id);
    if (idx < 0) return fail("Không tìm thấy cơ sở.", 404, 9992);
    if (method === "PUT") {
      state.branches[idx] = { ...state.branches[idx], ...body };
      saveState(state);
      return respond(ok(state.branches[idx]));
    }
    if (method === "DELETE") {
      const [removed] = state.branches.splice(idx, 1);
      saveState(state);
      return respond(ok(removed));
    }
  }

  if (cleanPath === "/departments" && method === "GET") {
    const list = params.branch_id
      ? state.departments.filter((d) => Number(d.branch_id) === Number(params.branch_id))
      : state.departments;
    return respond(ok(list));
  }
  if (cleanPath === "/departments" && method === "POST") {
    const item = { id: ++state.nextIds.department, ...body, branch_id: Number(body.branch_id) };
    state.departments.push(item);
    saveState(state);
    return respond(ok(item));
  }
  if ((m = cleanPath.match(/^\/departments\/(\d+)$/))) {
    const id = Number(m[1]);
    const idx = state.departments.findIndex((d) => Number(d.id) === id);
    if (idx < 0) return fail("Không tìm thấy khoa.", 404, 9992);
    if (method === "PUT") {
      state.departments[idx] = { ...state.departments[idx], ...body };
      saveState(state);
      return respond(ok(state.departments[idx]));
    }
    if (method === "DELETE") {
      const [removed] = state.departments.splice(idx, 1);
      saveState(state);
      return respond(ok(removed));
    }
  }

  if (cleanPath === "/rooms" && method === "GET") {
    let list = state.rooms;
    if (params.department_id) list = list.filter((r) => Number(r.department_id) === Number(params.department_id));
    return respond(ok(list));
  }
  if (cleanPath === "/rooms" && method === "POST") {
    const dept = state.departments.find((d) => Number(d.id) === Number(body.department_id));
    const item = {
      id: ++state.nextIds.room,
      ...body,
      department_id: Number(body.department_id),
      branch_id: Number(body.branch_id || dept?.branch_id || 1),
    };
    state.rooms.push(item);
    saveState(state);
    return respond(ok(item));
  }
  if ((m = cleanPath.match(/^\/rooms\/(\d+)$/))) {
    const id = Number(m[1]);
    const idx = state.rooms.findIndex((r) => Number(r.id) === id);
    if (idx < 0) return fail("Không tìm thấy phòng.", 404, 9992);
    if (method === "PUT") {
      state.rooms[idx] = { ...state.rooms[idx], ...body };
      saveState(state);
      return respond(ok(state.rooms[idx]));
    }
    if (method === "DELETE") {
      const [removed] = state.rooms.splice(idx, 1);
      saveState(state);
      return respond(ok(removed));
    }
  }

  // 3. TEMPLATES / FORM BUILDER
  if (cleanPath === "/templates/all" && method === "GET") {
    const { items, total } = paginate(state.templates, params);
    return respond(ok(items, { total }));
  }
  if (cleanPath === "/templates" && method === "POST") {
    const code = String(body.code_template || `TMPL_${++state.nextIds.template}`).toUpperCase();
    const t = {
      template_id: code,
      code_template: code,
      name: body.name || code,
      description: body.description || "",
      is_active: String(body.is_active ?? "1"),
      version: "1.0",
      sections: [],
    };
    state.templates.unshift(t);
    saveState(state);
    return respond(ok(t));
  }
  if ((m = cleanPath.match(/^\/templates\/([^/]+)\/sections$/)) && method === "POST") {
    const code = decodeURIComponent(m[1]);
    const tmpl = state.templates.find((t) => t.code_template === code || t.template_id === code);
    if (!tmpl) return fail("Không tìm thấy mẫu phiếu.", 404, 4101);
    const sec = {
      section_id: ++state.nextIds.section,
      title: body.title || body.name || "Phân mục mới",
      order: Number(body.order || tmpl.sections.length + 1),
      filled_by: body.filled_by || "both",
      questions: [],
    };
    tmpl.sections.push(sec);
    saveState(state);
    return respond(ok(sec));
  }
  if ((m = cleanPath.match(/^\/templates\/sections\/([^/]+)\/questions$/)) && method === "POST") {
    const secId = m[1];
    for (const tmpl of state.templates) {
      const sec = tmpl.sections.find((s) => String(s.section_id) === String(secId));
      if (sec) {
        const opts = Array.isArray(body.options)
          ? body.options.map((o, idx) =>
              typeof o === "string" ? { id: Date.now() + idx, option_text: o, option_value: o } : o
            )
          : [];
        const q = {
          question_id: ++state.nextIds.question,
          question_text: body.question_text || body.content || "Câu hỏi mới",
          type_question: body.type_question || body.type || "text",
          options: opts,
          parent_question_id: body.parent_question_id || "",
          show_if_answer: body.show_if_answer || "",
        };
        sec.questions.push(q);
        saveState(state);
        return respond(ok(q));
      }
    }
    return fail("Không tìm thấy phân mục.", 404, 9992);
  }
  if ((m = cleanPath.match(/^\/templates\/sections\/([^/]+)$/))) {
    const secId = m[1];
    for (const tmpl of state.templates) {
      const idx = tmpl.sections.findIndex((s) => String(s.section_id) === String(secId));
      if (idx >= 0) {
        if (method === "PUT") {
          tmpl.sections[idx] = { ...tmpl.sections[idx], ...body };
          saveState(state);
          return respond(ok(tmpl.sections[idx]));
        }
        if (method === "DELETE") {
          const [removed] = tmpl.sections.splice(idx, 1);
          saveState(state);
          return respond(ok(removed));
        }
      }
    }
    return fail("Không tìm thấy phân mục.", 404, 9992);
  }
  if ((m = cleanPath.match(/^\/templates\/questions\/([^/]+)$/))) {
    const qId = m[1];
    for (const tmpl of state.templates) {
      for (const sec of tmpl.sections) {
        const idx = sec.questions.findIndex((q) => String(q.question_id) === String(qId));
        if (idx >= 0) {
          if (method === "PUT") {
            sec.questions[idx] = { ...sec.questions[idx], ...body };
            saveState(state);
            return respond(ok(sec.questions[idx]));
          }
          if (method === "DELETE") {
            const [removed] = sec.questions.splice(idx, 1);
            saveState(state);
            return respond(ok(removed));
          }
        }
      }
    }
    return fail("Không tìm thấy câu hỏi.", 404, 9992);
  }
  if ((m = cleanPath.match(/^\/templates\/([^/]+)$/))) {
    const code = decodeURIComponent(m[1]);
    const idx = state.templates.findIndex((t) => t.code_template === code || t.template_id === code);
    if (idx < 0) return fail("Không tìm thấy mẫu phiếu.", 404, 4101);
    if (method === "GET") return respond(ok(state.templates[idx]));
    if (method === "PUT") {
      state.templates[idx] = { ...state.templates[idx], ...body };
      saveState(state);
      return respond(ok(state.templates[idx]));
    }
    if (method === "DELETE") {
      const [removed] = state.templates.splice(idx, 1);
      saveState(state);
      return respond(ok(removed));
    }
  }

  // 4. DOCTOR & MEDICAL RECORDS
  if (cleanPath === "/doctor/queue" && method === "GET") {
    const st = params.status;
    const viewer = currentMockUser(state);
    let list = Number(viewer.role_id) === 4
      ? state.medicalRecords.filter(r => Number(r.patient_id) === Number(viewer.user_id))
      : [...state.medicalRecords];
    if (st && st !== "all") list = list.filter((r) => r.status === st);
    return respond(ok(list));
  }

  if (cleanPath === "/doctor/patients/search" && method === "GET") {
    const kw = String(params.keyword || "").trim().toLowerCase();
    let list = state.users.filter((u) => Number(u.role_id) === 4);
    if (kw) {
      list = list.filter(
        (p) =>
          p.full_name.toLowerCase().includes(kw) ||
          p.phone.includes(kw) ||
          `bn-${p.user_id}`.includes(kw)
      );
    }
    const { items, total } = paginate(list, params);
    return respond(ok(items, { total_records: total }));
  }

  if (["/doctor/patients", "/doctor/patients/create"].includes(cleanPath) && method === "POST") {
    if (Number(getStoredUser()?.role_id) !== 1) return fail("Chỉ quản trị viên được tạo bệnh nhân.", 403, 1009);
    if (state.users.some(u => u.phone === body.phone)) return fail("Số điện thoại đã được đăng ký.", 400, 3006);
    const id = ++state.nextIds.user;
    const p = {
      user_id: id,
      ma_benh_nhan: id,
      ma_tai_khoan: id,
      employee_code: `BN-${id}`,
      full_name: body.full_name || "Bệnh nhân mới",
      phone: body.phone || "",
      gender: body.gender || "female",
      year_of_birth: body.year_of_birth || 1995,
      date_of_birth: body.date_of_birth || null,
      role_id: 4,
      role_name: "Bệnh nhân",
      specialty: "Hồ sơ người bệnh",
      is_active: 1,
    };
    state.users.push(p);
    saveState(state);
    return respond(ok(p));
  }

  if ((m = cleanPath.match(/^\/patients\/(\d+)$/)) && method === "GET") {
    const id = Number(m[1]);
    const u = state.users.find((x) => Number(x.user_id) === id);
    if (!u) return fail("Không tìm thấy bệnh nhân.", 404, 9992);
    return respond(
      ok({
        ma_benh_nhan: u.user_id,
        ma_tai_khoan: u.user_id,
        ma_his: u.ma_his || null,
        ho_ten: u.full_name,
        full_name: u.full_name,
        so_dien_thoai: u.phone,
        phone: u.phone,
        gioi_tinh: u.gender,
        gender: u.gender,
        ngay_sinh: u.date_of_birth,
        date_of_birth: u.date_of_birth,
        year_of_birth: u.year_of_birth ?? null,
        career: u.career || null,
        nghe_nghiep: u.career || null,
        ethnic: u.ethnic || null,
        ethnicity: u.ethnic || null,
        dan_toc: u.ethnic || null,
        health_insurance_number: u.health_insurance_number || "",
        bhyt_so_the: u.health_insurance_number || "",
        health_insurance_validate: u.health_insurance_validate || null,
        bhyt_gia_tri_den: u.health_insurance_validate || null,
        hamlet_address: u.hamlet_address || null,
        dia_chi_so_nha_thon_pho: u.hamlet_address || null,
        commune_address: u.commune_address || null,
        dia_chi_xa_phuong: u.commune_address || null,
        city_address: u.city_address || null,
        dia_chi_tinh_tp: u.city_address || null,
        next_of_kin_name: u.next_of_kin_name || null,
        nguoi_nha_ho_ten_dia_chi: u.next_of_kin_name || null,
        next_of_kin_phone: u.next_of_kin_phone || null,
        nguoi_nha_so_dien_thoai: u.next_of_kin_phone || null,
        tien_su_di_ung: "Chưa ghi nhận dị ứng nặng",
      })
    );
  }

  if (cleanPath === "/medical_records/classify-questions" && method === "GET") {
    return respond(ok(state.classifyQuestions));
  }

  if (cleanPath === "/medical_records/classify" && method === "POST") {
    const ansList = Array.isArray(body.answers) ? body.answers : [];
    const isChronic = ansList.some((a) => String(a.option_value || a.answer || "").includes("OVER_6"));
    const template_id = isChronic ? "TMPL_URTICARIA_CHRONIC_INIT" : "TMPL_URTICARIA_ACUTE";
    return respond(
      ok({
        clinical_type: isChronic ? "chronic" : "acute",
        loai_benh_an: isChronic ? "MAN" : "CAP",
        template_id,
        template_name: isChronic ? "Bệnh án Mày đay Mạn tính (Khởi tạo)" : "Bệnh án Mày đay Cấp tính",
      })
    );
  }

  if ((m = cleanPath.match(/^\/medical_records\/patients\/(\d+)\/history$/)) && method === "GET") {
    const pid = Number(m[1]);
    return respond(ok(state.medicalRecords.filter((r) => Number(r.patient_id) === pid)));
  }

  if (cleanPath === "/medical_records" && method === "GET") {
    const viewer = currentMockUser(state);
    let list = Number(viewer.role_id) === 4
      ? state.medicalRecords.filter(r => Number(r.patient_id) === Number(viewer.user_id))
      : [...state.medicalRecords];
    if (params.patient_id) list = list.filter((r) => Number(r.patient_id) === Number(params.patient_id));
    if (params.status && params.status !== "all") list = list.filter((r) => r.status === params.status);
    if (params.clinical_type && params.clinical_type !== "all") {
      list = list.filter((r) => r.clinical_type === params.clinical_type);
    }
    if (params.search) {
      const kw = String(params.search).trim().toLowerCase();
      list = list.filter(
        (r) =>
          `hs-${r.medical_record_id}`.includes(kw) ||
          String(r.patient_name || "").toLowerCase().includes(kw) ||
          String(r.phone || "").includes(kw) ||
          String(r.assigned_doctor_name || "").toLowerCase().includes(kw)
      );
    }
    const { items, total } = paginate(list, params);
    return respond(ok(items, { total }));
  }

  if (cleanPath === "/medical_records" && method === "POST") {
    const id = ++state.nextIds.record;
    const u = state.users.find((x) => Number(x.user_id) === Number(body.patient_id)) || currentMockUser(state);
    const isChronic = body.loai_benh_an === "MAN" || String(body.template_id || "").includes("CHRONIC");
    const rec = {
      medical_record_id: id,
      record_code: `HS-${id}`,
      patient_id: u.user_id,
      patient_name: u.full_name,
      phone: u.phone,
      gender: u.gender,
      dob: u.date_of_birth || "1995-01-01",
      bhyt: u.health_insurance_number || "",
      template_id: body.template_id || (isChronic ? "TMPL_URTICARIA_CHRONIC_INIT" : "TMPL_URTICARIA_ACUTE"),
      loai_benh_an: body.loai_benh_an || (isChronic ? "MAN" : "CAP"),
      clinical_type: isChronic ? "chronic" : "acute",
      status: body.status || "pending",
      assigned_doctor_id: null,
      assigned_doctor_name: "Chưa phân công",
      room_name: isChronic ? "Phòng 302 - Chuyên đề Mày đay" : "Phòng 301 - Khám Ban đầu",
      uas7_total: null,
      instructions: "Chờ bác sĩ tiếp nhận và đánh giá",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    state.medicalRecords.unshift(rec);
    saveState(state);
    return respond(ok(rec));
  }

  if ((m = cleanPath.match(/^\/doctor\/medical-records\/(\d+)\/accept$/)) && method === "POST") {
    const id = Number(m[1]);
    const rec = state.medicalRecords.find((r) => Number(r.medical_record_id) === id);
    if (!rec) return fail("Không tìm thấy bệnh án.", 404, 4001);
    const doc = currentMockUser(state);
    rec.status = "in_progress";
    rec.assigned_doctor_id = Number(doc.user_id || 201);
    rec.assigned_doctor_name = doc.full_name || "TS.BS. Nguyễn Văn Hùng";
    rec.updated_at = new Date().toISOString();
    saveState(state);
    return respond(ok(rec));
  }

  if ((m = cleanPath.match(/^\/doctor\/medical-records\/(\d+)\/complete$/)) && method === "POST") {
    const id = Number(m[1]);
    const rec = state.medicalRecords.find((r) => Number(r.medical_record_id) === id);
    if (!rec) return fail("Không tìm thấy bệnh án.", 404, 4001);
    rec.status = "completed";
    if (body.doctor_conclusion) rec.instructions = body.doctor_conclusion;
    rec.updated_at = new Date().toISOString();
    saveState(state);
    return respond(ok(rec));
  }

  if ((m = cleanPath.match(/^\/doctor\/medical-records\/(\d+)\/prescriptions$/)) && method === "POST") {
    const id = Number(m[1]);
    const rxId = ++state.nextIds.rx;
    const rx = {
      ma_don_thuoc: rxId,
      prescription_id: rxId,
      ma_phien_kham: state.sessionsByRecord[id]?.[0]?.ma_phien_kham || 151,
      notes: body.treatment_note || "",
      created_at: new Date().toISOString(),
      items: (body.items || []).map((it) => ({
        ten_thuoc: it.drug_name,
        lieu_dung: it.dosage,
        thoi_gian_dung: it.duration,
      })),
    };
    state.prescriptionsByRecord[id] = [...(state.prescriptionsByRecord[id] || []), rx];
    saveState(state);
    return respond(ok(rx));
  }

  if ((m = cleanPath.match(/^\/prescriptions\/(\d+)$/)) && method === "GET") {
    return respond(ok(state.prescriptionsByRecord[Number(m[1])] || []));
  }

  if ((m = cleanPath.match(/^\/(doctor\/medical-records\/(\d+)\/lab-results|lab-results\/(\d+))$/)) && method === "GET") {
    const id = Number(m[2] || m[3]);
    return respond(ok(state.labResultsByRecord[id] || []));
  }

  if (cleanPath === "/lab-requests" && method === "POST") {
    const id = Number(body.medical_record_id);
    const labId = ++state.nextIds.lab;
    const row = {
      ma_ket_qua_can_lam_sang: labId,
      id: labId,
      medical_record_id: id,
      xet_nghiem_khac: (body.tests || []).join(", "),
      can_lam_sang_khac_ghi_chu: body.note || "Chờ nhập kết quả xét nghiệm",
      thoi_diem_thuc_hien: new Date().toISOString(),
      trang_thai: "CHO_KET_QUA",
      items: (body.tests || []).map((t) => ({ test_name: t })),
    };
    state.labResultsByRecord[id] = [row, ...(state.labResultsByRecord[id] || [])];
    saveState(state);
    return respond(ok(row));
  }

  if ((m = cleanPath.match(/^\/doctor\/lab-results\/(\d+)$/)) && method === "PATCH") {
    const labId = Number(m[1]);
    for (const rows of Object.values(state.labResultsByRecord)) {
      const row = rows.find((r) => Number(r.ma_ket_qua_can_lam_sang) === labId);
      if (row) {
        Object.assign(row, body, { trang_thai: "HOAN_THANH", thoi_diem_thuc_hien: new Date().toISOString() });
        saveState(state);
        return respond(ok(row));
      }
    }
    return fail("Không tìm thấy phiếu xét nghiệm.", 404, 9992);
  }

  if ((m = cleanPath.match(/^\/doctor\/medical-records\/(\d+)\/lesion-images$/)) && method === "GET") {
    const id = Number(m[1]);
    return respond(ok(state.lesionEpisodes.filter((ep) => Number(ep.medical_record_id) === id)));
  }

  if ((m = cleanPath.match(/^\/doctor\/lesion-photos\/(\d+)\/analyze-ai$/)) && method === "POST") {
    const pid = Number(m[1]);
    for (const ep of state.lesionEpisodes) {
      for (const loc of ep.locations || []) {
        const photo = (loc.photos || []).find((p) => Number(p.photo_id) === pid);
        if (photo) {
          photo.hives_count = 11;
          photo.auas_score = 3;
          photo.ai_analysis = "AI phát hiện khoảng 11 nốt sẩn phù kích thước 1–3cm, điểm AUAS ước tính 3.";
          saveState(state);
          return respond(ok(photo));
        }
      }
    }
    return respond(ok({ photo_id: pid, hives_count: 8, auas_score: 2 }));
  }

  if ((m = cleanPath.match(/^\/medical_records\/(\d+)\/summary$/)) && method === "GET") {
    const rec = state.medicalRecords.find((r) => Number(r.medical_record_id) === Number(m[1]));
    if (!rec) return fail("Không tìm thấy bệnh án.", 404, 4001);
    return respond(ok({ medical_record_id: rec.medical_record_id, patient_name: rec.patient_name }));
  }

  if ((m = cleanPath.match(/^\/medical_records\/(\d+)\/history$/)) && method === "GET") {
    const id = Number(m[1]);
    const rec = state.medicalRecords.find((r) => Number(r.medical_record_id) === id);
    return respond(
      ok({
        sessions: state.sessionsByRecord[id] || [],
        timeline: [
          { timestamp: rec?.created_at || isoDaysAgo(2), event: "Khởi tạo hồ sơ sàng lọc" },
          { timestamp: rec?.updated_at || isoDaysAgo(0), event: "Cập nhật tiến trình điều trị" },
        ],
      })
    );
  }

  if ((m = cleanPath.match(/^\/medical_records\/(\d+)\/answers$/))) {
    const id = Number(m[1]);
    if (method === "GET") return respond(ok(state.answersByRecord[id] || []));
    if (method === "PUT") {
      state.answersByRecord[id] = body.answers || [];
      saveState(state);
      return respond(ok(state.answersByRecord[id]));
    }
  }

  if ((m = cleanPath.match(/^\/medical_records\/(\d+)\/sessions$/))) {
    const id = Number(m[1]);
    const list = state.sessionsByRecord[id] || [];
    if (method === "GET") return respond(ok(list));
    if (method === "POST") {
      const doc = currentMockUser(state);
      const item = {
        ma_phien_kham: ++state.nextIds.session,
        lan_kham_thu: list.length + 1,
        ngay_kham: new Date().toISOString(),
        ten_bac_si: doc.full_name || "TS.BS. Nguyễn Văn Hùng",
        tom_tat_buoi_kham: "Mở phiên tái khám định kỳ",
      };
      state.sessionsByRecord[id] = [item, ...list];
      saveState(state);
      return respond(ok(item));
    }
  }

  if ((m = cleanPath.match(/^\/medical_records\/(\d+)\/close$/)) && method === "POST") {
    const rec = state.medicalRecords.find((r) => Number(r.medical_record_id) === Number(m[1]));
    if (!rec) return fail("Không tìm thấy bệnh án.", 404, 4001);
    rec.status = "completed";
    rec.updated_at = new Date().toISOString();
    saveState(state);
    return respond(ok(rec));
  }

  if ((m = cleanPath.match(/^\/medical_records\/(\d+)$/))) {
    const id = Number(m[1]);
    const idx = state.medicalRecords.findIndex((r) => Number(r.medical_record_id) === id);
    if (idx < 0) return fail("Không tìm thấy bệnh án.", 404, 4001);
    const rec = state.medicalRecords[idx];
    if (method === "GET") return respond(ok(rec));
    if (method === "PUT") {
      if (body.chan_doan_ban_dau_phong_kham || body.doctor_conclusion) {
        rec.instructions = body.chan_doan_ban_dau_phong_kham || body.doctor_conclusion;
      }
      rec.updated_at = new Date().toISOString();
      saveState(state);
      return respond(ok(rec));
    }
    if (method === "DELETE") {
      const [removed] = state.medicalRecords.splice(idx, 1);
      saveState(state);
      return respond(ok(removed));
    }
  }

  // 5. PATIENT TRACKING (UAS7, AAS7, UCT, LESIONS, RED FLAG)
  if (cleanPath === "/red-flag-screening" && method === "POST") {
    return respond(ok({ recorded: true, emergency: Boolean(body.has_red_flag) }));
  }

  if (cleanPath === "/clinical-surveys/uct" && method === "GET") {
    const uid = Number(params.patient_id || currentMockUser(state).user_id || 301);
    let rows = state.uctSurveysByPatient[uid] || [];
    if (params.medical_record_id) {
      rows = rows.filter((x) => Number(x.medical_record_id) === Number(params.medical_record_id));
    }
    return respond(ok(rows));
  }
  if (cleanPath === "/clinical-surveys/uct" && method === "POST") {
    const uid = Number(currentMockUser(state).user_id || 301);
    const item = {
      id: Date.now(),
      patient_id: uid,
      medical_record_id: Number(body.medical_record_id || 1042),
      ...body,
      created_at: new Date().toISOString(),
    };
    state.uctSurveysByPatient[uid] = [item, ...(state.uctSurveysByPatient[uid] || [])];
    saveState(state);
    return respond(ok(item));
  }

  if (cleanPath === "/uas7-scores/eligibility" && method === "GET") {
    const uid = Number(currentMockUser(state).user_id || 301);
    const chronicRec =
      state.medicalRecords.find(
        (r) => Number(r.patient_id) === uid && r.clinical_type === "chronic" && r.status === "in_progress"
      ) || state.medicalRecords.find((r) => Number(r.patient_id) === uid) || state.medicalRecords[0];
    return respond(ok({ eligible: "true", medical_record_id: chronicRec.medical_record_id }));
  }

  if ((m = cleanPath.match(/^\/uas7-scores\/patient\/(\d+)$/)) && method === "GET") {
    const uid = Number(m[1]);
    let rows = state.uas7ScoresByPatient[uid] || [];
    if (params.medical_record_id) {
      rows = rows.filter((x) => Number(x.medical_record_id) === Number(params.medical_record_id));
    }
    return respond(ok(rows));
  }

  if (cleanPath === "/uas7-scores" && method === "POST") {
    const uid = Number(currentMockUser(state).user_id || 301);
    const list = state.uas7ScoresByPatient[uid] || (state.uas7ScoresByPatient[uid] = []);
    const item = {
      medical_record_id: Number(body.medical_record_id || 1042),
      score_date: body.score_date || dateDaysAgo(0),
      hss7: Number(body.hss7 || 0),
      iss7: Number(body.iss7 || 0),
      daily_score: Number(body.daily_score ?? Number(body.hss7 || 0) + Number(body.iss7 || 0)),
    };
    const idx = list.findIndex(
      (x) => x.score_date === item.score_date && Number(x.medical_record_id) === Number(item.medical_record_id)
    );
    if (idx >= 0) list[idx] = item;
    else list.unshift(item);
    saveState(state);
    return respond(ok(item));
  }

  if ((m = cleanPath.match(/^\/aas-scores\/patient\/(\d+)$/)) && method === "GET") {
    const uid = Number(m[1]);
    let rows = state.aasScoresByPatient[uid] || [];
    if (params.medical_record_id) {
      rows = rows.filter((x) => Number(x.ma_ho_so_man) === Number(params.medical_record_id));
    }
    return respond(ok(rows));
  }

  if (cleanPath === "/aas-scores" && method === "POST") {
    const uid = Number(currentMockUser(state).user_id || 301);
    const list = state.aasScoresByPatient[uid] || (state.aasScoresByPatient[uid] = []);
    const item = {
      ma_ho_so_man: Number(body.ma_ho_so_man || body.medical_record_id || 1042),
      ngay_theo_doi: body.ngay_theo_doi || body.score_date || dateDaysAgo(0),
      co_dot_sung_phu: Boolean(body.co_dot_sung_phu),
      diem_aas_ngay: Number(body.diem_aas_ngay || 0),
      muc_kho_chiu: body.muc_kho_chiu ?? 0,
      han_che_hoat_dong: body.han_che_hoat_dong ?? 0,
      anh_huong_ngoai_hinh: body.anh_huong_ngoai_hinh ?? 0,
      do_nang_tong_the: body.do_nang_tong_the ?? 0,
    };
    list.unshift(item);
    saveState(state);
    return respond(ok(item));
  }

  if (cleanPath === "/lesion-episodes/my" && method === "GET") {
    let list = state.lesionEpisodes;
    if (params.medical_record_id) {
      list = list.filter((ep) => Number(ep.medical_record_id) === Number(params.medical_record_id));
    }
    return respond(ok(list));
  }
  if (cleanPath === "/lesion-episodes" && method === "POST") {
    const ep = {
      episode_id: ++state.nextIds.episode,
      patient_id: currentMockUser(state).user_id || 301,
      medical_record_id: Number(body.medical_record_id || 1042),
      name: body.name || "Đợt tổn thương mới",
      created_at: new Date().toISOString(),
      locations: [],
      photos: [],
    };
    state.lesionEpisodes.unshift(ep);
    saveState(state);
    return respond(ok(ep));
  }
  if ((m = cleanPath.match(/^\/lesion-locations\/episode\/(\d+)$/)) && method === "GET") {
    const ep = state.lesionEpisodes.find((e) => Number(e.episode_id) === Number(m[1]));
    return respond(ok(ep?.locations || []));
  }
  if (cleanPath === "/lesion-locations" && method === "POST") {
    const ep = state.lesionEpisodes.find((e) => Number(e.episode_id) === Number(body.episode_id)) || state.lesionEpisodes[0];
    const loc = {
      location_id: ++state.nextIds.location,
      episode_id: ep.episode_id,
      body_part: body.body_part || "Vùng da khác",
      photos: [],
    };
    ep.locations.push(loc);
    saveState(state);
    return respond(ok(loc));
  }
  if (cleanPath === "/lesion-photos" && method === "GET") {
    const all = [];
    const targetRecordId = params.medical_record_id ? Number(params.medical_record_id) : null;
    for (const ep of state.lesionEpisodes) {
      if (targetRecordId && Number(ep.medical_record_id) !== targetRecordId) continue;
      for (const loc of ep.locations || []) {
        for (const p of loc.photos || []) all.push({ ...p, medical_record_id: ep.medical_record_id, body_part: loc.body_part, episode_name: ep.name });
      }
    }
    return respond(ok(all));
  }
  if (cleanPath === "/image-attachments/upload" && method === "POST") {
    return respond(ok({ attachment_id: Date.now(), url: "/images/clinic/clinic-urticaria-rash.jpg" }));
  }
  if (cleanPath === "/lesion-photos" && method === "POST") {
    const photo = {
      photo_id: ++state.nextIds.photo,
      image_url: body.image_url || "/images/clinic/clinic-urticaria-rash.jpg",
      milestone: body.milestone || "start",
      itch_score: body.itch_score ?? "0",
      taken_at: new Date().toISOString(),
      hives_count: null,
      auas_score: null,
      ai_analysis: null,
    };
    const ep =
      state.lesionEpisodes.find((e) => Number(e.episode_id) === Number(body.episode_id)) ||
      state.lesionEpisodes[0];
    const loc =
      ep?.locations?.find((l) => Number(l.location_id) === Number(body.location_id)) ||
      ep?.locations?.[0];
    if (loc) loc.photos.unshift(photo);
    saveState(state);
    return respond(ok(photo));
  }
  if (cleanPath === "/ai/inference" && method === "POST") {
    for (const ep of state.lesionEpisodes) {
      for (const loc of ep.locations || []) {
        const photo = (loc.photos || []).find((p) => Number(p.photo_id) === Number(body.photo_id));
        if (photo) {
          photo.hives_count = 9;
          photo.auas_score = 3;
          photo.ai_analysis = "AI phát hiện khoảng 9 nốt sẩn phù, điểm AUAS cục bộ: 3.";
          saveState(state);
          return respond(ok({ photo_id: body.photo_id, hives_count: 9, local_auas: 3, auas_score: 3 }));
        }
      }
    }
    return respond(ok({ photo_id: body.photo_id, hives_count: 9, local_auas: 3, auas_score: 3 }));
  }

  // 6. NOTIFICATIONS
  const mine = n => Number(n.recipient) === Number(currentMockUser(state).user_id);
  if (cleanPath === "/notifications" && method === "GET") {
    const inbox = state.notifications.filter(mine).sort((a,b) => b.created_at.localeCompare(a.created_at));
    const unread = inbox.filter(n => !n.is_read).length;
    const filtered = inbox.filter(n => (!params.unread_only || !n.is_read) && (!params.type || params.type === n.type));
    const { items, total } = paginate(filtered, params);
    return respond(ok({ items, unread_count: unread, total }));
  }
  if (cleanPath === "/notifications/read-all" && method === "PUT") {
    state.notifications.filter(mine).forEach((n) => { n.is_read = true; });
    saveState(state);
    return respond(ok({ success: true }));
  }
  if ((m = cleanPath.match(/^\/notifications\/(\d+)\/read$/)) && method === "PUT") {
    const n = state.notifications.find((x) => mine(x) && Number(x.id) === Number(m[1]));
    if (n) n.is_read = true;
    saveState(state);
    return respond(ok({ success: true }));
  }
  if ((m = cleanPath.match(/^\/notifications\/(\d+)$/)) && method === "DELETE") {
    state.notifications = state.notifications.filter((x) => !mine(x) || Number(x.id) !== Number(m[1]));
    saveState(state);
    return respond(ok({ success: true }));
  }

  return respond(ok(null));
}
