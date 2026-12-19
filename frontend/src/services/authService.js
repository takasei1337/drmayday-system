import apiClient, { clearAuthSession, getRefreshToken, getStoredUser, setAuthSession } from "./apiClient.js";
import { mapUserRole } from "./apiHelpers.js";

export const authService = {
  async login(phone, password) {
    const res = await apiClient.post("/auth/login", { phone, password });
    const data = res?.data || {};
    const finalUser = data.user_info || data.user || {};
    const mappedRole = mapUserRole(finalUser);
    if (!mappedRole) throw Object.assign(new Error("Tài khoản không thuộc vai trò được hỗ trợ."), {code:"UNSUPPORTED_ROLE"});
    const sessionUser = { ...finalUser, role: mappedRole };

    setAuthSession({
      token: data.token,
      refresh_token: data.refresh_token || null,
      user: sessionUser,
    });

    return {
      ...data,
      user: sessionUser,
      mappedRole,
    };
  },

  async signup(payload) {
    return apiClient.post("/auth/signup", payload);
  },

  async hisLookup(phoneOrParams) {
    const params = typeof phoneOrParams === "string" ? { phone: phoneOrParams } : phoneOrParams;
    return apiClient.get("/auth/his-lookup", { params });
  },

  async forgotPassword(phone) {
    return apiClient.post("/auth/forgot-password", { phone });
  },

  async resetPassword(payload) {
    return apiClient.post("/auth/reset-password", payload);
  },

  async changePassword(payload) {
    const res = await apiClient.post("/auth/change-password", payload);
    const data = res?.data || {};
    if (data.token) {
      const stored = getStoredUser();
      setAuthSession({
        token: data.token,
        refresh_token: data.refresh_token || null,
        user: stored || data.user_info || undefined,
      });
    }
    return res;
  },

  async logout() {
    const refreshToken = getRefreshToken();
    try {
      await apiClient.post("/auth/logout", refreshToken ? { refresh_token: refreshToken } : {}, {
        silent: true,
      });
    } catch {
      // Clear local session regardless of server logout response
    } finally {
      clearAuthSession();
    }
  },

  async getProfile(config = {}) {
    return apiClient.get("/profile", config);
  },

  async updateProfile(payload, config = {}) {
    const res = await apiClient.put("/profile", payload, config);
    const updated = res?.data || {};
    const stored = getStoredUser();
    if (stored && (stored.user_id || stored.phone)) {
      setAuthSession({
        user: {
          ...stored,
          full_name: updated.full_name || payload.full_name || stored.full_name,
          ma_his: updated.ma_his ?? payload.ma_his ?? stored.ma_his,
        },
      });
    }
    return res;
  },
};

export default authService;
