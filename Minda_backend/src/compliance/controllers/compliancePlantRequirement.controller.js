import { StatusCodes } from "http-status-codes";

import {
    listPlantRequirementsService,
    setPlantRequirementsService,
    addPlantRequirementService,
    deletePlantRequirementService,
} from "../services/compliancePlantRequirement.service.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import { BadRequestError, NotFoundError } from "../../utils/errorHandler.js";

export const getPlantRequirements = AsyncHandler(async (req, res) => {
    const result = await listPlantRequirementsService(req.params.plantId);
    res.status(StatusCodes.OK).json({ message: "Plant requirements fetched", data: result });
});

// Body: { template_ids: [uuid, ...] } — replaces the plant's required
// sub-category compliances. Empty array clears the plant.
export const setPlantRequirements = AsyncHandler(async (req, res) => {
    const { template_ids } = req.body;
    if (!Array.isArray(template_ids)) throw new BadRequestError("template_ids must be an array", "setPlantRequirements()");
    const result = await setPlantRequirementsService(req.params.plantId, template_ids);
    res.status(StatusCodes.OK).json({ message: "Plant requirements updated", data: result });
});

export const addPlantRequirement = AsyncHandler(async (req, res) => {
    const { plant_id, category_id, note } = req.body;
    if (!plant_id || !category_id) throw new BadRequestError("plant_id and category_id are required", "addPlantRequirement()");
    const result = await addPlantRequirementService(plant_id, category_id, note);
    res.status(StatusCodes.CREATED).json({ message: "Plant requirement added", data: result });
});

export const deletePlantRequirement = AsyncHandler(async (req, res) => {
    const result = await deletePlantRequirementService(req.params.id);
    if (!result) throw new NotFoundError("Plant requirement not found", "deletePlantRequirement()");
    res.status(StatusCodes.OK).json({ message: "Plant requirement removed", data: result });
});
