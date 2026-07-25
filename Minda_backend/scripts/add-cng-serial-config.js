/**
 * Creates the cng_serial_config table (per-model settable next serial) if missing.
 * Idempotent. Run:  npm run cng:serial-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { CngSerialConfigModel } from "../src/cng/models/cngSerialConfig.model.js";

void config;

async function main() {
  await sequelize.authenticate();
  await CngSerialConfigModel.sync(); // CREATE TABLE IF NOT EXISTS
  // add the prefix column if the table pre-existed without it
  await sequelize.query(
    `IF COL_LENGTH('cng_serial_config','prefix') IS NULL ALTER TABLE cng_serial_config ADD prefix NVARCHAR(10) NULL;`
  );
  // NOTE: no default models are seeded — the plant admin defines all models in
  // the "Models & serial numbers" panel. The registry starts empty.
  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('cng_serial_config') AS id`);
  console.log(t.id != null ? "  ✓ cng_serial_config table present" : "  ✗ cng_serial_config FAILED");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:serial-setup failed:", e?.message || e);
    process.exit(1);
  });
