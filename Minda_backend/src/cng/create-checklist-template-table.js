// Minda_backend/src/cng/create-checklist-template-table.js
/**
 * Creates `cng_checklist_template` — the admin-editable DEFINITION of each
 * stage's shift-start validation form (previously hard-coded in the frontend).
 *
 * sync({alter:false}) only creates MISSING tables, and only runs at boot when
 * DB_SYNC=true or NODE_ENV=development, so a production deploy needs this.
 * Using the model's own sync() keeps the schema identical to the model.
 * Create-if-not-exists — safe to run repeatedly.
 *
 * Nothing changes until an admin edits a form: a stage with no row falls back to
 * the built-in checkpoints the app already shipped.
 *
 * Run:  npm run cng:checklist-template-setup
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import { CngChecklistTemplateModel } from "./models/index.js";

void config;

async function main() {
  await sequelize.authenticate();
  await CngChecklistTemplateModel.sync();
  const [[chk]] = await sequelize.query(
    `SELECT OBJECT_ID('cng_checklist_template', 'U') AS present`
  );
  console.log(
    chk?.present != null
      ? "  ✓ cng_checklist_template is ready."
      : "  ✗ cng_checklist_template could not be verified."
  );
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:checklist-template-setup failed:", e?.message || e);
    process.exit(1);
  });