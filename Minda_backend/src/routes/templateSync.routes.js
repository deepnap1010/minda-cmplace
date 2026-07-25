import { Router } from "express";
import {
  pullTemplateSync,
  templateSyncPendingCount,
  pullOutboundWindow,
} from "../controller/templateSync.controller.js";

const routes = Router();

// Both routes are protected by the sapSyncApiKey middleware (mounted in routes.js).
routes.get("/templates/pending-count", templateSyncPendingCount);
// Last-12h (default) windowed feed — non-consuming, for the 12h scheduled pull.
routes.get("/templates/outbound", pullOutboundWindow);
routes.get("/templates", pullTemplateSync);

export default routes;