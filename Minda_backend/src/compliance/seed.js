/**
 * Seeds the compliance module:
 *   • 8 category groups (A–H)
 *   • ~85 register line items from the JPM Excel structure
 *   • the default form-builder fields (compliance manual layout)
 * Idempotent & non-destructive — existing rows are skipped, so safe to re-run.
 *
 * Run:  npm run compliance:seed
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import {
    ComplianceCategoryModel,
    ComplianceFieldModel,
    ComplianceModel,
} from "./models/index.js";
import { setupComplianceTables } from "./setup.js";
import { DEFAULT_FIELDS, HAS_EXPIRY_FIELD_KEY, FILE_FIELD_KEY, EXPIRY_FIELD_KEY } from "./compliance.constants.js";
import { complianceCategories, complianceItems } from "./seed/compliance-seed-data.js";

void config;

async function main() {
    await sequelize.authenticate();
    await setupComplianceTables();

    // 1) Categories
    const existingCats = await ComplianceCategoryModel.findAll();
    const byName = new Map(existingCats.map((c) => [c.name, c]));
    const codeToId = {};
    let catCreated = 0;
    for (const cat of complianceCategories) {
        let record = byName.get(cat.name);
        if (!record) { record = await ComplianceCategoryModel.create(cat); catCreated += 1; }
        codeToId[cat.code] = record._id;
    }
    console.log(`  ✓ categories: ${catCreated} created, ${complianceCategories.length - catCreated} present`);

    // 2) Sub-category compliance definitions (catalog templates, is_template=true).
    // Flag legacy plant-less rows as templates FIRST so the dedup below recognises
    // them (otherwise the seed would create a second copy of every definition).
    await ComplianceModel.update(
        { is_template: true },
        { where: { is_template: false, plant_id: null, template_id: null } }
    );
    const existingItems = await ComplianceModel.findAll({
        where: { is_template: true },
        attributes: ["compliance_name", "category_code"],
    });
    const seen = new Set(existingItems.map((i) => `${i.category_code}::${i.compliance_name}`));
    let itemCreated = 0;
    for (const item of complianceItems) {
        const key = `${item.category_code}::${item.compliance_name}`;
        if (seen.has(key)) continue;
        await ComplianceModel.create({
            serial_no: item.serial_no || null,
            compliance_name: item.compliance_name,
            category_id: codeToId[item.category_code] || null,
            category_code: item.category_code || null,
            sub_category: item.sub_category || null,
            frequency: item.frequency || null,
            checklist: item.checklist || null,
            is_template: true,
        });
        seen.add(key);
        itemCreated += 1;
    }
    console.log(`  ✓ definitions: ${itemCreated} created, ${complianceItems.length - itemCreated} skipped`);

    // 2b) Stable form ids — number each category's sub-categories A1, A2, B1 …
    const catsForCodes = await ComplianceCategoryModel.findAll({ order: [["sort_order", "ASC"], ["name", "ASC"]] });
    let coded = 0;
    for (const cat of catsForCodes) {
        const tpls = await ComplianceModel.findAll({
            where: { is_template: true, category_id: cat._id },
            order: [["createdAt", "ASC"]],
        });
        let n = 1;
        for (const t of tpls) {
            const code = `${cat.code || ""}${n}`;
            if (t.form_code !== code) {
                await t.update({ form_code: code });
                coded += 1;
            }
            n += 1;
        }
    }
    console.log(`  ✓ form ids: ${coded} sub-categories numbered (A1, A2, B1 …)`);

    // 3) Per-sub-category field sets — each template owns an INDEPENDENT copy of
    //    the default fields (no shared/global fields). Then remove any leftover
    //    global fields (template_id null AND category_id null).
    const allTemplates = await ComplianceModel.findAll({ where: { is_template: true }, attributes: ["_id"] });
    let materialized = 0;
    for (const t of allTemplates) {
        const has = await ComplianceFieldModel.count({ where: { template_id: t._id } });
        if (has > 0) continue;
        for (const f of DEFAULT_FIELDS) {
            await ComplianceFieldModel.create({
                field_key: f.field_key,
                label: f.label,
                field_type: f.field_type,
                options: f.options ? JSON.stringify(f.options) : null,
                is_required: !!f.is_required,
                is_important: !!f.is_important,
                is_system: false,
                active: true,
                placeholder: f.placeholder || null,
                help_text: f.help_text || null,
                sort_order: f.sort_order || 0,
                category_id: null,
                template_id: t._id,
            });
        }
        materialized += 1;
    }
    const removedGlobal = await ComplianceFieldModel.destroy({ where: { template_id: null, category_id: null } });
    console.log(`  ✓ fields: materialized ${materialized} sub-category field sets; removed ${removedGlobal} shared/global fields`);

    // 3b) Backfill newer defaults onto sub-categories materialized before they
    //     existed: the has-expiry toggle + file rules on the certificate field.
    const hasExpiryDef = DEFAULT_FIELDS.find((f) => f.field_key === HAS_EXPIRY_FIELD_KEY);
    const certDef = DEFAULT_FIELDS.find((f) => f.field_key === FILE_FIELD_KEY);
    const expiryDef = DEFAULT_FIELDS.find((f) => f.field_key === EXPIRY_FIELD_KEY);
    let addedToggle = 0;
    let rulesSet = 0;
    let alertSet = 0;
    for (const t of allTemplates) {
        if (hasExpiryDef) {
            const present = await ComplianceFieldModel.count({
                where: { template_id: t._id, field_key: HAS_EXPIRY_FIELD_KEY },
            });
            if (present === 0) {
                await ComplianceFieldModel.create({
                    field_key: hasExpiryDef.field_key,
                    label: hasExpiryDef.label,
                    field_type: hasExpiryDef.field_type,
                    is_required: false,
                    is_important: false,
                    is_system: false,
                    active: true,
                    help_text: hasExpiryDef.help_text || null,
                    default_value: hasExpiryDef.default_value || null,
                    sort_order: hasExpiryDef.sort_order || 6,
                    category_id: null,
                    template_id: t._id,
                });
                addedToggle += 1;
            }
        }
        if (certDef?.config) {
            const cert = await ComplianceFieldModel.findOne({ where: { template_id: t._id, field_type: "file" } });
            if (cert && !cert.config) {
                await cert.update({ config: JSON.stringify(certDef.config) });
                rulesSet += 1;
            }
        }
        // expiry field gets the alert lead-time config (default 30 days)
        if (expiryDef?.config) {
            const exp = await ComplianceFieldModel.findOne({ where: { template_id: t._id, field_key: EXPIRY_FIELD_KEY } });
            if (exp && !exp.config) {
                await exp.update({ config: JSON.stringify(expiryDef.config) });
                alertSet += 1;
            }
        }
    }
    console.log(`  ✓ backfill: +${addedToggle} has-expiry toggles, ${rulesSet} file-rules, ${alertSet} expiry alert windows (30d default)`);

    // 3c) Certificate / document copy is mandatory on every compliance form.
    const [certRequired] = await ComplianceFieldModel.update(
        { is_required: true },
        { where: { field_key: FILE_FIELD_KEY, is_required: false } }
    );
    console.log(`  ✓ certificate: set required on ${certRequired} sub-category form(s)`);

    // 3d) Admin-controlled defaults (hidden from plant heads at fill time):
    //     "Does this compliance have an expiry date?" defaults to YES, and
    //     "Renewal Before" defaults to 30 days, on EVERY sub-category form.
    const [hasExpiryDefaulted] = await ComplianceFieldModel.update(
        { default_value: "true" },
        { where: { field_key: HAS_EXPIRY_FIELD_KEY } }
    );
    const renewalDef = DEFAULT_FIELDS.find((f) => f.field_key === "reprocess_timeline");
    const [renewalDefaulted] = await ComplianceFieldModel.update(
        { default_value: renewalDef?.default_value || "30 days" },
        { where: { field_key: "reprocess_timeline" } }
    );
    console.log(`  ✓ admin defaults: has-expiry=YES on ${hasExpiryDefaulted}, renewal-before=30 days on ${renewalDefaulted} sub-category form(s)`);

    const total = await ComplianceModel.count();
    console.log(`  ✓ compliances table now has ${total} rows`);
}

main()
    .then(() => sequelize.close())
    .then(() => process.exit(0))
    .catch((e) => {
        console.error("compliance:seed failed:", e?.message || e);
        process.exit(1);
    });
