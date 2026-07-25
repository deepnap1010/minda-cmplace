// Minda_backend/src/cng/create-blade-table.js
/**
 * Creates the `cng_blade_change` table used by the Pipe Cutting blade-change
 * feature (per-line blade-life tracking + operator confirmation + .xlsx
 * checksheet).
 *
 * The app boots with `sequelize.sync({ alter: false, force: false })`, which
 * creates missing tables — but ONLY when DB_SYNC=true or NODE_ENV=development.
 * On a production deploy where sync is off, the table won't exist until this
 * runs. Using the model's own sync() guarantees the schema matches the model
 * exactly (no hand-written DDL to drift). Create-if-not-exists — it never drops
 * or alters an existing table, so it is safe to run repeatedly.
 *
 * Run:  npm run cng:blade-setup
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import { CngBladeChangeModel } from "./models/index.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();
  // No force/alter — creates the table only if it is missing.
  await CngBladeChangeModel.sync();
  const [[chk]] = await sequelize.query(
    `SELECT OBJECT_ID('cng_blade_change', 'U') AS present`
  );
  console.log(
    chk?.present != null
      ? "  ✓ cng_blade_change is ready."
      : "  ✗ cng_blade_change could not be verified."
  );
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:blade-setup failed:", e?.message || e);
    process.exit(1);
  });