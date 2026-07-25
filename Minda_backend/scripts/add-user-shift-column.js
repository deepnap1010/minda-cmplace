/**
 * Adds the `shift` column the User model now expects to an existing `users`
 * table. The app boots with `sequelize.sync({ alter: false })`, so model
 * changes are NOT applied automatically — this adds it in place (nullable).
 * Non-destructive, keeps existing rows.
 *
 * Run:  npm run add-user-shift
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();
  await sequelize.query(
    `IF COL_LENGTH('users', 'shift') IS NULL
       ALTER TABLE users ADD shift NVARCHAR(10) NULL;`
  );
  const [[chk]] = await sequelize.query(`SELECT COL_LENGTH('users', 'shift') AS present`);
  console.log(chk.present != null ? "  ✓ users.shift present" : "  ✗ failed to add users.shift");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-user-shift failed:", e?.message || e);
    process.exit(1);
  });
