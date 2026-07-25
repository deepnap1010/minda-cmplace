/**
 * Adds the columns the current CngCylinder model expects but that an older
 * `cng_cylinder` table is missing (serial_number, model, machine, A/B/C
 * length + thickness, taper, diameter, material_size).
 *
 * The app boots with `sequelize.sync({ alter: false })`, so model changes are
 * NOT applied to an existing table — a stale table makes `findAll` fail with an
 * "invalid column name" error (blank MSSQL Error). This adds the missing
 * columns in place (all NULLable) — non-destructive, keeps existing rows.
 *
 * Run:  npm run cng:fix-columns
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";

void config; // ensure .env is loaded

// column name -> SQL type (all nullable), mirroring cngCylinder.model.js
const COLUMNS = {
  serial_number: "NVARCHAR(50)",
  model: "NVARCHAR(20)",
  machine: "NVARCHAR(80)",
  length_a: "FLOAT",
  length_b: "FLOAT",
  length_c: "FLOAT",
  thickness_a: "FLOAT",
  thickness_b: "FLOAT",
  thickness_c: "FLOAT",
  taper: "FLOAT",
  diameter: "FLOAT",
  material_size: "NVARCHAR(60)",
};

async function main() {
  await sequelize.authenticate();
  let added = 0;
  for (const [name, type] of Object.entries(COLUMNS)) {
    // COL_LENGTH is NULL when the column doesn't exist -> add it, else skip.
    await sequelize.query(
      `IF COL_LENGTH('cng_cylinder', '${name}') IS NULL
         ALTER TABLE cng_cylinder ADD ${name} ${type} NULL;`
    );
    const [[chk]] = await sequelize.query(
      `SELECT COL_LENGTH('cng_cylinder', '${name}') AS present`
    );
    if (chk.present != null) {
      console.log(`  ✓ ${name}`);
      added += 1;
    }
  }
  console.log(`Done. cng_cylinder now has all ${added}/${Object.keys(COLUMNS).length} expected columns.`);
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:fix-columns failed:", e?.message || e);
    process.exit(1);
  });
