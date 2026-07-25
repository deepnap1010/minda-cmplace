// ============================================================================
// FILE: Minda_backend/src/routes/sapMasterData.routes.js   (NEW FILE)
// ============================================================================
// Mounted in src/routes.js as:
//   routes.post('/sap-master/ingest', sapSyncApiKey, ingestSapPush)   // machine push, NO login
//   routes.use('/sap-master', Authorization, SapMasterRoutes)         // UI autosuggest, login
// ============================================================================
import { Router } from "express";
import {
  searchSapEmployees,
  searchSapMaterials,
  searchSapPlants,
  triggerSapPull,
  sapMasterStatus,
} from "../controller/sapMasterData.controller.js";

const routes = Router();

routes.get("/employees", searchSapEmployees); // ?search=&limit=
routes.get("/materials", searchSapMaterials); // ?search=&plant=&limit=
routes.get("/plants", searchSapPlants); // ?search=&limit=
routes.post("/sync", triggerSapPull); // manual pull (needs VPN from server)
routes.get("/status", sapMasterStatus); // counts + last runs

export default routes;