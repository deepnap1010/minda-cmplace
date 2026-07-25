/**
 * Adds machine-alert tracking columns (non-destructive):
 *   • cng_machine_reading.has_alert (BIT), .alerts (NVARCHAR(MAX) JSON)
 *   • cng_cylinder.has_alert (BIT), .alert_count (INT), .last_alert_at (DATETIME2)
 * Run:  npm run cng:alert-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config;

const addCol = async (table, col, ddl) => {
  await sequelize.query(
    `IF COL_LENGTH('${table}', '${col}') IS NULL ALTER TABLE ${table} ADD ${ddl};`
  );
  const [[r]] = await sequelize.query(`SELECT COL_LENGTH('${table}', '${col}') AS present`);
  console.log(r.present != null ? `  ✓ ${table}.${col} present` : `  ✗ ${table}.${col} FAILED`);
};

async function main() {
  await sequelize.authenticate();

  await addCol("cng_machine_reading", "has_alert", "has_alert BIT NOT NULL CONSTRAINT DF_cmr_has_alert DEFAULT 0");
  await addCol("cng_machine_reading", "alerts", "alerts NVARCHAR(MAX) NULL");

  await addCol("cng_cylinder", "has_alert", "has_alert BIT NOT NULL CONSTRAINT DF_ccyl_has_alert DEFAULT 0");
  await addCol("cng_cylinder", "alert_count", "alert_count INT NOT NULL CONSTRAINT DF_ccyl_alert_count DEFAULT 0");
  await addCol("cng_cylinder", "last_alert_at", "last_alert_at DATETIME2 NULL");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:alert-setup failed:", e?.message || e);
    process.exit(1);
  });
