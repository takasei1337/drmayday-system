import {trackRequest} from "../ds2/activity.js";
import { forgetSearchHistory } from "../utils/searchUtils.js";
import axios from "axios";
import toast from "react-hot-toast";
import {
  createNormalizedApiError,
  isAuthRefreshExcludedUrl,
  resolveApiBaseUrl,
} from "./apiHelpers.js";

function displayError(message, status) {
  if (status >= 500 || typeof message !== "string" || message.length > 240 ||
      /stack trace|prisma|sqlstate|<html|<!doctype|exception|TypeError|ECONN|\bat \S+ \(.+:\d+|bearer |token[=:]|\b0\d{9}\b/i.test(message)) {
    return "Không thể hoàn tất yêu cầu. Vui lòng thử lại sau.";
  }
  return message || "Thao tác không thành công.";
}

export const API_BASE_URL = resolveApiBaseUrl(import.meta.env || {});

const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/emergency-triage"];

export function getAccessToken() {
  try {
    return localStorage.getItem("token");
  } catch {
    return null;
  }
}

export function getRefreshToken() {
  try {
    return localStorage.getItem("refresh_token");
  } catch {
    return null;
  }
}

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}") || {};
  } catch {
    return {};
  }
}

export function setAuthSession({ token, refresh_token, user } = {}) {
  try {
    if (user && user.user_id !== getStoredUser().user_id) forgetSearchHistory();
    if (token) localStorage.setItem("token", token);
    if (refresh_token) localStorage.setItem("refresh_token", refresh_token);
    if (user) localStorage.setItem("user", JSON.stringify(user));
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthSession() {
  forgetSearchHistory();
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
  } catch {
    // Ignore storage errors
  }
}

const isMockMode =
  typeof import.meta !== "undefined" &&
  import.meta.env &&
  String(import.meta.env.VITE_USE_MOCK) === "true";

let mockAdapterPromise = null;
async function resolveAdapter(config) {
  if (isMockMode) {
    if (!mockAdapterPromise) {
      mockAdapterPromise = import("./mockAdapter.js").then((mod) => mod.mockAxiosAdapter);
    }
    const mockAxiosAdapter = await mockAdapterPromise;
    return mockAxiosAdapter(config);
  }
  return axios.getAdapter(axios.defaults.adapter)(config);
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
  adapter: (config) => trackRequest(() => resolveAdapter(config)),
});

let refreshPromise = null;

async function attemptTokenRefresh() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = trackRequest(() =>
      axios.post(
        `${API_BASE_URL}/auth/refresh-token`,
        { refresh_token: refreshToken },
        {
          timeout: 10000,
          headers: {
            "Content-Type": "application/json",
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
        }
      )
    )
      .then((res) => {
        const body = res?.data;
        if (body && Number(body.code) === 1000 && body.data?.token) {
          setAuthSession({
            token: body.data.token,
            refresh_token: body.data.refresh_token || refreshToken,
          });
          return body.data.token;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

// Request Interceptor: Tự động đính kèm Bearer JWT Token
apiClient.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

function handleTokenInvalid(errorMessage, silent) {
  if (!PUBLIC_PATHS.includes(window.location.pathname)) {
    if (!silent) {
      toast.error("Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại!", {
        id: "api-err-auth-expired",
      });
    }
    clearAuthSession();
    window.location.href = "/login?from=" + encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
  } else if (!silent && errorMessage) {
    toast.error(errorMessage, { id: "api-err-auth-public" });
  }
}

async function retryWithRefreshedToken(originalConfig) {
  if (!originalConfig || originalConfig._retry || isAuthRefreshExcludedUrl(originalConfig.url)) {
    return null;
  }
  const newToken = await attemptTokenRefresh();
  if (!newToken) return null;

  originalConfig._retry = true;
  originalConfig.headers = {
    ...(originalConfig.headers || {}),
    Authorization: `Bearer ${newToken}`,
  };
  return apiClient(originalConfig);
}

// Response Interceptor: Xử lý ApiResponse chuẩn Sheet & Refresh Token Rotation
apiClient.interceptors.response.use(
  async (response) => {
    const resData = response.data;
    const silent = Boolean(response.config?.silent);

    if (resData && resData.code !== undefined) {
      const codeNum = Number(resData.code);
      if (codeNum === 1000) {
        return resData;
      }

      const msg = displayError(resData.message, response.status);
      if (codeNum === 9998) {
        const retried = await retryWithRefreshedToken(response.config);
        if (retried) return retried;
        handleTokenInvalid(msg, silent);
      } else if (!silent) {
        toast.error(msg, { id: `api-err-${codeNum}-${msg}` });
      }
      return Promise.reject(
        createNormalizedApiError(msg, {
          code: codeNum,
          status: response.status,
          response,
        })
      );
    }

    return response;
  },
  async (error) => {
    if (
      axios.isCancel(error) ||
      error?.code === "ERR_CANCELED" ||
      error?.name === "CanceledError"
    ) {
      return Promise.reject(error);
    }
    const silent = Boolean(error.config?.silent);
    if (error.response) {
      const { status, data } = error.response;
      const codeNum = data?.code !== undefined ? Number(data.code) : null;
      const errorMessage = displayError(data?.message, status);

      if (codeNum === 9998 || status === 401) {
        const retried = await retryWithRefreshedToken(error.config);
        if (retried) return retried;
        handleTokenInvalid(errorMessage, silent);
        return Promise.reject(
          createNormalizedApiError(errorMessage, { code: codeNum ?? 9998, status, response: error.response })
        );
      }

      const toastId = `api-err-${status}-${errorMessage}`;
      if (codeNum === 1009 || status === 403) {
        if (!silent) toast.error(errorMessage || "Bạn không có quyền thực hiện chức năng này!", { id: toastId });
      } else if (codeNum === 9992 || status === 404) {
        if (!silent) toast.error(errorMessage || "Không tìm thấy tài nguyên yêu cầu!", { id: toastId });
      } else if (codeNum === 9996 || codeNum === 1010 || status === 409) {
        if (!silent) toast.error(errorMessage || "Dữ liệu trùng lặp hoặc thao tác đã thực hiện!", { id: toastId });
      } else if (!silent) {
        toast.error(errorMessage, { id: toastId });
      }
      return Promise.reject(
        createNormalizedApiError(errorMessage, { code: codeNum, status, response: error.response })
      );
    }

    if (error.request) {
      if (error.code === "ERR_CANCELED") {
        return Promise.reject(error);
      }
      if (!silent) {
        toast.error("Không thể kết nối. Kiểm tra mạng rồi thử lại.", { id: "api-err-network" });
      }
      return Promise.reject(createNormalizedApiError("Không thể kết nối. Kiểm tra mạng rồi thử lại.", { code: null, status: null }));
    }

    if (!silent) {
      toast.error(error.message || "Đã xảy ra lỗi không xác định!", { id: "api-err-unknown" });
    }
    return Promise.reject(error);
  }
);

export default apiClient;
