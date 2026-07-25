import { StatusCodes } from "http-status-codes";

import {
    createCategoryService,
    deleteCategoryService,
    listCategoriesService,
    updateCategoryService,
    findCategoryByName,
    countComplianceInCategory,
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

export const deleteComplianceCategory = AsyncHandler(async (req, res) => {
    const linked = await countComplianceInCategory(req.params.id);
    if (linked > 0) {
        throw new BadRequestError(`Cannot delete: ${linked} compliance item(s) still use this category`, "deleteComplianceCategory()");
    }
    const result = await deleteCategoryService(req.params.id);
    if (!result) throw new NotFoundError("Compliance category not found", "deleteComplianceCategory()");
    res.status(StatusCodes.OK).json({ message: "Compliance category deleted", data: result });
});
