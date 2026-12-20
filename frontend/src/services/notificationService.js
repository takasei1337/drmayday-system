import apiClient from "./apiClient.js";
import { extractArrayData } from "./apiHelpers.js";

export const notificationService = {
  async list(params = {}, config = {}) {
    const res = await apiClient.get("/notifications", { params, ...config });
    const items = extractArrayData(res);
    const unreadCount = Number(
      res?.data?.unread_count ??
        items.filter((n) => !n.is_read && !n.isRead).length
    );
    const total = Number(res?.data?.total ?? items.length);
    return {
      items,
      unread_count: unreadCount,
      total,
    };
  },

  async markAllAsRead(config = {}) {
    return apiClient.put("/notifications/read-all", {}, config);
  },

  async markAsRead(notificationId, config = {}) {
    return apiClient.put(`/notifications/${notificationId}/read`, {}, config);
  },

  async deleteNotification(notificationId, config = {}) {
    return apiClient.delete(`/notifications/${notificationId}`, config);
  },
};

export default notificationService;
