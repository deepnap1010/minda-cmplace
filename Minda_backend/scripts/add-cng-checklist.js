/**
 * Sets up the CNG shift-start checklist storage:
 *   • adds users.cng_last_check_at (nullable)
 *   • creates the cng_checklist table if missing
 * Non-destructive. Run:  npm run cng:checklist-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { CngChecklistModel } from "../src/cng/models/cngChecklist.model.js";

void config;

async function main() {
  await sequelize.authenticate();

  await sequelize.query(
    `IF COL_LENGTH('users', 'cng_last_check_at') IS NULL
       ALTER TABLE users ADD cng_last_check_at DATETIME2 NULL;`
  );
  const [[u]] = await sequelize.query(`SELECT COL_LENGTH('users', 'cng_last_check_at') AS present`);
  console.log(u.present != null ? "  ✓ users.cng_last_check_at present" : "  ✗ users.cng_last_check_at failed");

  await CngChecklistModel.sync(); // CREATE TABLE IF NOT EXISTS
  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('cng_checklist') AS id`);
  console.log(t.id != null ? "  ✓ cng_checklist table present" : "  ✗ cng_checklist table failed");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:checklist-setup failed:", e?.message || e);
    process.exit(1);
  });
