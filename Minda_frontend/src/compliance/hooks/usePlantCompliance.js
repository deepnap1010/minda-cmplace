import { useQuery } from "@tanstack/react-query";
import complianceApi from "../api";

// One summary row per plant (assigned / filled / due-soon / overdue).
export const usePlantsSummary = () =>
  useQuery({ queryKey: ["compliance-plants-summary"], queryFn: () => complianceApi.plantsSummary() });

// Every required compliance for a plant, joined to its record + status.
export const usePlantAssigned = (plantId) =>
  useQuery({
    queryKey: ["compliance-plant-assigned", plantId],
    queryFn: () => complianceApi.plantAssigned(plantId),
    enabled: !!plantId,
  });

// Due-soon + overdue records for a plant — the dashboard alert panel.
export const usePlantNearExpiry = (plantId) =>
  useQuery({
    queryKey: ["compliance-plant-near-expiry", plantId],
    queryFn: () => complianceApi.plantNearExpiry(plantId),
    enabled: !!plantId,
  });

// The logged-in user's OWN plant view (fill list + near-expiry) in one call.
export const useMyPlantCompliance = () =>
  useQuery({ queryKey: ["compliance-my-plant"], queryFn: () => complianceApi.myPlantCompliance() });
