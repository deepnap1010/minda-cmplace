import { Op } from "sequelize";
import { ComplianceModel, ComplianceCategoryModel, ComplianceFieldModel, CompliancePlantRequirementModel } from "../models/index.js";
import { materializeTemplateFields } from "./complianceField.service.js";

// The catalog = the reusable sub-category compliance DEFINITIONS (is_template=true).
// This service manages those; per-plant filled records live in compliance.service.js.

const resolveCategory = async (data) => {
    if (data.category_id) {
        const cat = await ComplianceCategoryModel.findByPk(data.category_id);
        data.category_code = cat?.code || null;
    }
    return data;
};

// 8 categories, each with how many sub-category definitions it holds.
export const listCategoriesWithCounts = async () => {
    const categories = await ComplianceCategoryModel.findAll({
        order: [["sort_order", "ASC"], ["name", "ASC"]],
    });
    const counts = await ComplianceModel.findAll({
        where: { is_template: true },
        attributes: ["category_id", [ComplianceModel.sequelize.fn("COUNT", ComplianceModel.sequelize.col("_id")), "cnt"]],
        group: ["category_id"],
        raw: true,
    });
    const byId = {};
    for (const c of counts) byId[c.category_id] = Number(c.cnt);
    return categories.map((c) => {
        const obj = c.toJSON();
        return { ...obj, subCategoryCount: byId[obj._id] || 0 };
    });
};

// Sub-category compliance definitions inside one category.
export const listTemplatesByCategory = async (categoryId) => {
    return ComplianceModel.findAll({
        where: { is_template: true, category_id: categoryId },
        order: [["createdAt", "ASC"]],
    });
};

export const listAllTemplates = async () => {
    return ComplianceModel.findAll({
        where: { is_template: true },
        include: [{ model: ComplianceCategoryModel, as: "category", attributes: ["_id", "name", "code"], required: false }],
        order: [["category_code", "ASC"], ["createdAt", "ASC"]],
    });
};

export const findTemplateById = async (id) => ComplianceModel.findByPk(id);

// Next free form id inside a category: A1, A2, A3… (skips codes already taken).
export const nextFormCodeForCategory = async (categoryId) => {
    const cat = await ComplianceCategoryModel.findByPk(categoryId);
    const prefix = cat?.code || "";
    const rows = await ComplianceModel.findAll({
        where: { is_template: true, category_id: categoryId },
        attributes: ["form_code"],
    });
    const taken = new Set(rows.map((r) => r.form_code).filter(Boolean));
    let n = 1;
    while (taken.has(`${prefix}${n}`)) n += 1;
    return `${prefix}${n}`;
};

export const createTemplate = async (data) => {
    const payload = await resolveCategory({ ...data, is_template: true, plant_id: null, template_id: null });
    payload.form_code = await nextFormCodeForCategory(payload.category_id);
    const row = await ComplianceModel.create(payload);
    // Give the new sub-category its own independent field set.
    await materializeTemplateFields(row._id);
    return row;
};

export const updateTemplate = async (id, data) => {
    const row = await ComplianceModel.findByPk(id);
    if (!row || !row.is_template) return null;
    const payload = await resolveCategory({ ...data });
    // never let a definition turn into a record through this path
    delete payload.is_template;
    delete payload.plant_id;
    delete payload.template_id;
    return row.update(payload);
};

// Block deletion when plants have already filled records against this definition.
export const deleteTemplate = async (id) => {
    const row = await ComplianceModel.findByPk(id);
    if (!row || !row.is_template) return null;
    const usedBy = await ComplianceModel.count({ where: { template_id: id, is_template: false } });
    if (usedBy > 0) return { blocked: true, usedBy, template: row };
    // Clean up this sub-category's own field set + plant requirements so no
    // orphan rows are left behind.
    await ComplianceFieldModel.destroy({ where: { template_id: id } });
    await CompliancePlantRequirementModel.destroy({ where: { template_id: id } });
    await row.destroy();
    return { blocked: false, template: row };
};
