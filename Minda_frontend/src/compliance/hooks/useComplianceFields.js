import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import complianceApi from "../api";

// Form-builder (CMS) field management used by the Field Studio page.
export const useComplianceFields = (params = {}) => {
  const qc = useQueryClient();

  const fieldsQuery = useQuery({
    queryKey: ["compliance-fields", params],
    queryFn: () => complianceApi.fields(params),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["compliance-fields"] });
    qc.invalidateQueries({ queryKey: ["compliance-form-config"] });
  };

  const create = useMutation({
    mutationFn: (data) => complianceApi.createField(data),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Field created"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to create field"),
  });

  const update = useMutation({
    mutationFn: ({ id, data }) => complianceApi.updateField(id, data),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Field updated"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to update field"),
  });

  const remove = useMutation({
    mutationFn: (id) => complianceApi.deleteField(id),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Field deleted"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to delete field"),
  });

  // Scoped bulk add/update: { field_key, definition, template_ids?, category_ids? }
  const bulkUpsert = useMutation({
    mutationFn: (payload) => complianceApi.bulkUpsertFields(payload),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Field applied"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to apply field"),
  });

  // Scoped bulk delete: { field_key, template_ids? , category_ids? }
  const bulkRemove = useMutation({
    mutationFn: (payload) => complianceApi.bulkDeleteFields(payload),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Fields deleted"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to delete fields"),
  });

  return { fieldsQuery, create, update, remove, bulkUpsert, bulkRemove };
};
