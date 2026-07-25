// The single bridge between this module and the host app: the shared axios
// instance (base URL + auth cookie handling). To reuse the module elsewhere,
// point this import at that project's axios and nothing else changes.
import axiosHandler from "../config/axiosconfig";

const BASE = "/compliance";

export const complianceApi = {
  // ---- register ----
  list: (params) => axiosHandler.get(`${BASE}/list`, { params }).then((r) => r.data),
  stats: (params) => axiosHandler.get(`${BASE}/stats`, { params }).then((r) => r.data?.data),
  create: (formData) =>
    axiosHandler.post(`${BASE}/create`, formData, { headers: { "Content-Type": "multipart/form-data" } }).then((r) => r.data),
  update: (id, formData) =>
    axiosHandler.put(`${BASE}/update/${id}`, formData, { headers: { "Content-Type": "multipart/form-data" } }).then((r) => r.data),
  remove: (id) => axiosHandler.delete(`${BASE}/delete/${id}`).then((r) => r.data),

  // ---- dynamic form config (params: plant_id, category_id, template_id) ----
  formConfig: (params = {}) => axiosHandler.get(`${BASE}/form-config`, { params }).then((r) => r.data?.data),

  // ---- catalog: categories with counts + sub-category definitions ----
  categoriesWithCounts: () => axiosHandler.get(`${BASE}/categories/with-counts`).then((r) => r.data?.data ?? []),
  templatesByCategory: (categoryId) => axiosHandler.get(`${BASE}/category/${categoryId}/templates`).then((r) => r.data?.data ?? []),
  allTemplates: () => axiosHandler.get(`${BASE}/templates`).then((r) => r.data?.data ?? []),
  createTemplate: (data) => axiosHandler.post(`${BASE}/template/create`, data).then((r) => r.data),
  updateTemplate: (id, data) => axiosHandler.put(`${BASE}/template/update/${id}`, data).then((r) => r.data),
  deleteTemplate: (id) => axiosHandler.delete(`${BASE}/template/delete/${id}`).then((r) => r.data),

  // ---- per-plant assignment ----
  plantsSummary: () => axiosHandler.get(`${BASE}/plants/summary`).then((r) => r.data?.data ?? []),
  plantAssigned: (plantId) => axiosHandler.get(`${BASE}/plant/${plantId}/assigned`).then((r) => r.data?.data ?? []),
  plantNearExpiry: (plantId) => axiosHandler.get(`${BASE}/plant/${plantId}/near-expiry`).then((r) => r.data?.data ?? []),
  myPlantCompliance: () => axiosHandler.get(`${BASE}/my/plant-compliance`).then((r) => r.data?.data ?? {}),

  // ---- categories ----
  categories: () => axiosHandler.get(`${BASE}/categories`).then((r) => r.data?.data),
  createCategory: (data) => axiosHandler.post(`${BASE}/category/create`, data).then((r) => r.data),
  updateCategory: (id, data) => axiosHandler.put(`${BASE}/category/update/${id}`, data).then((r) => r.data),
  categoryImpact: (id) => axiosHandler.get(`${BASE}/category/${id}/impact`).then((r) => r.data?.data),
  deleteCategory: (id, force = false) =>
    axiosHandler.delete(`${BASE}/category/delete/${id}${force ? "?force=true" : ""}`).then((r) => r.data),

  // ---- form-builder fields ----
  fields: (params) => axiosHandler.get(`${BASE}/fields`, { params }).then((r) => r.data?.data),
  createField: (data) => axiosHandler.post(`${BASE}/field/create`, data).then((r) => r.data),
  updateField: (id, data) => axiosHandler.put(`${BASE}/field/update/${id}`, data).then((r) => r.data),
  deleteField: (id) => axiosHandler.delete(`${BASE}/field/delete/${id}`).then((r) => r.data),
  bulkUpsertFields: (payload) => axiosHandler.post(`${BASE}/fields/bulk-upsert`, payload).then((r) => r.data),
  bulkDeleteFields: (payload) => axiosHandler.post(`${BASE}/fields/bulk-delete`, payload).then((r) => r.data),

  // ---- per-plant requirements ----
  plantRequirements: (plantId) => axiosHandler.get(`${BASE}/plant/${plantId}/requirements`).then((r) => r.data?.data),
  setPlantRequirements: (plantId, template_ids) =>
    axiosHandler.put(`${BASE}/plant/${plantId}/requirements`, { template_ids }).then((r) => r.data),

  // ---- host master data (plants / companies) used by the dropdowns ----
  plants: () => axiosHandler.get(`/plant/get-all-plant-data`).then((r) => r.data?.data ?? []),
  companies: () => axiosHandler.get(`/company/all-companies`).then((r) => r.data?.data ?? []),
};

export default complianceApi;
