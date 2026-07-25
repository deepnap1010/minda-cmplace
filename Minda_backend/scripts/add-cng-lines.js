/**
 * Creates the cng_line table (production-line registry: Suzuki, Tata, …) if
 * missing, and adds the `line` column to cng_serial_config so a model can be
 * tied to a line (NULL = shared / any line). Idempotent.
 *   Run:  npm run cng:lines-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { CngLineModel } from "../src/cng/models/cngLine.model.js";

void config;

async function main() {
  await sequelize.authenticate();
  await CngLineModel.sync(); // CREATE TABLE IF NOT EXISTS cng_line

  // Tie a model to a line (added to a pre-existing cng_serial_config table).
  await sequelize.query(
    `IF COL_LENGTH('cng_serial_config','line') IS NULL ALTER TABLE cng_serial_config ADD line NVARCHAR(50) NULL;`
  );

  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('cng_line') AS id`);
  console.log(t.id != null ? "  ✓ cng_line table present" : "  ✗ cng_line FAILED");
  const [[c]] = await sequelize.query(`SELECT COL_LENGTH('cng_serial_config','line') AS len`);
  console.log(c.len != null ? "  ✓ cng_serial_config.line column present" : "  ✗ cng_serial_config.line FAILED");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:lines-setup failed:", e?.message || e);
    process.exit(1);
  });
