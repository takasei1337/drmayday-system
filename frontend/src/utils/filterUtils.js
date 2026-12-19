export function normalizeClinicalType(raw) {
  const value = String(raw || "").trim();
  if (["acute", "CAP", "CAP_TINH"].includes(value)) return "acute";
  if (["chronic", "MAN", "MAN_TINH"].includes(value)) return "chronic";
  if (["custom", "TUY_CHINH"].includes(value)) return "custom";
  return "unknown";
}

export const CLINICAL_TYPE_FILTER_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: "acute", label: "Mày đay Cấp tính" },
  { value: "chronic", label: "Mày đay Mạn tính" },
  { value: "custom", label: "Phiếu khám Tùy chỉnh" },
  { value: "unknown", label: "Chưa rõ thể bệnh" },
];

export function normalizeGender(raw) {
  const value = String(raw || "").trim().toLowerCase();
  if (["male", "nam"].includes(value)) return "male";
  if (["female", "nu", "nữ"].includes(value)) return "female";
  return "";
}

function toLocalYmd(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function inDateRange(iso, fromDate, toDate) {
  if (!fromDate && !toDate) return true;
  const ymd = toLocalYmd(iso);
  if (!ymd) return false;
  if (fromDate && ymd < fromDate) return false;
  if (toDate && ymd > toDate) return false;
  return true;
}

export function isDateRangeInvalid(fromDate, toDate) {
  return Boolean(fromDate && toDate && fromDate > toDate);
}
