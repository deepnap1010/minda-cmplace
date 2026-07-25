import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import complianceApi from "../api";

export const useComplianceCategories = () => {
  const qc = useQueryClient();

  const categoriesQuery = useQuery({
    queryKey: ["compliance-categories"],
    queryFn: () => complianceApi.categories(),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["compliance-categories"] });
    qc.invalidateQueries({ queryKey: ["compliance-categories-counts"] }); // dashboard cards
    qc.invalidateQueries({ queryKey: ["compliance-form-config"] });
  };

  const create = useMutation({
    mutationFn: (data) => complianceApi.createCategory(data),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Category created"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to create category"),
  });

  const update = useMutation({
    mutationFn: ({ id, data }) => complianceApi.updateCategory(id, data),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Category updated"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to update category"),
  });

  const remove = useMutation({
    mutationFn: (id) => complianceApi.deleteCategory(id),
    onSuccess: (d) => { invalidate(); toast.success(d?.message || "Category deleted"); },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to delete category"),
  });

  return { categoriesQuery, create, update, remove };
};
