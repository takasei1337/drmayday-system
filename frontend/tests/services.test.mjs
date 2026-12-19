import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_API_BASE_URL,
  resolveApiBaseUrl,
  extractArrayData,
  getErrorBusinessCode,
  getErrorHttpStatus,
  isNotFoundError,
  isForbiddenError,
  isUnauthorizedError,
  isConflictError,
  createNormalizedApiError,
  isAuthRefreshExcludedUrl,
  mapUserRole,
} from "../src/services/apiHelpers.js";
import { normalizeClassifyQuestions } from "../src/services/medicalRecordService.js";
import { doctorService } from "../src/services/doctorService.js";
import { medicalRecordService } from "../src/services/medicalRecordService.js";
import { notificationService } from "../src/services/notificationService.js";
import apiClient from "../src/services/apiClient.js";

test("resolveApiBaseUrl prefers VITE_API_URL then VITE_API_BASE_URL then default", () => {
  assert.equal(resolveApiBaseUrl({}), DEFAULT_API_BASE_URL);
  assert.equal(
    resolveApiBaseUrl({ VITE_API_BASE_URL: "http://example.com/api/v1" }),
    "http://example.com/api/v1"
  );
  assert.equal(
    resolveApiBaseUrl({
      VITE_API_URL: "https://api.mayday.vn/api/v1",
      VITE_API_BASE_URL: "http://ignored.local",
    }),
    "https://api.mayday.vn/api/v1"
  );
});

test("extractArrayData unwraps array payloads and paginated { items } payloads uniformly", () => {
  assert.deepEqual(extractArrayData({ code: "1000", data: [{ id: 1 }] }), [{ id: 1 }]);
  assert.deepEqual(extractArrayData({ code: "1000", data: { items: [{ id: 2 }], total: 1 } }), [{ id: 2 }]);
  assert.deepEqual(extractArrayData([{ id: 3 }]), [{ id: 3 }]);
  assert.deepEqual(extractArrayData(null), []);
});

test("business error code & status classifiers detect 404/9992, 403/1009, 401/9998, 409/1010/9996", () => {
  const notFound = createNormalizedApiError("Not found", { code: 9992, status: 404 });
  assert.equal(getErrorBusinessCode(notFound), 9992);
  assert.equal(getErrorHttpStatus(notFound), 404);
  assert.equal(isNotFoundError(notFound), true);
  assert.equal(isForbiddenError(notFound), false);

  const forbidden = createNormalizedApiError("Forbidden", { code: 1009, status: 403 });
  assert.equal(isForbiddenError(forbidden), true);
  assert.equal(isNotFoundError(forbidden), false);

  const unauthorized = createNormalizedApiError("Unauthorized", { code: 9998, status: 401 });
  assert.equal(isUnauthorizedError(unauthorized), true);

  const conflict = createNormalizedApiError("Conflict", { code: 1010, status: 409 });
  assert.equal(isConflictError(conflict), true);
});

test("isAuthRefreshExcludedUrl excludes login, signup, refresh-token, and password reset routes", () => {
  assert.equal(isAuthRefreshExcludedUrl("/auth/login"), true);
  assert.equal(isAuthRefreshExcludedUrl("/auth/refresh-token"), true);
  assert.equal(isAuthRefreshExcludedUrl("/auth/reset_password"), true);
  assert.equal(isAuthRefreshExcludedUrl("/medical_records/12"), false);
});

test("mapUserRole map backend role metadata accurately", () => {
  assert.equal(mapUserRole({ role_id: 1, role_name: "admin" }), "admin");
  assert.equal(mapUserRole({ role_id: 2, role_name: "bac_si" }), "doctor");
  assert.equal(mapUserRole({ role_id: 3, role_name: "dieu_duong" }), null);
  assert.equal(mapUserRole({ role_id: 4, role_name: "benh_nhan" }), "patient");
});

test("normalizeClassifyQuestions maps GET /medical_records/classify-questions schema", () => {
  const backendPayload = [
    {
      question_id: "Q_DURATION_WEEKS",
      question_text: "Triệu chứng mày đay kéo dài bao lâu?",
      type_question: "RADIO",
      options: [
        { id: 1, option_text: "Dưới 6 tuần (Mày đay cấp tính)", option_value: "LT_6_WEEKS" },
        { id: 2, option_text: "Từ 6 tuần trở lên (Mày đay mạn tính)", option_value: "GE_6_WEEKS" },
      ],
    },
  ];
  const normalized = normalizeClassifyQuestions(backendPayload);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].question_id, "Q_DURATION_WEEKS");
  assert.equal(normalized[0].type_question, "radio");
  assert.equal(normalized[0].options[0].option_value, "LT_6_WEEKS");
});

test("doctorService.getHydratedRecordById calls GET /medical_records/:id directly and propagates 404/403", async () => {
  const originalGet = apiClient.get;
  const calls = [];
  apiClient.get = async (url) => {
    calls.push(url);
    if (url === "/medical_records/42") {
      return {
        code: "1000",
        data: {
          medical_record_id: 42,
          patient_id: 108,
          template_id: "TMPL_URTICARIA_ACUTE",
          status: "in_progress",
          instructions: "Theo dõi dị ứng cấp",
        },
      };
    }
    if (url === "/medical_records/42/summary") {
      return { code: "1000", data: { patient_name: "Trần Văn A" } };
    }
    if (url === "/patients/108") {
      return { code: "1000", data: { ma_tai_khoan: 108, ho_ten: "Trần Văn A", so_dien_thoai: "0901234567", bhyt_so_the: "HS401" } };
    }
    if (url === "/medical_records/42/answers") {
      return { code: "1000", data: [] };
    }
    if (url === "/medical_records/99999") {
      throw createNormalizedApiError("Không tìm thấy hồ sơ bệnh án #99999", { code: 9992, status: 404 });
    }
    throw new Error(`Unexpected GET ${url}`);
  };

  try {
    const hydrated = await doctorService.getHydratedRecordById(42);
    assert.ok(calls.includes("/medical_records/42"));
    assert.equal(hydrated.record_code, "HS-42");
    assert.equal(hydrated.patient_name, "Trần Văn A");
    assert.equal(hydrated.phone, "0901234567");
    assert.equal(hydrated.bhyt, "HS401");
    assert.equal(hydrated.clinical_type, "acute");
    assert.equal(hydrated.uas7_total, null);

    await assert.rejects(() => doctorService.getHydratedRecordById(99999), (err) => isNotFoundError(err));
  } finally {
    apiClient.get = originalGet;
  }
});

test("medicalRecordService.getFullRecordBundle fetches GET /medical_records/:id + clinical resources", async () => {
  const originalGet = apiClient.get;
  apiClient.get = async (url) => {
    if (url === "/medical_records/77") {
      return {
        code: "1000",
        data: {
          medical_record_id: 77,
          patient_id: 10,
          template_id: "TMPL_URTICARIA_CHRONIC_INIT",
          status: "completed",
          instructions: "Mày đay mạn tính tự phát",
        },
      };
    }
    if (url === "/medical_records/77/summary") return { code: "1000", data: { patient_name: "Lê Thị B" } };
    if (url === "/medical_records/77/answers") return { code: "1000", data: [{ question_id: "Q1", answer_text: "Có" }] };
    if (url === "/medical_records/77/history") return { code: "1000", data: { timeline: [{ event: "CREATED" }], sessions: [] } };
    if (url === "/prescriptions/77") return { code: "1000", data: [{ items: [{ ten_thuoc: "Bilastine 20mg" }] }] };
    if (url === "/lab-results/77") return { code: "1000", data: [] };
    if (url === "/templates/TMPL_URTICARIA_CHRONIC_INIT") return { code: "1000", data: { name: "Mẫu Mạn tính", sections: [] } };
    if (url === "/medical_records/88") {
      throw createNormalizedApiError("Không có quyền", { code: 1009, status: 403 });
    }
    throw new Error(`Unexpected GET ${url}`);
  };

  try {
    const bundle = await medicalRecordService.getFullRecordBundle(77);
    assert.equal(bundle.record_code, "HS-77");
    assert.equal(bundle.patient_name, "Lê Thị B");
    assert.equal(bundle.answers.length, 1);
    assert.equal(bundle.prescriptions.length, 1);
    assert.equal(bundle.template.name, "Mẫu Mạn tính");

    await assert.rejects(() => medicalRecordService.getFullRecordBundle(88), (err) => isForbiddenError(err));
  } finally {
    apiClient.get = originalGet;
  }
});

test("doctorService.getQueue propagates 403 without retrying another endpoint", async () => {
  const original = apiClient.get;
  const urls = [];
  try {
    apiClient.get = async url => {
      urls.push(url);
      throw createNormalizedApiError("Forbidden", {status:403});
    };
    await assert.rejects(doctorService.getQueue(), {status:403});
    assert.deepEqual(urls, ["/doctor/queue"]);
  } finally {
    apiClient.get = original;
  }
});

test("notificationService.list normalizes unread_count and total", async () => {
  const originalGet = apiClient.get;
  apiClient.get = async () => ({
    code: "1000",
    data: {
      items: [
        { id: 1, title: "A", is_read: false },
        { id: 2, title: "B", is_read: true },
      ],
      unread_count: 1,
      total: 2,
    },
  });

  try {
    const res = await notificationService.list();
    assert.equal(res.items.length, 2);
    assert.equal(res.unread_count, 1);
    assert.equal(res.total, 2);
  } finally {
    apiClient.get = originalGet;
  }
});
