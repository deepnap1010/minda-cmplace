import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import complianceApi from "../api";

// A plant's required compliance categories, and a save that replaces the whole set.
export const usePlantRequirements = (plantId) => {
  const qc = useQueryClient();

  const requirementsQuery = useQuery({
    queryKey: ["compliance-plant-requirements", plantId],
    queryFn: () => complianceApi.plantRequirements(plantId),
    enabled: !!plantId,
  });

  const save = useMutation({
    mutationFn: ({ template_ids }) => complianceApi.setPlantRequirements(plantId, template_ids),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["compliance-plant-requirements", plantId] });
      qc.invalidateQueries({ queryKey: ["compliance-form-config"] });
      qc.invalidateQueries({ queryKey: ["compliance-plants-summary"] });
      qc.invalidateQueries({ queryKey: ["compliance-plant-assigned"] });
      qc.invalidateQueries({ queryKey: ["compliance-my-plant"] });
      toast.success(d?.message || "Requirements saved");
    },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to save requirements"),
  });

  return { requirementsQuery, save };
};
