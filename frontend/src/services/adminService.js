import apiClient from "./apiClient.js";
import { extractArrayData } from "./apiHelpers.js";

export const adminService = {
  // Users & RBAC
  async listUsers(params = {}, config = {}) {
    const res = await apiClient.get("/admin/users", { params, ...config });
    const items = extractArrayData(res);
    return { items, total: Number(res.total ?? res.data?.total ?? items.length) };
  },

  async usersByRole({role_id, page, limit, search, fetchAll}, config = {}) {
    const load = (page,limit) => this.listUsers({role_id,page,limit},config);
    if (!search && !fetchAll) return load(page,limit);
    // The API supports role filters only. Search needs every page of that role.
    const { items, total } = await load(1,100);
    const result = [...items];
    for (let n = 2; (n-1)*100 < total; n++) {
      const batch = await load(n,100);
      result.push(...batch.items);
    }
    return {items:result, total};
  },

  async getUserById(userId, config = {}) {
    const res = await apiClient.get(`/admin/users/${userId}`, config);
    return res?.data || null;
  },

  async createPatient(payload, config = {}) {
    const res = await apiClient.post("/doctor/patients", payload, config);
    return res?.data || null;
  },

  async createUser(payload, config = {}) {
    const res = await apiClient.post("/admin/users", payload, config);
    return res?.data || null;
  },

  async updateUser(userId, payload, config = {}) {
    const res = await apiClient.put(`/admin/users/${userId}`, payload, config);
    return res?.data || null;
  },

  async deleteUser(userId, config = {}) {
    const res = await apiClient.delete(`/admin/users/${userId}`, config);
    return res?.data || null;
  },

  async assignStaff(userId, payload, config = {}) {
    const res = await apiClient.put(`/admin/users/${userId}/assign`, payload, config);
    return res?.data || null;
  },

  async listRoles(config = {}) {
    const res = await apiClient.get("/roles", config);
    return extractArrayData(res);
  },

  async createRole(payload, config = {}) {
    const res = await apiClient.post("/roles", payload, config);
    return res?.data || null;
  },

  async listPermissions(config = {}) {
    const res = await apiClient.get("/permissions", config);
    return extractArrayData(res);
  },

  async createPermission(payload, config = {}) {
    const res = await apiClient.post("/permissions", payload, config);
    return res?.data || null;
  },

  async updatePermission(permissionId, payload, config = {}) {
    const res = await apiClient.put(`/permissions/${permissionId}`, payload, config);
    return res?.data || null;
  },

  async deletePermission(permissionId, config = {}) {
    const res = await apiClient.delete(`/permissions/${permissionId}`, config);
    return res?.data || null;
  },

  async getRolePermissions(roleId, config = {}) {
    const res = await apiClient.get(`/role_permissions/${roleId}`, config);
    return extractArrayData(res);
  },

  async assignRolePermissions(payload, config = {}) {
    const res = await apiClient.post("/role_permissions", payload, config);
    return res?.data || null;
  },

  async revokeRolePermission(roleId, permissionId, config = {}) {
    const res = await apiClient.delete(`/role_permissions/${roleId}/${permissionId}`, config);
    return res?.data || null;
  },

  // Topology (Branches, Departments, Rooms)
  async listBranches(config = {}) {
    const res = await apiClient.get("/branches", config);
    return extractArrayData(res);
  },

  async createBranch(payload, config = {}) {
    const res = await apiClient.post("/branches", payload, config);
    return res?.data || null;
  },

  async updateBranch(id, payload, config = {}) {
    const res = await apiClient.put(`/branches/${id}`, payload, config);
    return res?.data || null;
  },

  async deleteBranch(id, config = {}) {
    const res = await apiClient.delete(`/branches/${id}`, config);
    return res?.data || null;
  },

  async listDepartments(params = {}, config = {}) {
    const res = await apiClient.get("/departments", { params, ...config });
    return extractArrayData(res);
  },

  async createDepartment(payload, config = {}) {
    const res = await apiClient.post("/departments", payload, config);
    return res?.data || null;
  },

  async updateDepartment(id, payload, config = {}) {
    const res = await apiClient.put(`/departments/${id}`, payload, config);
    return res?.data || null;
  },

  async deleteDepartment(id, config = {}) {
    const res = await apiClient.delete(`/departments/${id}`, config);
    return res?.data || null;
  },

  async listRooms(params = {}, config = {}) {
    const res = await apiClient.get("/rooms", { params, ...config });
    return extractArrayData(res);
  },

  async createRoom(payload, config = {}) {
    const res = await apiClient.post("/rooms", payload, config);
    return res?.data || null;
  },

  async updateRoom(id, payload, config = {}) {
    const res = await apiClient.put(`/rooms/${id}`, payload, config);
    return res?.data || null;
  },

  async deleteRoom(id, config = {}) {
    const res = await apiClient.delete(`/rooms/${id}`, config);
    return res?.data || null;
  },

  // Templates & Form Builder
  async listTemplates({ page = 1, limit = 1, ...config } = {}) {
    const res = await apiClient.get("/templates/all", { params: { page, limit }, ...config });
    const items = extractArrayData(res);
    return { items, total: Number(res.total ?? res.data?.total ?? items.length) };
  },

  async getTemplateDetail(templateIdOrCode, config = {}) {
    const res = await apiClient.get(`/templates/${templateIdOrCode}`, config);
    return res?.data || null;
  },

  async createTemplate(payload, config = {}) {
    const res = await apiClient.post("/templates", payload, config);
    return res?.data || null;
  },

  async updateTemplate(idOrCode, payload, config = {}) {
    const res = await apiClient.put(`/templates/${idOrCode}`, payload, config);
    return res?.data || null;
  },

  async deleteTemplate(idOrCode, config = {}) {
    const res = await apiClient.delete(`/templates/${idOrCode}`, config);
    return res?.data || null;
  },

  async createSection(templateIdOrCode, payload, config = {}) {
    const res = await apiClient.post(`/templates/${templateIdOrCode}/sections`, payload, config);
    return res?.data || null;
  },

  async updateSection(sectionId, payload, config = {}) {
    const res = await apiClient.put(`/templates/sections/${sectionId}`, payload, config);
    return res?.data || null;
  },

  async deleteSection(sectionId, config = {}) {
    const res = await apiClient.delete(`/templates/sections/${sectionId}`, config);
    return res?.data || null;
  },

  async createQuestion(sectionId, payload, config = {}) {
    const res = await apiClient.post(`/templates/sections/${sectionId}/questions`, payload, config);
    return res?.data || null;
  },

  async updateQuestion(questionId, payload, config = {}) {
    const res = await apiClient.put(`/templates/questions/${questionId}`, payload, config);
    return res?.data || null;
  },

  async deleteQuestion(questionId, config = {}) {
    const res = await apiClient.delete(`/templates/questions/${questionId}`, config);
    return res?.data || null;
  },
};

export default adminService;
