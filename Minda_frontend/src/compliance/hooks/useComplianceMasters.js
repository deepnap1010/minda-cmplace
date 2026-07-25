import { useQuery } from "@tanstack/react-query";
import complianceApi from "../api";

// Plants + companies for the module's dropdowns. Kept here so the module stays
// self-contained (no reliance on the host's own plant/company hooks).
export const useComplianceMasters = () => {
  const plantsQuery = useQuery({ queryKey: ["compliance-plants"], queryFn: () => complianceApi.plants() });
  const companiesQuery = useQuery({ queryKey: ["compliance-companies"], queryFn: () => complianceApi.companies() });
  return {
    plants: plantsQuery.data ?? [],
    companies: companiesQuery.data ?? [],
    plantsQuery,
    companiesQuery,
  };
};
