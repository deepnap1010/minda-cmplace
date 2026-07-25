/**
 * Creates every table this module needs and adds newer columns to existing
 * tables. Non-destructive & idempotent (safe to re-run).
 *
 * Run:  npm run compliance:setup
 */
import path from "path";
import { fileURLToPath } from "url";
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import {
    ComplianceCategoryModel,
    ComplianceFieldModel,
    CompliancePlantRequirementModel,
    ComplianceModel,
} from "./models/index.js";

void config;

export async function setupComplianceTables() {
    // 1) Categories first (no evolving columns).
    await ComplianceCategoryModel.sync();

    // 2) Add missing columns to ALREADY-EXISTING tables BEFORE syncing the models.
    //    model.sync() also (re)creates the model's indexes — including new indexes
    //    on is_template / template_id — which fails if the column isn't there yet.
    //    Guard on OBJECT_ID so these are skipped on a fresh DB (sync will create
    //    the whole table with these columns instead).
    const addCol = (table, col, ddl) =>
        sequelize.query(
            `IF OBJECT_ID('${table}') IS NOT NULL AND COL_LENGTH('${table}', '${col}') IS NULL
               ALTER TABLE ${table} ADD ${ddl};`
        );
    await addCol("compliances", "custom_data", "custom_data NVARCHAR(MAX) NULL");
    await addCol("compliances", "is_template", "is_template BIT NOT NULL CONSTRAINT DF_compliances_is_template DEFAULT 0");
    await addCol("compliances", "template_id", "template_id UNIQUEIDENTIFIER NULL");
    await addCol("compliance_fields", "template_id", "template_id UNIQUEIDENTIFIER NULL");
    await addCol("compliance_fields", "config", "config NVARCHAR(MAX) NULL");
    await addCol("compliance_plant_requirements", "template_id", "template_id UNIQUEIDENTIFIER NULL");
    await addCol("compliances", "form_code", "form_code NVARCHAR(20) NULL");
    await addCol("compliances", "alert_sent_for", "alert_sent_for DATE NULL");

    // certificate_doc now holds a JSON array of file URLs (multiple documents).
    // Widen the legacy NVARCHAR(1000) column to MAX so many URLs fit. Idempotent.
    await sequelize.query(`
        IF COL_LENGTH('compliances', 'certificate_doc') IS NOT NULL
            ALTER TABLE compliances ALTER COLUMN certificate_doc NVARCHAR(MAX) NULL;
    `).catch(() => { /* already widened / type differs — safe to ignore */ });

    // Drop the legacy unique(plant_id, category_id) index — a plant may now hold
    // many sub-category rows under one category. Finds the non-PK unique index
    // dynamically so we don't depend on Sequelize's generated name.
    await sequelize.query(`
        IF OBJECT_ID('compliance_plant_requirements') IS NOT NULL
        BEGIN
            DECLARE @ix sysname;
            SELECT @ix = i.name FROM sys.indexes i
             WHERE i.object_id = OBJECT_ID('compliance_plant_requirements')
               AND i.is_unique = 1 AND i.is_primary_key = 0;
            IF @ix IS NOT NULL EXEC('DROP INDEX [' + @ix + '] ON [compliance_plant_requirements]');
        END
    `);

    // Drop the global uniqueness on compliance_fields.field_key — each sub-category
    // now owns an independent copy, so the same key repeats per template. The
    // column-level `unique: true` created a UNIQUE KEY CONSTRAINT (not a plain
    // index), so drop constraints first, then any leftover unique indexes.
    await sequelize.query(`
        IF OBJECT_ID('compliance_fields') IS NOT NULL
        BEGIN
            DECLARE @c sysname;
            WHILE 1 = 1
            BEGIN
                SELECT TOP 1 @c = kc.name FROM sys.key_constraints kc
                 WHERE kc.parent_object_id = OBJECT_ID('compliance_fields') AND kc.type = 'UQ';
                IF @c IS NULL BREAK;
                EXEC('ALTER TABLE [compliance_fields] DROP CONSTRAINT [' + @c + ']');
                SET @c = NULL;
            END
            DECLARE @fx sysname;
            WHILE 1 = 1
            BEGIN
                SELECT TOP 1 @fx = i.name FROM sys.indexes i
                 WHERE i.object_id = OBJECT_ID('compliance_fields')
                   AND i.is_unique = 1 AND i.is_primary_key = 0;
                IF @fx IS NULL BREAK;
                EXEC('DROP INDEX [' + @fx + '] ON [compliance_fields]');
                SET @fx = NULL;
            END
        END
    `);

    // 3) Now sync the rest (creates tables on a fresh DB; adds missing indexes on
    //    existing ones now that the columns exist).
    await ComplianceModel.sync();
    await ComplianceFieldModel.sync();
    await CompliancePlantRequirementModel.sync();

    for (const [table, q] of [
        ["compliance_categories", `SELECT OBJECT_ID('compliance_categories') AS id`],
        ["compliances", `SELECT OBJECT_ID('compliances') AS id`],
        ["compliance_fields", `SELECT OBJECT_ID('compliance_fields') AS id`],
        ["compliance_plant_requirements", `SELECT OBJECT_ID('compliance_plant_requirements') AS id`],
    ]) {
        const [[row]] = await sequelize.query(q);
        console.log(row.id != null ? `  ✓ ${table} present` : `  ✗ ${table} missing`);
    }
    for (const [table, col] of [
        ["compliances", "custom_data"],
        ["compliances", "is_template"],
        ["compliances", "template_id"],
        ["compliance_fields", "template_id"],
        ["compliance_plant_requirements", "template_id"],
    ]) {
        const [[c]] = await sequelize.query(`SELECT COL_LENGTH('${table}', '${col}') AS present`);
        console.log(c.present != null ? `  ✓ ${table}.${col} present` : `  ✗ ${table}.${col} missing`);
    }
}

// Run when invoked directly (cross-platform; the old file:// compare failed on Windows).
const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (invokedDirectly) {
    setupComplianceTables()
        .then(() => sequelize.close())
        .then(() => process.exit(0))
        .catch((e) => {
            console.error("compliance:setup failed:", e?.message || e);
            process.exit(1);
        });
}
