/**
 * Clears CNG OPERATIONAL data only: pipes, readings, stage records, defects,
 * machines. Does NOT touch schema, users, roles, checklists, templates, or the
 * ingest key. Use to wipe leftover/test pipes before a clean production start.
 * Run:  npm run cng:clean
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config;

// child tables first, then the parent cylinder, then machines
const TABLES = [
  "cng_machine_reading",
  "cng_stage_record",
  "cng_defect",
  "cng_cylinder",
  "cng_machine",
];

async function main() {
  await sequelize.authenticate();
  for (const t of TABLES) {
    try {
      await sequelize.query(`DELETE FROM ${t}`);
      console.log(`  ✓ cleared ${t}`);
    } catch (e) {
      // A table that doesn't exist yet is fine — just note it.
      console.log(`  • skipped ${t} (${e.message.split("\n")[0]})`);
    }
  }
  console.log("Done. CNG operational data cleared.");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:clean failed:", e?.message || e);
    process.exit(1);
  });
