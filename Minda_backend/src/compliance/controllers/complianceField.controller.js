import { StatusCodes } from "http-status-codes";

import {
    listFieldsService,
    createFieldService,
    updateFieldService,
    deleteFieldService,
    bulkDeleteFieldsService,
    bulkUpsertFieldsService,
    findFieldByKey,
} from "../services/complianceField.service.js";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import { BadRequestError, NotFoundError } from "../../utils/errorHandler.js";
import { FIELD_TYPES } from "../compliance.constants.js";

export const listComplianceFields = AsyncHandler(async (req, res) => {
    // ?active=true|false to filter; omitted = all
    let active;
    if (req.query.active === "true") active = true;
    else if (req.query.active === "false") active = false;
    const result = await listFieldsService({ active });
    res.status(StatusCodes.OK).json({ message: "Compliance fields fetched", data: result });
});

export const createComplianceField = AsyncHandler(async (req, res) => {
    const { field_key, label, field_type } = req.body;
    if (!field_key || !label) throw new BadRequestError("field_key and label are required", "createComplianceField()");
    if (field_type && !FIELD_TYPES.includes(field_type)) {
        throw new BadRequestError(`Invalid field_type. Allowed: ${FIELD_TYPES.join(", ")}`, "createComplianceField()");
    }
    const exist = await findFieldByKey(field_key, req.body.template_id || null);
    if (exist) throw new BadRequestError("A field with this key already exists on this form", "createComplianceField()");

    const result = await createFieldService(req.body);
    res.status(StatusCodes.CREATED).json({ message: "Compliance field created", data: result });
});

export const updateComplianceField = AsyncHandler(async (req, res) => {
    if (req.body.field_type && !FIELD_TYPES.includes(req.body.field_type)) {
        throw new BadRequestError(`Invalid field_type. Allowed: ${FIELD_TYPES.join(", ")}`, "updateComplianceField()");
    }
    const result = await updateFieldService(req.params.id, req.body);
    if (!result) throw new NotFoundError("Compliance field not found", "updateComplianceField()");
    res.status(StatusCodes.OK).json({ message: "Compliance field updated", data: result });
});

export const deleteComplianceField = AsyncHandler(async (req, res) => {
    const result = await deleteFieldService(req.params.id);
    if (!result) throw new NotFoundError("Compliance field not found", "deleteComplianceField()");
    if (result.blocked) {
        throw new BadRequestError("System fields cannot be deleted (you can deactivate them instead)", "deleteComplianceField()");
    }
    res.status(StatusCodes.OK).json({ message: "Compliance field deleted", data: result.field });
});

// Add or update a field across many sub-categories at once — all, by category,
// or a hand-picked set. See bulkUpsertFieldsService for scope rules.
export const bulkUpsertComplianceFields = AsyncHandler(async (req, res) => {
    const { field_key, definition, template_ids, category_ids } = req.body;
    if (!field_key) throw new BadRequestError("field_key is required", "bulkUpsertComplianceFields()");
    if (definition?.field_type && !FIELD_TYPES.includes(definition.field_type)) {
        throw new BadRequestError(`Invalid field_type. Allowed: ${FIELD_TYPES.join(", ")}`, "bulkUpsertComplianceFields()");
    }
    const result = await bulkUpsertFieldsService({ field_key, definition, template_ids, category_ids });
    const total = result.created + result.updated;
    res.status(StatusCodes.OK).json({
        message: `“${definition?.label || field_key}” applied to ${total} sub-categor${total === 1 ? "y" : "ies"} (${result.created} added · ${result.updated} updated)`,
        data: result,
    });
});

// Delete a field (by key) from many sub-categories at once — all, by category,
// or a hand-picked set. See bulkDeleteFieldsService for scope rules.
export const bulkDeleteComplianceFields = AsyncHandler(async (req, res) => {
    const { field_key, template_ids, category_ids } = req.body;
    if (!field_key) throw new BadRequestError("field_key is required", "bulkDeleteComplianceFields()");

    const result = await bulkDeleteFieldsService({ field_key, template_ids, category_ids });
    const parts = [`Removed “${field_key}” from ${result.deleted} sub-categor${result.deleted === 1 ? "y" : "ies"}`];
    if (result.blocked) parts.push(`${result.blocked} system field${result.blocked === 1 ? "" : "s"} skipped`);
    res.status(StatusCodes.OK).json({ message: parts.join(" · "), data: result });
});
