/**
 * Creates the `sap_sync_outbox` table (outbound template->SAP sync feed) if it
 * doesn't exist. Production boots with sync disabled, so create it explicitly.
 * Non-destructive (CREATE TABLE IF NOT EXISTS). Run:  npm run sap:sync-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { SapSyncOutboxModel } from "../src/models/sapSyncOutbox.model.js";

void config;

async function main() {
  await sequelize.authenticate();
  await SapSyncOutboxModel.sync(); // CREATE TABLE IF NOT EXISTS
  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('sap_sync_outbox') AS id`);
  console.log(t.id != null ? "  ✓ sap_sync_outbox table present" : "  ✗ sap_sync_outbox table failed");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("sap:sync-setup failed:", e?.message || e);
    process.exit(1);
  });
