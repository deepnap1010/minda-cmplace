import { Op } from "sequelize";
import {
    ComplianceModel,
    ComplianceCategoryModel,
} from "../models/index.js";
import { CompanyModel } from "../../models/company.modal.js";
import { PlantModel } from "../../models/plant.modal.js";
import {
    SYSTEM_FIELD_COLUMNS,
    DEFAULT_LEAD_DAYS,
    COMPLIANCE_STATUS,
} from "../compliance.constants.js";
import { listFieldsService, materializeTemplateFields } from "./complianceField.service.js";
import { listCategoriesService } from "./complianceCategory.service.js";
import { requiredCategoryIdsForPlant, plantRequirementRefsService } from "./compliancePlantRequirement.service.js";

// ---- status ----------------------------------------------------------------
export const deriveComplianceStatus = (expiryDate, leadDays = DEFAULT_LEAD_DAYS) => {
    if (!expiryDate) return { status: COMPLIANCE_STATUS.COMPLIANT, days_to_expiry: null };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exp = new Date(expiryDate);
    exp.setHours(0, 0, 0, 0);
    const diffDays = Math.round((exp - today) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { status: COMPLIANCE_STATUS.OVERDUE, days_to_expiry: diffDays };
    if (diffDays <= leadDays) return { status: COMPLIANCE_STATUS.DUE_SOON, days_to_expiry: diffDays };
    return { status: COMPLIANCE_STATUS.COMPLIANT, days_to_expiry: diffDays };
};

// ---- (de)serialisation -----------------------------------------------------
const parseCustom = (val) => {
    if (!val) return {};
    try {
        const parsed = typeof val === "string" ? JSON.parse(val) : val;
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
};

// certificate_doc holds a JSON array of URLs now; legacy rows hold one plain URL.
// Normalise to an array for the UI.
const parseDocUrls = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.startsWith("[")) {
            try {
                const arr = JSON.parse(trimmed);
                return Array.isArray(arr) ? arr.filter(Boolean) : [];
            } catch { /* fall through */ }
        }
        return [value];
    }
    return [];
};

// Flat shape for the UI: real columns + custom values spread to top level (so the
// dynamic form reads row[field_key] uniformly), plus derived status & join names.
export const serializeCompliance = (row) => {
    const obj = typeof row.toJSON === "function" ? row.toJSON() : row;
    const custom = parseCustom(obj.custom_data);
    const { status, days_to_expiry } = deriveComplianceStatus(obj.expiry_date);
    const docs = parseDocUrls(obj.certificate_doc);
    return {
        ...obj,
        ...custom,
        custom_data: custom,
        // certificate_docs: full array; certificate_doc: first URL (back-compat
        // for single-file displays that read a plain string).
        certificate_docs: docs,
        certificate_doc: docs[0] || null,
        status,
        days_to_expiry,
        category_name: obj.category?.name || null,
        company_name: obj.company?.company_name || null,
        plant_name: obj.plant?.plant_name || null,
    };
};

// Split a flat submitted payload into real columns + a custom_data JSON blob.
// Unknown keys (admin's custom fields) fall into custom_data. Empty strings on
// nullable UUID/date columns become null (MSSQL rejects "").
const NULLABLE_COLS = ["category_id", "company_id", "plant_id", "template_id", "issue_date", "expiry_date"];
const buildRecord = (data = {}, existingCustom = {}) => {
    const record = {};
    const custom = { ...existingCustom };
    for (const [key, value] of Object.entries(data)) {
        if (key === "custom_data" || key === "category_code") continue;
        if (SYSTEM_FIELD_COLUMNS.includes(key)) {
            record[key] = value === "" || value === "null" || value === undefined ? null : value;
        } else {
            custom[key] = value;
        }
    }
    for (const col of NULLABLE_COLS) {
        if (record[col] === "" || record[col] === "null") record[col] = null;
    }
    record.custom_data = JSON.stringify(custom);
    return record;
};

const resolveCategoryCode = async (record) => {
    if (record.category_id) {
        const cat = await ComplianceCategoryModel.findByPk(record.category_id);
        record.category_code = cat?.code || null;
    } else {
        record.category_code = null;
    }
};

// ---- CRUD (per-plant records; is_template = false) -------------------------
export const createComplianceService = async (flatPayload) => {
    const record = buildRecord(flatPayload);
    record.is_template = false; // records only — the catalog uses the catalog service
    // Inherit name/category from the definition if the form no longer collects them
    // (fields are per-sub-category now, so those inputs can be removed by an admin).
    if ((!record.category_id || !record.compliance_name || !record.frequency) && record.template_id) {
        const tpl = await ComplianceModel.findByPk(record.template_id);
        if (tpl) {
            if (!record.category_id) record.category_id = tpl.category_id;
            if (!record.compliance_name) record.compliance_name = tpl.compliance_name;
            // Renewal frequency is admin-only — plant heads don't submit it, so
            // inherit the sub-category's frequency the super admin configured.
            if (!record.frequency) record.frequency = tpl.frequency;
        }
    }
    await resolveCategoryCode(record);
    return ComplianceModel.create(record);
};

export const updateComplianceService = async (id, flatPayload) => {
    const row = await ComplianceModel.findByPk(id);
    if (!row) return null;
    const record = buildRecord(flatPayload, parseCustom(row.custom_data));
    // certificate_doc is only overwritten when a new file was uploaded (the
    // controller deletes it from the payload otherwise).
    if (!("certificate_doc" in flatPayload)) delete record.certificate_doc;
    await resolveCategoryCode(record);
    return row.update(record);
};

export const deleteComplianceService = async (id) => {
    const row = await ComplianceModel.findByPk(id);
    if (!row) return null;
    await row.destroy();
    return row;
};

export const findComplianceById = async (id) => ComplianceModel.findByPk(id);

// ---- list + stats ----------------------------------------------------------
const includeRelations = [
    { model: ComplianceCategoryModel, as: "category", attributes: ["_id", "name", "code"], required: false },
    { model: CompanyModel, as: "company", attributes: ["_id", "company_name"], required: false },
    { model: PlantModel, as: "plant", attributes: ["_id", "plant_name"], required: false },
];

const buildWhere = ({ category_id, category_code, company_id, plant_id, search, is_template }) => {
    const where = {};
    if (is_template !== undefined) where.is_template = is_template;
    if (category_id) where.category_id = category_id;
    if (category_code) where.category_code = category_code;
    if (company_id) where.company_id = company_id;
    if (plant_id) where.plant_id = plant_id;
    if (search) {
        where[Op.or] = [
            { compliance_name: { [Op.like]: `%${search}%` } },
            { sub_category: { [Op.like]: `%${search}%` } },
            { authority: { [Op.like]: `%${search}%` } },
            { responsible_person: { [Op.like]: `%${search}%` } },
            { department: { [Op.like]: `%${search}%` } },
        ];
    }
    return where;
};

export const listComplianceService = async (filters) => {
    const { status, page = 1, limit = 10 } = filters;
    // The register shows filled records, never catalog definitions.
    const rows = await ComplianceModel.findAll({
        where: buildWhere({ ...filters, is_template: false }),
        include: includeRelations,
        order: [["category_code", "ASC"], ["createdAt", "ASC"]],
    });

    let serialized = rows.map(serializeCompliance);
    if (status) serialized = serialized.filter((r) => r.status === status);

    const total = serialized.length;
    const skip = (page - 1) * limit;
    return {
        items: serialized.slice(skip, skip + limit),
        pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
};

export const complianceStatsService = async (filters = {}) => {
    // Stats reflect filled records (things that can expire), never the catalog.
    const rows = await ComplianceModel.findAll({
        where: buildWhere({ ...filters, is_template: false }),
        include: [{ model: ComplianceCategoryModel, as: "category", attributes: ["name", "code"], required: false }],
    });
    const serialized = rows.map(serializeCompliance);
    const total = serialized.length;
    const overdue = serialized.filter((r) => r.status === COMPLIANCE_STATUS.OVERDUE).length;
    const dueSoon = serialized.filter((r) => r.status === COMPLIANCE_STATUS.DUE_SOON).length;
    const compliant = serialized.filter((r) => r.status === COMPLIANCE_STATUS.COMPLIANT).length;
    const healthPercent = total === 0 ? 100 : Math.round((compliant / total) * 100);

    const byCategoryMap = {};
    for (const r of serialized) {
        const key = r.category_code || r.category_name || "Uncategorized";
        if (!byCategoryMap[key]) {
            byCategoryMap[key] = { code: r.category_code || null, name: r.category_name || "Uncategorized", total: 0, overdue: 0, dueSoon: 0, compliant: 0 };
        }
        byCategoryMap[key].total += 1;
        if (r.status === COMPLIANCE_STATUS.OVERDUE) byCategoryMap[key].overdue += 1;
        else if (r.status === COMPLIANCE_STATUS.DUE_SOON) byCategoryMap[key].dueSoon += 1;
        else byCategoryMap[key].compliant += 1;
    }

    return {
        total, compliant, dueSoon, overdue, healthPercent,
        byCategory: Object.values(byCategoryMap).sort((a, b) => (a.code || "").localeCompare(b.code || "")),
    };
};

// ---- dynamic form config ---------------------------------------------------
// Returns the fields to render (global + category-scoped + template-scoped),
// the categories the form may pick from (scoped to a plant's requirements), and
// — when filling a specific sub-category definition — the template + prefill.
export const getFormConfigService = async ({ plant_id, category_id, template_id } = {}) => {
    let template = null;
    let effectiveCategoryId = category_id || null;
    if (template_id) {
        template = await ComplianceModel.findByPk(template_id);
        if (template) {
            effectiveCategoryId = template.category_id;
            // Ensure this sub-category owns its independent field set.
            await materializeTemplateFields(template_id);
        }
    }

    const activeFields = await listFieldsService({ active: true });

    // Each sub-category form is now defined entirely by ITS OWN fields — no shared
    // global/category fields leak in. (Legacy category/global scopes are only used
    // when no template is given, e.g. an older generic add form.)
    const fields = activeFields.filter((f) => {
        if (template_id) return f.template_id === template_id;
        if (f.template_id) return false;
        if (f.category_id) return effectiveCategoryId && f.category_id === effectiveCategoryId;
        return true;
    });

    const allCategories = await listCategoriesService();
    let categories = allCategories.map((c) => (typeof c.toJSON === "function" ? c.toJSON() : c));
    let scopedToPlant = false;
    if (plant_id) {
        const requiredIds = await requiredCategoryIdsForPlant(plant_id);
        if (requiredIds.length > 0) {
            const set = new Set(requiredIds);
            categories = categories.filter((c) => set.has(c._id));
            scopedToPlant = true;
        }
    }

    const prefill = template
        ? {
              compliance_name: template.compliance_name,
              category_id: template.category_id,
              sub_category: template.sub_category,
              frequency: template.frequency,
              checklist: template.checklist,
              authority: template.authority,
          }
        : null;

    return { fields, categories, scopedToPlant, template: template ? template.toJSON() : null, prefill };
};

// ---- per-plant assignment (catalog × plant requirements × records) ----------
// Every sub-category definition the plant is required to maintain, each joined to
// the plant's filled record (if any) and its derived status.
export const getPlantAssignedCompliancesService = async (plantId, leadDays = DEFAULT_LEAD_DAYS) => {
    const { templateIds, categoryIds } = await plantRequirementRefsService(plantId);

    // Nothing required for this plant → nothing assigned.
    if (templateIds.length === 0 && categoryIds.length === 0) return [];

    // Assigned = the specific sub-categories chosen OR all sub-categories in any
    // whole-category (legacy) requirement.
    const or = [];
    if (templateIds.length) or.push({ _id: { [Op.in]: templateIds } });
    if (categoryIds.length) or.push({ category_id: { [Op.in]: categoryIds } });
    const where = { is_template: true, [Op.or]: or };

    const templates = await ComplianceModel.findAll({
        where,
        include: [{ model: ComplianceCategoryModel, as: "category", attributes: ["_id", "name", "code"], required: false }],
        order: [["category_code", "ASC"], ["createdAt", "ASC"]],
    });

    const records = await ComplianceModel.findAll({ where: { is_template: false, plant_id: plantId } });
    const byTemplate = {};
    for (const r of records) if (r.template_id) byTemplate[r.template_id] = r;

    return templates.map((t) => {
        const rec = byTemplate[t._id];
        const st = rec ? deriveComplianceStatus(rec.expiry_date, leadDays) : { status: "Pending", days_to_expiry: null };
        return {
            template_id: t._id,
            compliance_name: t.compliance_name,
            form_code: t.form_code || null, // stable A1 / A2 form id
            category_id: t.category_id,
            category_code: t.category_code,
            category_name: t.category?.name || null,
            frequency: t.frequency,
            checklist: t.checklist,
            filled: !!rec,
            record: rec ? serializeCompliance(rec) : null,
            status: rec ? st.status : "Pending",
            days_to_expiry: rec ? st.days_to_expiry : null,
            expiry_date: rec ? rec.expiry_date : null,
        };
    });
};

// One summary row per plant for the admin dashboard's "plants & assigned compliance".
export const plantsComplianceSummaryService = async (leadDays = DEFAULT_LEAD_DAYS) => {
    const plants = await PlantModel.findAll({ attributes: ["_id", "plant_name"], order: [["plant_name", "ASC"]] });
    const out = [];
    for (const p of plants) {
        const assigned = await getPlantAssignedCompliancesService(p._id, leadDays);
        const categoryCodes = [...new Set(assigned.map((a) => a.category_code).filter(Boolean))];

        // Group assigned sub-categories by category, labelled A1, A2, B1… (same
        // numbering the fill wizard uses) so the card can list every assigned form.
        const groupsMap = {};
        for (const a of assigned) {
            const code = a.category_code || "—";
            const g = (groupsMap[code] ||= { code, name: a.category_name, items: [] });
            g.items.push({
                // stable form id from the DB; fall back to positional numbering
                label: a.form_code || `${code}${g.items.length + 1}`,
                name: a.compliance_name,
                filled: a.filled,
                status: a.status,
                template_id: a.template_id,
            });
        }
        const assignedGroups = Object.values(groupsMap).sort((x, y) => (x.code || "").localeCompare(y.code || ""));

        out.push({
            plant_id: p._id,
            plant_name: p.plant_name,
            assigned: assigned.length,               // # sub-categories assigned
            subCategoryCount: assigned.length,
            categoryCount: categoryCodes.length,      // # distinct categories touched
            categoryCodes,
            assignedGroups,
            filled: assigned.filter((a) => a.filled).length,
            pending: assigned.filter((a) => a.status === "Pending").length,
            dueSoon: assigned.filter((a) => a.status === COMPLIANCE_STATUS.DUE_SOON).length,
            overdue: assigned.filter((a) => a.status === COMPLIANCE_STATUS.OVERDUE).length,
        });
    }
    return out;
};

// Due-soon + overdue records for a plant, soonest first — powers the dashboard alert panel.
export const nearExpiryForPlantService = async (plantId, leadDays = DEFAULT_LEAD_DAYS) => {
    const assigned = await getPlantAssignedCompliancesService(plantId, leadDays);
    return assigned
        .filter((a) => a.filled && (a.status === COMPLIANCE_STATUS.DUE_SOON || a.status === COMPLIANCE_STATUS.OVERDUE))
        .sort((a, b) => (a.days_to_expiry ?? 0) - (b.days_to_expiry ?? 0));
};
