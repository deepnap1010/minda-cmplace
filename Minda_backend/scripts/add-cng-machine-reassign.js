/**
 * Machine conversion / reassignment support. Idempotent. Adds:
 *   • cng_machine.stage_locked (BIT)      — server owns stage after a conversion
 *   • cng_machine.home_stage_no (INT)     — native stage (revert target)
 *   • cng_stage_record.machine_id (NVARCHAR) — which machine ran the pipe here
 *   • cng_machine_assignment table        — conversion audit trail
 * Run:  npm run cng:reassign-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { CngMachineAssignmentModel } from "../src/cng/models/cngMachineAssignment.model.js";

void config;

async function main() {
  await sequelize.authenticate();

  await sequelize.query(
    `IF COL_LENGTH('cng_machine','stage_locked') IS NULL ALTER TABLE cng_machine ADD stage_locked BIT NOT NULL CONSTRAINT DF_cng_machine_stage_locked DEFAULT 0;`
  );
  await sequelize.query(
    `IF COL_LENGTH('cng_machine','home_stage_no') IS NULL ALTER TABLE cng_machine ADD home_stage_no INT NULL;`
  );
  await sequelize.query(
    `IF COL_LENGTH('cng_stage_record','machine_id') IS NULL ALTER TABLE cng_stage_record ADD machine_id NVARCHAR(100) NULL;`
  );

  await CngMachineAssignmentModel.sync(); // CREATE TABLE IF NOT EXISTS cng_machine_assignment

  const checks = [
    ["cng_machine.stage_locked", `SELECT COL_LENGTH('cng_machine','stage_locked') AS v`],
    ["cng_machine.home_stage_no", `SELECT COL_LENGTH('cng_machine','home_stage_no') AS v`],
    ["cng_stage_record.machine_id", `SELECT COL_LENGTH('cng_stage_record','machine_id') AS v`],
    ["cng_machine_assignment table", `SELECT OBJECT_ID('cng_machine_assignment') AS v`],
  ];
  for (const [label, q] of checks) {
    const [[row]] = await sequelize.query(q);
    console.log(row.v != null ? `  ✓ ${label} present` : `  ✗ ${label} FAILED`);
  }
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:reassign-setup failed:", e?.message || e);
    process.exit(1);
  });
