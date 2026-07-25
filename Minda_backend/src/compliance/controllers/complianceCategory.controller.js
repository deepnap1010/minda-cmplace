import { StatusCodes } from "http-status-codes";

import {
    createCategoryService,
    deleteCategoryService,
    categoryDeletionImpact,
    listCategoriesService,
    updateCategoryService,
    findCategoryByName,
} from "../services/complianceCategory.service.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import { BadRequestError, NotFoundError } from "../../utils/errorHandler.js";

export const listComplianceCategories = AsyncHandler(async (_req, res) => {
    const result = await listCategoriesService();
    res.status(StatusCodes.OK).json({ message: "Compliance categories fetched", data: result });
});

export const createComplianceCategory = AsyncHandler(async (req, res) => {
    const exist = await findCategoryByName(req.body?.name);
    if (exist) throw new BadRequestError("Category name already exists", "createComplianceCategory()");
    const result = await createCategoryService(req.body);
    res.status(StatusCodes.CREATED).json({ message: "Compliance category created", data: result });
});

export const updateComplianceCategory = AsyncHandler(async (req, res) => {
    const result = await updateCategoryService(req.params.id, req.body);
    if (!result) throw new NotFoundError("Compliance category not found", "updateComplianceCategory()");
    res.status(StatusCodes.OK).json({ message: "Compliance category updated", data: result });
});

// GET /category/:id/impact → { subCategories, records } for the delete dialog
export const getComplianceCategoryImpact = AsyncHandler(async (req, res) => {
    const data = await categoryDeletionImpact(req.params.id);
    res.status(StatusCodes.OK).json({ message: "Category impact fetched", data });
});

// DELETE /category/delete/:id[?force=true]
// Cascades sub-categories, fields and requirements. Blocks on filled records
// unless force=true (the UI asks for an explicit acknowledgement first).
export const deleteComplianceCategory = AsyncHandler(async (req, res) => {
    const force = req.query.force === "true";
    const result = await deleteCategoryService(req.params.id, { force });
    if (result?.notFound) throw new NotFoundError("Compliance category not found", "deleteComplianceCategory()");
    if (result?.blocked) {
        throw new BadRequestError(
            `This category has ${result.records} filled plant record(s). Confirm force-delete to remove them too.`,
            "deleteComplianceCategory()"
        );
    }
    const parts = [`${result.subCategories} sub-categor${result.subCategories === 1 ? "y" : "ies"} removed`];
    if (result.records) parts.push(`${result.records} record(s) removed`);
    res.status(StatusCodes.OK).json({ message: `Category deleted — ${parts.join(", ")}`, data: result });
});
