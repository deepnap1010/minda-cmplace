/**
 * Adds roles.plant_id + roles.company_id (UNIQUEIDENTIFIER) — plant-scoped roles.
 * Idempotent. Run:  npm run add-role-plant
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config;

const addCol = async (col) => {
  await sequelize.query(
    `IF COL_LENGTH('roles', '${col}') IS NULL ALTER TABLE roles ADD ${col} UNIQUEIDENTIFIER NULL;`
  );
  const [[r]] = await sequelize.query(`SELECT COL_LENGTH('roles', '${col}') AS present`);
  console.log(r.present != null ? `  ✓ roles.${col} present` : `  ✗ roles.${col} FAILED`);
};

async function main() {
  await sequelize.authenticate();
  await addCol("plant_id");
  await addCol("company_id");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-role-plant failed:", e?.message || e);
    process.exit(1);
  });
