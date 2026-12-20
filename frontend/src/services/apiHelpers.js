export const DEFAULT_API_BASE_URL = "http://localhost:5000/api/v1";

export function resolveApiBaseUrl(env = {}) {
  return env.VITE_API_URL || env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;
}

export function extractArrayData(resOrData) {
  const payload = resOrData && resOrData.data !== undefined && resOrData.code !== undefined
    ? resOrData.data
    : resOrData;
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.items)) return payload.items;
  return [];
}

export function getErrorBusinessCode(error) {
  if (!error) return null;
  if (error.code !== undefined && error.code !== null && !Number.isNaN(Number(error.code))) {
    return Number(error.code);
  }
  const respCode = error.response?.data?.code;
  if (respCode !== undefined && respCode !== null && !Number.isNaN(Number(respCode))) {
    return Number(respCode);
  }
  return null;
}

export function getErrorHttpStatus(error) {
  if (!error) return null;
  if (error.status !== undefined && error.status !== null) {
    return Number(error.status);
  }
  if (error.response?.status !== undefined) {
    return Number(error.response.status);
  }
  return null;
}

export function isNotFoundError(error) {
  return getErrorHttpStatus(error) === 404 || getErrorBusinessCode(error) === 9992;
}

export function isForbiddenError(error) {
  return getErrorHttpStatus(error) === 403 || getErrorBusinessCode(error) === 1009;
}

export function isUnauthorizedError(error) {
  return getErrorHttpStatus(error) === 401 || getErrorBusinessCode(error) === 9998;
}

export function isConflictError(error) {
  const status = getErrorHttpStatus(error);
  const code = getErrorBusinessCode(error);
  return status === 409 || code === 9996 || code === 1010;
}

export function createNormalizedApiError(message, { code = null, status = null, response = null } = {}) {
  const err = new Error(message || "Đã xảy ra lỗi khi gọi máy chủ");
  err.code = code;
  err.status = status;
  if (response) err.response = response;
  return err;
}

export function isAuthRefreshExcludedUrl(url = "") {
  const normalized = String(url || "").toLowerCase();
  return (
    normalized.includes("/auth/login") ||
    normalized.includes("/auth/signup") ||
    normalized.includes("/auth/register") ||
    normalized.includes("/auth/refresh-token") ||
    normalized.includes("/auth/refresh_token") ||
    normalized.includes("/auth/forgot-password") ||
    normalized.includes("/auth/forgot_password") ||
    normalized.includes("/auth/reset-password") ||
    normalized.includes("/auth/reset_password")
  );
}

export function mapUserRole(user = {}) {
  const roles = { 1: "admin", 2: "doctor", 4: "patient" };
  const names = { admin: "admin", bac_si: "doctor", doctor: "doctor", benh_nhan: "patient", patient: "patient" };
  const name = String(user.role_name || user.role || "").trim().toLowerCase();
  const role = Object.hasOwn(names, name) ? names[name] : null;
  if (user.role_id == null) return role;
  const mapped = roles[Number(user.role_id)];
  return mapped && (!name || mapped === role) ? mapped : null;
}
