/**
 * Adds plants.shifts (NVARCHAR(MAX) JSON) — custom shift definitions per plant.
 * Idempotent. Run:  npm run add-plant-shifts
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config;

async function main() {
  await sequelize.authenticate();
  await sequelize.query(
    `IF COL_LENGTH('plants', 'shifts') IS NULL ALTER TABLE plants ADD shifts NVARCHAR(MAX) NULL;`
  );
  const [[r]] = await sequelize.query(`SELECT COL_LENGTH('plants', 'shifts') AS present`);
  console.log(r.present != null ? "  ✓ plants.shifts present" : "  ✗ plants.shifts FAILED");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-plant-shifts failed:", e?.message || e);
    process.exit(1);
  });
