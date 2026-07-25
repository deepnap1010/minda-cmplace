import { useQuery } from "@tanstack/react-query";
import complianceApi from "../api";

// The dynamic form definition. Params: { plant_id, category_id, template_id }.
// When template_id is given it also returns the definition + prefill values.
export const useComplianceFormConfig = (params = {}, enabled = true) =>
  useQuery({
    queryKey: ["compliance-form-config", params],
    queryFn: () => complianceApi.formConfig(params),
    enabled,
  });
