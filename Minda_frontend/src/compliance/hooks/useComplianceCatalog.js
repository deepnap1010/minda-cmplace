import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import complianceApi from "../api";

// The catalog: 8 categories with sub-category counts, and CRUD for the
// sub-category compliance definitions inside a category.
export const useComplianceCatalog = (categoryId) => {
  const qc = useQueryClient();

  const categoriesQuery = useQuery({
    queryKey: ["compliance-categories-counts"],
    queryFn: () => complianceApi.categoriesWithCounts(),
  });

  const templatesQuery = useQuery({
    queryKey: ["compliance-templates", categoryId],
    queryFn: () => complianceApi.templatesByCategory(categoryId),
    enabled: !!categoryId,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["compliance-templates"] });
    qc.invalidateQueries({ queryKey: ["compliance-categories-counts"] });
    qc.invalidateQueries({ queryKey: ["compliance-plant-assigned"] });
  };

  const create = useMutation({
    mutationFn: (data) => complianceApi.createTemplate(data),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Sub-category added"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to add sub-category"),
  });

  const update = useMutation({
    mutationFn: ({ id, data }) => complianceApi.updateTemplate(id, data),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Sub-category updated"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to update sub-category"),
  });

  const remove = useMutation({
    mutationFn: (id) => complianceApi.deleteTemplate(id),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Sub-category deleted"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to delete sub-category"),
  });

  return { categoriesQuery, templatesQuery, create, update, remove };
};
