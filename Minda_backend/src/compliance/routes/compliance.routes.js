import { Router } from "express";

import {
    createCompliance,
    listCompliance,
    updateCompliance,
    deleteCompliance,
    complianceStats,
    getComplianceFormConfig,
    getPlantAssigned,
    getPlantsSummary,
    getPlantNearExpiry,
    getMyPlantCompliance,
    runExpiryScan,
} from "../controllers/compliance.controller.js";
import {
    listComplianceCategories,
    createComplianceCategory,
    updateComplianceCategory,
    deleteComplianceCategory,
    getComplianceCategoryImpact,
} from "../controllers/complianceCategory.controller.js";
import {
    getCategoriesWithCounts,
    getTemplates,
    createComplianceTemplate,
    updateComplianceTemplate,
    deleteComplianceTemplate,
} from "../controllers/complianceCatalog.controller.js";
import {
    listComplianceFields,
    createComplianceField,
    updateComplianceField,
    deleteComplianceField,
    bulkDeleteComplianceFields,
    bulkUpsertComplianceFields,
} from "../controllers/complianceField.controller.js";
import {
    getPlantRequirements,
    setPlantRequirements,
    addPlantRequirement,
    deletePlantRequirement,
} from "../controllers/compliancePlantRequirement.controller.js";

import { Validater } from "../../middleware/validator.js";
import {
    complianceValidationSchema,
    complianceCategoryValidationSchema,
} from "../validation/compliance.validation.js";
import { upload } from "../../config/multer.config.js";

// Mounted by the host at `/api/v1/compliance` (see src/routes.js). Everything the
// module needs is aggregated here — one import in the host is all that's required.
const router = Router();

// ---- Category master -------------------------------------------------------
router.get("/categories", listComplianceCategories);
router.get("/categories/with-counts", getCategoriesWithCounts);
router.post("/category/create", Validater(complianceCategoryValidationSchema), createComplianceCategory);
router.put("/category/update/:id", updateComplianceCategory);
router.get("/category/:id/impact", getComplianceCategoryImpact);
router.delete("/category/delete/:id", deleteComplianceCategory);

// ---- Catalog: sub-category compliance definitions (per category) -----------
router.get("/category/:categoryId/templates", getTemplates);
router.get("/templates", getTemplates); // ?all=true for every definition
router.post("/template/create", createComplianceTemplate);
router.put("/template/update/:id", updateComplianceTemplate);
router.delete("/template/delete/:id", deleteComplianceTemplate);

// ---- Form-builder fields (CMS) ---------------------------------------------
router.get("/fields", listComplianceFields);
router.post("/field/create", createComplianceField);
router.post("/fields/bulk-upsert", bulkUpsertComplianceFields);
router.post("/fields/bulk-delete", bulkDeleteComplianceFields);
router.put("/field/update/:id", updateComplianceField);
router.delete("/field/delete/:id", deleteComplianceField);

// ---- Per-plant required categories -----------------------------------------
router.get("/plant/:plantId/requirements", getPlantRequirements);
router.put("/plant/:plantId/requirements", setPlantRequirements);
router.post("/plant-requirement/create", addPlantRequirement);
router.delete("/plant-requirement/delete/:id", deletePlantRequirement);

// ---- Per-plant assigned compliances (catalog × requirements × records) -----
router.get("/plants/summary", getPlantsSummary);
router.post("/alerts/scan", runExpiryScan); // on-demand expiry sweep -> notifies plant heads
router.get("/my/plant-compliance", getMyPlantCompliance);
router.get("/plant/:plantId/assigned", getPlantAssigned);
router.get("/plant/:plantId/near-expiry", getPlantNearExpiry);

// ---- Dynamic form config + dashboard stats ---------------------------------
router.get("/form-config", getComplianceFormConfig);
router.get("/stats", complianceStats);

// ---- Compliance register ---------------------------------------------------
router.get("/list", listCompliance);
router.post("/create", upload.array("certificate_doc", 10), Validater(complianceValidationSchema), createCompliance);
router.put("/update/:id", upload.array("certificate_doc", 10), updateCompliance);
router.delete("/delete/:id", deleteCompliance);

export default router;
