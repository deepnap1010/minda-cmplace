import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import complianceApi from "../api";

// Register list + dashboard stats + create/update/delete. Mutations take a
// FormData (a certificate file may ride along).
export const useComplianceRegister = (filters = {}, options = {}) => {
  const qc = useQueryClient();
  const { enableList = true, enableStats = true } = options;
  const {
    search = "", page = 1, limit = 10,
    category_id = "", status = "", company_id = "", plant_id = "",
  } = filters;

  const listQuery = useQuery({
    queryKey: ["compliance-list", { search, page, limit, category_id, status, company_id, plant_id }],
    queryFn: async () => {
      const res = await complianceApi.list({ search, page, limit, category_id, status, company_id, plant_id });
      return { items: res?.data ?? [], pagination: res?.pagination ?? {} };
    },
    enabled: enableList,
    placeholderData: keepPreviousData,
  });

  const statsQuery = useQuery({
    queryKey: ["compliance-stats", { company_id, plant_id, category_id }],
    queryFn: () => complianceApi.stats({ company_id, plant_id, category_id }),
    enabled: enableStats,
    placeholderData: keepPreviousData,
  });

  const invalidate = () => {
    // Refresh every view a fill/edit can affect.
    for (const key of [
      "compliance-list", "compliance-stats",
      "compliance-plant-assigned", "compliance-plant-near-expiry",
      "compliance-plants-summary", "compliance-my-plant",
    ]) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };

  // Surfaces both { message } errors and Yup { errors: [{ path, message }] }.
  const errMsg = (e, fallback) =>
    e?.response?.data?.message ||
    e?.response?.data?.errors?.[0]?.message ||
    fallback;

  const create = useMutation({
    mutationFn: (formData) => complianceApi.create(formData),
    onSuccess: (data) => { invalidate(); toast.success(data?.message || "Compliance created"); },
    onError: (e) => toast.error(errMsg(e, "Failed to create compliance")),
  });

  const update = useMutation({
    mutationFn: ({ id, formData }) => complianceApi.update(id, formData),
    onSuccess: (data) => { invalidate(); toast.success(data?.message || "Compliance updated"); },
    onError: (e) => toast.error(errMsg(e, "Failed to update compliance")),
  });

  const remove = useMutation({
    mutationFn: (id) => complianceApi.remove(id),
    onSuccess: (data) => { invalidate(); toast.success(data?.message || "Compliance deleted"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to delete compliance"),
  });

  return { listQuery, statsQuery, create, update, remove };
};
