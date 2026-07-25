import {
    CompliancePlantRequirementModel,
    ComplianceCategoryModel,
    ComplianceModel,
} from "../models/index.js";

// A plant's requirement rows, with the category joined in.
export const listPlantRequirementsService = async (plantId) => {
    return CompliancePlantRequirementModel.findAll({
        where: { plant_id: plantId },
        include: [
            { model: ComplianceCategoryModel, as: "category", attributes: ["_id", "name", "code"], required: false },
        ],
        order: [["createdAt", "ASC"]],
    });
};

// Replace a plant's requirements with the given SUB-CATEGORY (template) ids in one
// call. Each row records the template + its category. Empty list clears the plant.
export const setPlantRequirementsService = async (plantId, templateIds = []) => {
    const wanted = [...new Set(templateIds.filter(Boolean))];

    // Look up each template's category so we can store it for grouping/scoping.
    const templates = wanted.length
        ? await ComplianceModel.findAll({
              where: { _id: wanted, is_template: true },
              attributes: ["_id", "category_id"],
          })
        : [];
    const catByTemplate = {};
    for (const t of templates) catByTemplate[t._id] = t.category_id;

    // Replace-all: clear existing rows, insert the new selection.
    await CompliancePlantRequirementModel.destroy({ where: { plant_id: plantId } });
    for (const template_id of wanted) {
        const category_id = catByTemplate[template_id];
        if (!category_id) continue; // skip ids that aren't valid templates
        await CompliancePlantRequirementModel.create({ plant_id: plantId, category_id, template_id });
    }

    return listPlantRequirementsService(plantId);
};

// The specific template ids + legacy (whole-category) ids a plant requires.
export const plantRequirementRefsService = async (plantId) => {
    if (!plantId) return { templateIds: [], categoryIds: [] };
    const rows = await CompliancePlantRequirementModel.findAll({
        where: { plant_id: plantId, is_required: true },
        attributes: ["category_id", "template_id"],
    });
    return {
        templateIds: rows.map((r) => r.template_id).filter(Boolean),
        // categories that were required as a WHOLE (no specific template on the row)
        categoryIds: [...new Set(rows.filter((r) => !r.template_id).map((r) => r.category_id))],
    };
};

export const addPlantRequirementService = async (plantId, categoryId, note) => {
    const [row] = await CompliancePlantRequirementModel.findOrCreate({
        where: { plant_id: plantId, category_id: categoryId },
        defaults: { plant_id: plantId, category_id: categoryId, note },
    });
    return row;
};

export const deletePlantRequirementService = async (id) => {
    const row = await CompliancePlantRequirementModel.findByPk(id);
    if (!row) return null;
    await row.destroy();
    return row;
};

// The category ids a plant requires — used to scope the create form.
export const requiredCategoryIdsForPlant = async (plantId) => {
    if (!plantId) return [];
    const rows = await CompliancePlantRequirementModel.findAll({
        where: { plant_id: plantId, is_required: true },
        attributes: ["category_id"],
    });
    return rows.map((r) => r.category_id);
};
