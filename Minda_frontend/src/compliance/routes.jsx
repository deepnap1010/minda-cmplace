import { lazy } from "react";

// The compliance module owns its route definitions (mirrors the backend module).
// The host app imports `complianceRoutes` and wraps each `component` in its auth +
// layout shell — plug-and-play, exactly like src/cng/routes.jsx.
const ComplianceDashboard = lazy(() => import("./pages/ComplianceDashboard"));
const CategoryDetail = lazy(() => import("./pages/CategoryDetail"));
const PlantCompliance = lazy(() => import("./pages/PlantCompliance"));
const ComplianceFieldStudio = lazy(() => import("./pages/ComplianceFieldStudio"));
const PlantRequirements = lazy(() => import("./pages/PlantRequirements"));
const MyPlantCompliance = lazy(() => import("./pages/MyPlantCompliance"));

// [{ path, component }] — the host decides how to protect/wrap each component.
export const complianceRoutes = [
  { path: "/compliance", component: ComplianceDashboard },
  { path: "/compliance/category/:categoryId", component: CategoryDetail },
  { path: "/compliance/plant/:plantId", component: PlantCompliance },
  { path: "/compliance/my-plant", component: MyPlantCompliance },
  { path: "/compliance/field-studio", component: ComplianceFieldStudio },
  { path: "/compliance/plant-requirements", component: PlantRequirements },
];

export default complianceRoutes;
