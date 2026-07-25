/**
 * Adds the `shift_count` column the Plant model now expects to an existing
 * `plants` table. The app boots with `sequelize.sync({ alter: false })`, so
 * model changes are NOT applied to existing tables — this adds the column in
 * place (nullable, default 0). Non-destructive, keeps existing rows.
 *
 * Run:  npm run add-plant-shift
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();
  // COL_LENGTH is NULL when the column doesn't exist -> add it, else skip.
  await sequelize.query(
    `IF COL_LENGTH('plants', 'shift_count') IS NULL
       ALTER TABLE plants ADD shift_count INT NULL CONSTRAINT DF_plants_shift_count DEFAULT 0;`
  );
  const [[chk]] = await sequelize.query(
    `SELECT COL_LENGTH('plants', 'shift_count') AS present`
  );
  console.log(chk.present != null ? "  ✓ plants.shift_count present" : "  ✗ failed to add plants.shift_count");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-plant-shift failed:", e?.message || e);
    process.exit(1);
  });
