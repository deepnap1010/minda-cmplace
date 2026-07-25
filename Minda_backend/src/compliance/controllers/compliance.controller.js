import { StatusCodes } from "http-status-codes";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

import {
    createComplianceService,
    updateComplianceService,
    deleteComplianceService,
    findComplianceById,
    listComplianceService,
    complianceStatsService,
    getFormConfigService,
    getPlantAssignedCompliancesService,
    plantsComplianceSummaryService,
    nearExpiryForPlantService,
} from "../services/compliance.service.js";
import { fileRulesForTemplate } from "../services/complianceField.service.js";
import { scanAndNotifyExpiring, notifyIfExpiringSoon } from "../services/complianceAlerts.service.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import { BadRequestError, NotFoundError } from "../../utils/errorHandler.js";
import { config } from "../../config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const fileUrl = (file) =>
    file
        ? `${config.NODE_ENV !== "development" ? config.SERVER_URL : config.LOCAL_SERVER_URL}/files/${file.filename}`
        : null;

// Enforce the sub-category's own file rules (size). The UI warns first; this is
// the server-side safety net. Deletes the just-uploaded temp file on reject.
const assertFileAllowed = async (file, templateId) => {
    const rules = await fileRulesForTemplate(templateId);
    if (file.size > rules.maxSizeMb * 1024 * 1024) {
        try { fs.unlinkSync(path.join(__dirname, `../../../public/temp/${file.filename}`)); } catch { /* ignore */ }
        throw new BadRequestError(
            `File is too large. Maximum allowed is ${rules.maxSizeMb}MB.`,
            "assertFileAllowed()"
        );
    }
};

const removeStoredFile = (docUrl) => {
    try {
        if (!docUrl || !docUrl.includes("/files/")) return;
        const filename = docUrl.split("/files/")[1];
        // controllers live two levels deeper than before (src/compliance/controllers)
        fs.unlinkSync(path.join(__dirname, `../../../public/temp/${filename}`));
    } catch {
        /* already gone — ignore */
    }
};

// GET /compliance/form-config?plant_id=&category_id=&template_id= → fields + categories (+ prefill)
export const getComplianceFormConfig = AsyncHandler(async (req, res) => {
    const { plant_id, category_id, template_id } = req.query;
    const result = await getFormConfigService({ plant_id, category_id, template_id });
    res.status(StatusCodes.OK).json({ message: "Form config fetched", data: result });
});

// GET /compliance/plant/:plantId/assigned → every required compliance + its record/status
export const getPlantAssigned = AsyncHandler(async (req, res) => {
    const data = await getPlantAssignedCompliancesService(req.params.plantId);
    res.status(StatusCodes.OK).json({ message: "Plant assigned compliances fetched", data });
});

// GET /compliance/plants/summary → one summary row per plant
export const getPlantsSummary = AsyncHandler(async (_req, res) => {
    const data = await plantsComplianceSummaryService();
    res.status(StatusCodes.OK).json({ message: "Plants summary fetched", data });
});

// GET /compliance/plant/:plantId/near-expiry → due-soon + overdue records
export const getPlantNearExpiry = AsyncHandler(async (req, res) => {
    const data = await nearExpiryForPlantService(req.params.plantId);
    res.status(StatusCodes.OK).json({ message: "Near-expiry compliances fetched", data });
});

// GET /compliance/my/plant-compliance → the logged-in user's own plant view
// (fill list + near-expiry panel). Used by compliance-role users.
export const getMyPlantCompliance = AsyncHandler(async (req, res) => {
    const plantId = req.currentUser?.employee_plant || null;
    const plantName = req.currentUser?.plant?.plant_name || null;
    if (!plantId) {
        return res.status(StatusCodes.OK).json({
            message: "No plant assigned to this user",
            data: { plant_id: null, plant_name: null, assigned: [], nearExpiry: [] },
        });
    }
    const [assigned, nearExpiry] = await Promise.all([
        getPlantAssignedCompliancesService(plantId),
        nearExpiryForPlantService(plantId),
    ]);
    res.status(StatusCodes.OK).json({
        message: "My plant compliance fetched",
        data: { plant_id: plantId, plant_name: plantName, assigned, nearExpiry },
    });
});

export const createCompliance = AsyncHandler(async (req, res) => {
    const data = { ...req.body };
    if (req.file) {
        await assertFileAllowed(req.file, data.template_id);
        data.certificate_doc = fileUrl(req.file);
    }
    const result = await createComplianceService(data);
    // Real-time: if this certificate is already inside its alert window, tell the
    // plant head now instead of waiting for the hourly sweep. Never fail the save.
    try { await notifyIfExpiringSoon(result._id); } catch { /* alerting is best-effort */ }
    res.status(StatusCodes.CREATED).json({ message: "Compliance created successfully", data: result });
});

// POST /compliance/alerts/scan — run the expiry sweep on demand (?force=true to
// re-notify even if an alert already went out for this expiry cycle).
export const runExpiryScan = AsyncHandler(async (req, res) => {
    const data = await scanAndNotifyExpiring({ force: req.query.force === "true" });
    res.status(StatusCodes.OK).json({ message: "Expiry scan complete", data });
});

export const listCompliance = AsyncHandler(async (req, res) => {
    let { page, limit, search, category_id, category_code, status, company_id, plant_id } = req.query;
    page = parseInt(page) || 1;
    limit = parseInt(limit) || 10;
    const result = await listComplianceService({
        page, limit, search: search?.trim(), category_id, category_code, status, company_id, plant_id,
    });
    res.status(StatusCodes.OK).json({ message: "Compliance list fetched", data: result.items, pagination: result.pagination });
});

export const updateCompliance = AsyncHandler(async (req, res) => {
    const exist = await findComplianceById(req.params.id);
    if (!exist) throw new NotFoundError("Compliance not found", "updateCompliance()");

    const data = { ...req.body };
    if (req.file) {
        await assertFileAllowed(req.file, data.template_id || exist.template_id);
        removeStoredFile(exist.certificate_doc);
        data.certificate_doc = fileUrl(req.file);
    } else {
        // no new file: don't touch the stored certificate
        delete data.certificate_doc;
    }

    const result = await updateComplianceService(req.params.id, data);
    // A renewal sets a new expiry, which re-arms the alert for the next cycle.
    try { await notifyIfExpiringSoon(req.params.id); } catch { /* alerting is best-effort */ }
    res.status(StatusCodes.OK).json({ message: "Compliance updated successfully", data: result });
});

export const deleteCompliance = AsyncHandler(async (req, res) => {
    const result = await deleteComplianceService(req.params.id);
    if (!result) throw new NotFoundError("Compliance not found", "deleteCompliance()");
    removeStoredFile(result.certificate_doc);
    res.status(StatusCodes.OK).json({ message: "Compliance deleted successfully", data: result });
});

export const complianceStats = AsyncHandler(async (req, res) => {
    const { company_id, plant_id, category_id } = req.query;
    const result = await complianceStatsService({ company_id, plant_id, category_id });
    res.status(StatusCodes.OK).json({ message: "Compliance stats fetched", data: result });
});
