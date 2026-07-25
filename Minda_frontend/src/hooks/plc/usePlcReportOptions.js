// Minda_frontend/src/hooks/plc/usePlcReportOptions.js
import { useQuery } from "@tanstack/react-query";
import axiosHandler from "../../config/axiosconfig";

export const usePlcReportOptions = (options = {}) => {
  const { enabled = true } = options;

  return useQuery({
    queryKey: ["plc-report-options"],
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res = await axiosHandler.get("/plc-data/report/options");
      // The fallback must list every key the page reads, or a failed request
      // turns into "cannot read properties of undefined" instead of an empty
      // dropdown.
      return (
        res?.data?.data || {
          companies: [],
          plants: [],
          models: [],
          machines: [],
          modelsByMachine: {},
        }
      );
    },
    enabled,
  });
};