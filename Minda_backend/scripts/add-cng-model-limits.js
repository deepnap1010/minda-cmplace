// Minda_backend/scripts/add-cng-model-limits.js
/**
 * Adds cng_serial_config.limits — per-model accept/reject ranges for the Pipe
 * Cutting measurements (length, thickness, taper, diameter).
 *
 *   { length: {min,max}, thickness: {min,max}, taper: {min,max}, diameter: {min,max} }
 *
 * Per MODEL because the limits are physical: a 77 L cylinder is not the size of a
 * 55 L one. A single global range would have to span every model to avoid false
 * rejects, and would then catch nothing.
 *
 * Every model starts UNCHECKED (limits NULL) and passes everything, so this can
 * be deployed without blocking production — nothing is rejected until an admin
 * says what "good" means for a model.
 *
 * Why a raw ALTER and not sequelize.sync(): sync only ever creates missing
 * TABLES, never columns on an existing one. The table is already there, so sync
 * would report success and add nothing.
 *
 * Non-destructive + idempotent — safe to re-run.
 * Run:  node scripts/add-cng-model-limits.js
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { CngSerialConfigModel } from "../src/cng/models/cngSerialConfig.model.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();

  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('cng_serial_config') AS id`);
  if (t.id == null) {
    console.error("  ✗ cng_serial_config does not exist — nothing to alter.");
    process.exit(1);
  }

  const [[c]] = await sequelize.query(
    `SELECT COL_LENGTH('cng_serial_config', 'limits') AS len`,
  );
  if (c.len == null) {
    // NVARCHAR(MAX) is what Sequelize's mssql dialect emits for DataTypes.TEXT.
    await sequelize.query(`ALTER TABLE [cng_serial_config] ADD [limits] NVARCHAR(MAX) NULL`);
    console.log("  ✓ cng_serial_config.limits added");
  } else {
    console.log("  = cng_serial_config.limits already present");
  }

  const rows = await CngSerialConfigModel.findAll({ order: [["model", "ASC"]] });
  console.log("\n  Models:");
  for (const r of rows) {
    const l = r.limits && Object.keys(r.limits).length ? JSON.stringify(r.limits) : "— unchecked";
    console.log(`   ${String(r.model).padEnd(6)} prefix ${String(r.prefix || "—").padEnd(4)}  ${l}`);
  }

  console.log("\nDone. Every model is unchecked until an admin sets its ranges,");
  console.log('so nothing is rejected until you say what "good" means.');
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-cng-model-limits failed:", e?.message || e);
    process.exit(1);
  });