import { Op } from "sequelize";
import {
    ComplianceCategoryModel,
    ComplianceModel,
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

export const deleteCategoryService = async (id) => {
    const category = await ComplianceCategoryModel.findByPk(id);
    if (!category) return null;
    await category.destroy();
    return category;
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
