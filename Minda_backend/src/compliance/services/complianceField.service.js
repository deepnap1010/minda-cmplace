import { Op } from "sequelize";
import { ComplianceFieldModel, ComplianceModel } from "../models/index.js";
import {
    DEFAULT_FIELDS,
    DEFAULT_FILE_ACCEPT,
    DEFAULT_MAX_FILE_MB,
    DEFAULT_LEAD_DAYS,
    ALERT_DAYS_CONFIG_KEY,
    EXPIRY_FIELD_KEY,
} from "../compliance.constants.js";

// `options` is stored as a JSON string; parse on the way out, stringify on the
// way in, so callers always deal with a plain array.
const parseOptions = (val) => {
    if (!val) return [];
    try {
        const parsed = typeof val === "string" ? JSON.parse(val) : val;
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

// `config` holds type-specific settings (file accept list / max size) as JSON.
const parseConfig = (val) => {
    if (!val) return null;
    try {
        const parsed = typeof val === "string" ? JSON.parse(val) : val;
        return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
        return null;
    }
};

export const serializeField = (row) => {
    const obj = typeof row.toJSON === "function" ? row.toJSON() : row;
    return { ...obj, options: parseOptions(obj.options), config: parseConfig(obj.config) };
};

const normalizeForWrite = (data = {}) => {
    const out = { ...data };
    if (out.options !== undefined) {
        out.options = out.options ? JSON.stringify(out.options) : null;
    }
    if (out.config !== undefined) {
        out.config = out.config ? JSON.stringify(out.config) : null;
    }
    // scope ids: "" -> null
    if (out.category_id === "" || out.category_id === "null") out.category_id = null;
    if (out.template_id === "" || out.template_id === "null") out.template_id = null;
    return out;
};

export const listFieldsService = async ({ active } = {}) => {
    const where = {};
    if (active !== undefined) where.active = active;
    const rows = await ComplianceFieldModel.findAll({
        where,
        order: [["sort_order", "ASC"], ["createdAt", "ASC"]],
    });
    return rows.map(serializeField);
};

// field_key is unique PER template now, so the lookup is scoped.
export const findFieldByKey = async (field_key, template_id = null) => {
    if (!field_key) return null;
    const where = { field_key };
    where.template_id = template_id || null;
    return ComplianceFieldModel.findOne({ where });
};

// Give a sub-category (template) its OWN independent copy of the default fields
// if it has none yet. Every field is template-scoped and fully editable/deletable
// (is_system=false), so changes never touch another sub-category's form.
export const materializeTemplateFields = async (templateId) => {
    if (!templateId) return;
    const existing = await ComplianceFieldModel.count({ where: { template_id: templateId } });
    if (existing > 0) return;
    for (const f of DEFAULT_FIELDS) {
        await ComplianceFieldModel.create({
            field_key: f.field_key,
            label: f.label,
            field_type: f.field_type,
            options: f.options ? JSON.stringify(f.options) : null,
            config: f.config ? JSON.stringify(f.config) : null,
            is_required: !!f.is_required,
            is_important: !!f.is_important,
            is_system: false, // independent copy — admin may edit or delete it
            active: true,
            placeholder: f.placeholder || null,
            help_text: f.help_text || null,
            default_value: f.default_value || null,
            sort_order: f.sort_order || 0,
            category_id: null,
            template_id: templateId,
        });
    }
};

// template_id -> alert lead days, read from each sub-category's expiry field
// (config.alert_days_before). Falls back to the 30-day default.
export const alertDaysMapForTemplates = async () => {
    const rows = await ComplianceFieldModel.findAll({
        where: { field_key: EXPIRY_FIELD_KEY },
        attributes: ["template_id", "config"],
    });
    const map = new Map();
    for (const r of rows) {
        if (!r.template_id) continue;
        const days = Number(parseConfig(r.config)?.[ALERT_DAYS_CONFIG_KEY]);
        map.set(r.template_id, days > 0 ? days : DEFAULT_LEAD_DAYS);
    }
    return map;
};

// The file field's rules for a sub-category (used to enforce size server-side).
export const fileRulesForTemplate = async (templateId) => {
    const row = templateId
        ? await ComplianceFieldModel.findOne({ where: { template_id: templateId, field_type: "file" } })
        : null;
    const cfg = parseConfig(row?.config) || {};
    return {
        accept: Array.isArray(cfg.accept) && cfg.accept.length ? cfg.accept : DEFAULT_FILE_ACCEPT,
        maxSizeMb: Number(cfg.max_size_mb) > 0 ? Number(cfg.max_size_mb) : DEFAULT_MAX_FILE_MB,
    };
};

export const createFieldService = async (data) => {
    const row = await ComplianceFieldModel.create(normalizeForWrite(data));
    return serializeField(row);
};

export const updateFieldService = async (id, data) => {
    const row = await ComplianceFieldModel.findByPk(id);
    if (!row) return null;
    // Guard: never allow a system field's key/type identity to be repurposed in a
    // way that breaks storage — key stays fixed for system fields.
    const payload = normalizeForWrite(data);
    if (row.is_system) delete payload.field_key;
    await row.update(payload);
    return serializeField(row);
};

export const deleteFieldService = async (id) => {
    const row = await ComplianceFieldModel.findByPk(id);
    if (!row) return null;
    if (row.is_system) return { blocked: true, field: serializeField(row) };
    await row.destroy();
    return { blocked: false, field: serializeField(row) };
};

/**
 * Delete a field (by field_key) from MANY sub-category forms at once.
 *
 * Scope, in order of precedence:
 *   • template_ids  → only these sub-categories
 *   • category_ids  → every sub-category inside these category forms
 *   • neither       → every sub-category that has this field (all categories)
 *
 * System fields are never destroyed (reported back as `blocked`).
 * Returns the list of affected template_ids so callers can report/refetch.
 */
export const bulkDeleteFieldsService = async ({ field_key, template_ids, category_ids } = {}) => {
    if (!field_key) return { deleted: 0, blocked: 0, templateIds: [] };

    let templateFilter = null; // null => every template
    if (Array.isArray(template_ids) && template_ids.length) {
        templateFilter = template_ids;
    } else if (Array.isArray(category_ids) && category_ids.length) {
        const tpls = await ComplianceModel.findAll({
            where: { is_template: true, category_id: { [Op.in]: category_ids } },
            attributes: ["_id"],
        });
        templateFilter = tpls.map((t) => t._id);
        if (!templateFilter.length) return { deleted: 0, blocked: 0, templateIds: [] };
    }

    const scopeWhere = { field_key };
    if (templateFilter) scopeWhere.template_id = { [Op.in]: templateFilter };

    // rows we're about to remove (for reporting which sub-categories changed)
    const targets = await ComplianceFieldModel.findAll({
        where: { ...scopeWhere, is_system: false },
        attributes: ["template_id"],
    });
    const templateIds = [...new Set(targets.map((r) => r.template_id).filter(Boolean))];

    const blocked = await ComplianceFieldModel.count({ where: { ...scopeWhere, is_system: true } });
    const deleted = await ComplianceFieldModel.destroy({ where: { ...scopeWhere, is_system: false } });

    return { deleted, blocked, templateIds };
};

/**
 * Add OR update a field across MANY sub-category forms at once.
 *
 * Matches existing copies by `field_key` (the CURRENT key — pass the original
 * key when renaming) and writes `definition` to each:
 *   • row exists  → updated in place (system keys are never renamed)
 *   • row missing → created on that sub-category
 *
 * Scope precedence: template_ids → category_ids → every sub-category.
 * Returns created/updated counts + the templates touched.
 */
export const bulkUpsertFieldsService = async ({ field_key, definition = {}, template_ids, category_ids } = {}) => {
    if (!field_key) return { created: 0, updated: 0, templateIds: [] };

    let targetIds;
    if (Array.isArray(template_ids) && template_ids.length) {
        targetIds = template_ids;
    } else if (Array.isArray(category_ids) && category_ids.length) {
        const tpls = await ComplianceModel.findAll({
            where: { is_template: true, category_id: { [Op.in]: category_ids } },
            attributes: ["_id"],
        });
        targetIds = tpls.map((t) => t._id);
    } else {
        const tpls = await ComplianceModel.findAll({ where: { is_template: true }, attributes: ["_id"] });
        targetIds = tpls.map((t) => t._id);
    }
    if (!targetIds.length) return { created: 0, updated: 0, templateIds: [] };

    // Values written to each target — scope ids are set per-template, not shared.
    const base = normalizeForWrite({ ...definition });
    delete base.template_id;
    delete base.category_id;
    base.field_key = base.field_key || field_key;

    let created = 0;
    let updated = 0;
    for (const tid of targetIds) {
        const existing = await ComplianceFieldModel.findOne({ where: { field_key, template_id: tid } });
        if (existing) {
            const payload = { ...base };
            if (existing.is_system) delete payload.field_key; // keep system keys stable
            await existing.update(payload);
            updated += 1;
        } else {
            await ComplianceFieldModel.create({ ...base, template_id: tid, category_id: null });
            created += 1;
        }
    }
    return { created, updated, templateIds: targetIds };
};
