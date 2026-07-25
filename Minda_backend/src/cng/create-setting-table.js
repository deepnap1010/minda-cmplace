// Minda_backend/src/cng/create-setting-table.js
/**
 * Creates `cng_setting` — the CNG module's key/value settings, currently holding
 * `plant_id` (which plant the CNG floor runs on).
 *
 * sync({alter:false}) only creates MISSING tables and only runs at boot when
 * DB_SYNC=true or NODE_ENV=development, so a production deploy needs this.
 * Create-if-not-exists — safe to run repeatedly.
 *
 * Run:  npm run cng:setting-setup
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import { CngSettingModel } from "./models/index.js";

void config;

async function main() {
  await sequelize.authenticate();
  await CngSettingModel.sync();
  const [[chk]] = await sequelize.query(`SELECT OBJECT_ID('cng_setting', 'U') AS present`);
  console.log(
    chk?.present != null ? "  ✓ cng_setting is ready." : "  ✗ cng_setting could not be verified."
  );
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:setting-setup failed:", e?.message || e);
    process.exit(1);
  });