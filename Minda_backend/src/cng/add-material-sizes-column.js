// Minda_backend/src/cng/add-material-sizes-column.js
/**
 * Adds the `material_sizes` column to `cng_serial_config` — the per-model list of
 * raw pipe stock the Pipe Cutting form offers (previously hard-coded in the UI).
 *
 * A plain Model.sync() cannot do this: sync({alter:false}) only CREATES missing
 * tables, it never adds a column to an existing one. So this is raw DDL, guarded
 * by a COL_LENGTH check — safe to run repeatedly, and it never touches data.
 *
 * Nothing changes until an admin sets a list: a model with no list falls back to
 * the plant-wide defaults (DEFAULT_MATERIAL_SIZES), which are the same six sizes
 * the form used before.
 *
 * Run:  npm run cng:material-setup
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();
  await sequelize.query(`
    IF COL_LENGTH('cng_serial_config', 'material_sizes') IS NULL
      ALTER TABLE cng_serial_config ADD material_sizes NVARCHAR(MAX) NULL;
  `);
  const [[chk]] = await sequelize.query(
    `SELECT COL_LENGTH('cng_serial_config', 'material_sizes') AS present`
  );
  console.log(
    chk?.present != null
      ? "  ✓ cng_serial_config.material_sizes is ready."
      : "  ✗ cng_serial_config.material_sizes could not be verified."
  );
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:material-setup failed:", e?.message || e);
    process.exit(1);
  });