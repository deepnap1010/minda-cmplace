import { Op } from "sequelize";
import {
    ComplianceCategoryModel,
    ComplianceModel,
    ComplianceFieldModel,
    CompliancePlantRequirementModel,
} from "../models/index.js";

export const listCategoriesService = async () => {
    return ComplianceCategoryModel.findAll({
        order: [["sort_order", "ASC"], ["name", "ASC"]],
    });
};

// Next free single-letter code for a new master category form: A, B … I, J …
export const nextCategoryCode = async () => {
    const rows = await ComplianceCategoryModel.findAll({ attributes: ["code"] });
    const taken = new Set(rows.map((r) => (r.code || "").toUpperCase()).filter(Boolean));
    for (let i = 0; i < 26; i += 1) {
        const c = String.fromCharCode(65 + i); // A..Z
        if (!taken.has(c)) return c;
    }
    return `C${taken.size + 1}`; // fallback once A–Z are exhausted
};

export const createCategoryService = async (data) => {
    const payload = { ...data };
    if (!payload.code) payload.code = await nextCategoryCode();
    if (payload.sort_order === undefined || payload.sort_order === null || payload.sort_order === "") {
        payload.sort_order = (await ComplianceCategoryModel.count()) + 1;
    }
    return ComplianceCategoryModel.create(payload);
};

export const updateCategoryService = async (id, data) => {
    const category = await ComplianceCategoryModel.findByPk(id);
    if (!category) return null;
    return category.update(data);
};

// What a category delete would remove — powers the confirmation dialog.
export const categoryDeletionImpact = async (id) => {
    const rows = await ComplianceModel.findAll({
        where: { category_id: id },
        attributes: ["_id", "is_template"],
    });
    return {
        subCategories: rows.filter((r) => r.is_template).length,
        records: rows.filter((r) => !r.is_template).length,
    };
};

// Cascade-delete a category together with its sub-category definitions, all of
// their fields, and any plant requirements. Filled plant RECORDS (real data)
// block the delete unless force=true, so a category is never wiped by accident.
export const deleteCategoryService = async (id, { force = false } = {}) => {
    const category = await ComplianceCategoryModel.findByPk(id);
    if (!category) return { notFound: true };

    const rows = await ComplianceModel.findAll({
        where: { category_id: id },
        attributes: ["_id", "is_template"],
    });
    const templateIds = rows.filter((r) => r.is_template).map((r) => r._id);
    const records = rows.filter((r) => !r.is_template).length;

    if (records > 0 && !force) {
        return { blocked: true, records, subCategories: templateIds.length, category };
    }

    // fields owned by this category's sub-categories (+ any category-scoped ones)
    if (templateIds.length) {
        await ComplianceFieldModel.destroy({ where: { template_id: { [Op.in]: templateIds } } });
    }
    await ComplianceFieldModel.destroy({ where: { category_id: id } });
    // plant requirements referencing the category or its sub-categories
    await CompliancePlantRequirementModel.destroy({ where: { category_id: id } });
    if (templateIds.length) {
        await CompliancePlantRequirementModel.destroy({ where: { template_id: { [Op.in]: templateIds } } });
    }
    // all compliance rows under the category (sub-category templates + records)
    const removedCompliances = await ComplianceModel.destroy({ where: { category_id: id } });
    await category.destroy();

    return { blocked: false, category, subCategories: templateIds.length, records, removedCompliances };
};

export const findCategoryByName = async (name) => {
    return ComplianceCategoryModel.findOne({ where: { name } });
};

export const findCategoryByCode = async (code) => {
    if (!code) return null;
    return ComplianceCategoryModel.findOne({ where: { code } });
};

export const countComplianceInCategory = async (categoryId) => {
    return ComplianceModel.count({ where: { category_id: categoryId } });
};

export const searchCategoryService = async (search) => {
    const q = search || "";
    return ComplianceCategoryModel.findAll({
        where: { name: { [Op.like]: `%${q}%` } },
        order: [["sort_order", "ASC"]],
    });
};
