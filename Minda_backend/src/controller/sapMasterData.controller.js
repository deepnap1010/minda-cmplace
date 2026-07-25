// ============================================================================
// FILE: Minda_backend/src/controller/sapMasterData.controller.js   (NEW FILE)
// ============================================================================
import { StatusCodes } from "http-status-codes";
import { AsyncHandler } from "../utils/asyncHandler.js";
import {
  searchEmployeesService,
  searchMaterialsService,
  searchPlantsService,
  pullAllFromSap,
  pullEntityFromSap,
  ingestPushedSapData,
  sapMasterStatusService,
  resolveUserPlantCodes,
} from "../services/sapMasterData.service.js";

/**
 * SAP plant codes the caller may see. Admins get null (= no restriction);
 * everyone else is confined to their own plants, server-side, so editing the
 * query string can never widen access.
 */
const plantScopeFor = async (req) =>
  req.currentUser?.is_admin ? null : await resolveUserPlantCodes(req.currentUser);

/** GET /sap-master/employees?search=raj&limit=20  (user session auth) */
export const searchSapEmployees = AsyncHandler(async (req, res) => {
  const { data, notice } = await searchEmployeesService({
    q: (req.query.search || "").trim(),
    limit: req.query.limit,
  });
  res.status(StatusCodes.OK).json({ success: true, count: data.length, notice, data });
});

/** GET /sap-master/materials?search=SCREW&plant=2001&limit=20 */
export const searchSapMaterials = AsyncHandler(async (req, res) => {
  const { data, notice } = await searchMaterialsService({
    q: (req.query.search || "").trim(),
    plant: (req.query.plant || "").trim() || undefined,
    limit: req.query.limit,
    allowedPlants: await plantScopeFor(req),
  });
  res.status(StatusCodes.OK).json({ success: true, count: data.length, notice, data });
});

/** GET /sap-master/plants?search=manesar&limit=20 */
export const searchSapPlants = AsyncHandler(async (req, res) => {
  const { data, notice } = await searchPlantsService({
    q: (req.query.search || "").trim(),
    limit: req.query.limit,
    allowedPlants: await plantScopeFor(req),
  });
  res.status(StatusCodes.OK).json({ success: true, count: data.length, notice, data });
});

/**
 * POST /sap-master/sync            -> pull all 3 entities from SAP OData now
 * POST /sap-master/sync?entity=MATERIAL -> pull just one
 * Needs VPN/route to SAP from THIS server. Manual trigger for testing.
 */
export const triggerSapPull = AsyncHandler(async (req, res) => {
  const entity = (req.query.entity || "").toUpperCase();
  const data = entity
    ? await pullEntityFromSap(entity)
    : await pullAllFromSap();
  res.status(StatusCodes.OK).json({ success: true, data });
});

/**
 * POST /sap-master/ingest   (x-api-key auth — SAP side pushes over public net,
 * VPN NOT required to reach us). Accepts:
 *   { "entity": "EMPLOYEE", "data": [ { "EMP_CODE": "...", ... } ] }
 *   raw OData body: { "d": { "results": [ ... ] } }  (+ ?entity=MATERIAL)
 *   bare array of rows (entity auto-detected from keys)
 */
export const ingestSapPush = AsyncHandler(async (req, res) => {
  const data = await ingestPushedSapData(req.body, req.query.entity);
  res.status(StatusCodes.OK).json({ success: true, ...data });
});

/** GET /sap-master/status -> cache counts + last sync runs */
export const sapMasterStatus = AsyncHandler(async (_req, res) => {
  const data = await sapMasterStatusService();
  res.status(StatusCodes.OK).json({ success: true, ...data });
});