import { StatusCodes } from "http-status-codes";

import {
    listCategoriesWithCounts,
    listTemplatesByCategory,
    listAllTemplates,
    createTemplate,
    updateTemplate,
    deleteTemplate,
} from "../services/complianceCatalog.service.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import { BadRequestError, NotFoundError } from "../../utils/errorHandler.js";

// 8 categories, each with its sub-category (definition) count.
export const getCategoriesWithCounts = AsyncHandler(async (_req, res) => {
    const data = await listCategoriesWithCounts();
    res.status(StatusCodes.OK).json({ message: "Categories with counts fetched", data });
});

// Sub-category compliance definitions. /category/:categoryId/templates → one
// category; /templates (no param, or ?all=true) → every definition.
export const getTemplates = AsyncHandler(async (req, res) => {
    const { categoryId } = req.params;
    const data = !categoryId || req.query.all === "true"
        ? await listAllTemplates()
        : await listTemplatesByCategory(categoryId);
    res.status(StatusCodes.OK).json({ message: "Sub-category compliances fetched", data });
});

export const createComplianceTemplate = AsyncHandler(async (req, res) => {
    if (!req.body?.compliance_name) throw new BadRequestError("compliance_name is required", "createComplianceTemplate()");
    if (!req.body?.category_id) throw new BadRequestError("category_id is required", "createComplianceTemplate()");
    const data = await createTemplate(req.body);
    res.status(StatusCodes.CREATED).json({ message: "Sub-category compliance created", data });
});

export const updateComplianceTemplate = AsyncHandler(async (req, res) => {
    const data = await updateTemplate(req.params.id, req.body);
    if (!data) throw new NotFoundError("Sub-category compliance not found", "updateComplianceTemplate()");
    res.status(StatusCodes.OK).json({ message: "Sub-category compliance updated", data });
});

export const deleteComplianceTemplate = AsyncHandler(async (req, res) => {
    const result = await deleteTemplate(req.params.id);
    if (!result) throw new NotFoundError("Sub-category compliance not found", "deleteComplianceTemplate()");
    if (result.blocked) {
        throw new BadRequestError(
            `Cannot delete: ${result.usedBy} plant record(s) already use this compliance`,
            "deleteComplianceTemplate()"
        );
    }
    res.status(StatusCodes.OK).json({ message: "Sub-category compliance deleted", data: result.template });
});
