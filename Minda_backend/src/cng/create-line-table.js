// Minda_backend/src/cng/create-line-table.js
/**
 * Creates the `cng_operator_line` table — the CNG module's operator→line scoping
 * (see lineScope.js).
 *
 * The app boots with `sequelize.sync({ alter: false, force: false })`, which
 * creates missing tables — but ONLY when DB_SYNC=true or NODE_ENV=development.
 * On a production deploy where sync is off, the table won't exist until this
 * runs. Using the model's own sync() guarantees the schema matches the model
 * exactly (no hand-written DDL to drift). Create-if-not-exists — it never drops
 * or alters an existing table, so it is safe to run repeatedly.
 *
 * Nothing changes for anyone until an admin actually assigns a line: with no
 * rows, every user resolves to 'all' lines (lineScope.js).
 *
 * Run:  npm run cng:line-setup
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import { CngOperatorLineModel } from "./models/index.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();
  // No force/alter — creates the table only if it is missing.
  await CngOperatorLineModel.sync();
  const [[chk]] = await sequelize.query(
    `SELECT OBJECT_ID('cng_operator_line', 'U') AS present`
  );
  console.log(
    chk?.present != null
      ? "  ✓ cng_operator_line is ready."
      : "  ✗ cng_operator_line could not be verified."
  );
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:line-setup failed:", e?.message || e);
    process.exit(1);
  });