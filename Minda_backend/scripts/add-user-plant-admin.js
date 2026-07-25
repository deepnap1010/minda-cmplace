/**
 * Adds users.is_plant_admin (BIT, default 0) — the plant-scoped admin flag.
 * Non-destructive / idempotent. Run:  npm run add-plant-admin
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config;

async function main() {
  await sequelize.authenticate();
  await sequelize.query(
    `IF COL_LENGTH('users', 'is_plant_admin') IS NULL
       ALTER TABLE users ADD is_plant_admin BIT NOT NULL CONSTRAINT DF_users_is_plant_admin DEFAULT 0;`
  );
  const [[r]] = await sequelize.query(`SELECT COL_LENGTH('users', 'is_plant_admin') AS present`);
  console.log(r.present != null ? "  ✓ users.is_plant_admin present" : "  ✗ users.is_plant_admin FAILED");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-plant-admin failed:", e?.message || e);
    process.exit(1);
  });
