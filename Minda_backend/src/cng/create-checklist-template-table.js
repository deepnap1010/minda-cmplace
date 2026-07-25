// Minda_backend/src/cng/create-checklist-template-table.js
/**
 * Creates the checklist form tables:
 *   cng_checklist_template   — the library of named shift-start forms
 *   cng_checklist_stage_form — which form each stage runs (several stages may
 *                              share one form)
 * Previously these forms were hard-coded in the frontend.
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
import { CngChecklistTemplateModel, CngChecklistStageFormModel } from "./models/index.js";

void config;

async function main() {
  await sequelize.authenticate();
  await CngChecklistTemplateModel.sync();
  await CngChecklistStageFormModel.sync();
  const [[chk]] = await sequelize.query(
    `SELECT OBJECT_ID('cng_checklist_template', 'U') AS tpl,
            OBJECT_ID('cng_checklist_stage_form', 'U') AS link`
  );
  console.log(
    chk?.tpl != null && chk?.link != null
      ? "  ✓ cng_checklist_template + cng_checklist_stage_form are ready."
      : "  ✗ checklist form tables could not be verified."
  );
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:checklist-template-setup failed:", e?.message || e);
    process.exit(1);
  });