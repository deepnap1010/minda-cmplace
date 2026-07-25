/**
 * Reset (or set) a user's login  on the LOCAL dev database, so you can
 * sign in when you don't know the existing password. Passwords are stored
 * bcrypt-hashed and are NOT recoverable — this overwrites the hash with one you
 * choose. The model's beforeUpdate hook hashes it automatically on save.
 *
 * Usage:
 *   node scripts/reset-user-password.js <email-or-userId> <newPassword>
 * Examples:
 *   node scripts/reset-user-password.js himanshu@jpmgroup.co.in Test@123
 *   node scripts/reset-user-password.js jagmohan Admin@123
 *
 * List existing accounts first if unsure:
 *   node scripts/reset-user-password.js --list
 */
import { Op } from "sequelize";
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { UserModel } from "../src/models/user.modal.js";

void config;

async function main() {
  const [idArg, pwArg] = process.argv.slice(2);
  await sequelize.authenticate();

  if (idArg === "--list") {
    const rows = await UserModel.findAll({
      attributes: ["user_id", "email", "is_admin", "is_plant_admin", "terminate"],
      order: [["is_admin", "DESC"]],
    });
    if (!rows.length) {
      console.log("No users exist in this database — you'll need to create one.");
      return;
    }
    console.log(`\n  ${rows.length} user(s):\n`);
    for (const r of rows) {
      const flags = [r.is_admin ? "ADMIN" : null, r.is_plant_admin ? "PLANT-ADMIN" : null, r.terminate ? "TERMINATED" : null]
        .filter(Boolean)
        .join(", ");
      console.log(`   • ${r.email || "(no email)"}   userId=${r.user_id || "-"}   ${flags || "operator"}`);
    }
    console.log("\n  Log in with the email OR the userId + the password you set.\n");
    return;
  }

  if (!idArg || !pwArg) {
    console.error("Usage: node scripts/reset-user-password.js <email-or-userId> <newPassword>");
    console.error("   or: node scripts/reset-user-password.js --list");
    process.exitCode = 1;
    return;
  }

  const key = String(idArg).trim();
  const user = await UserModel.findOne({
    where: { [Op.or]: [{ email: key.toLowerCase() }, { user_id: key }] },
  });
  if (!user) {
    console.error(`No user found for "${idArg}". Run with --list to see existing accounts.`);
    process.exitCode = 1;
    return;
  }

  // Setting a plaintext value marks the field changed -> beforeUpdate hashes it.
  user.password = String(pwArg);
  if (user.terminate) user.terminate = false; // un-terminate so login isn't blocked
  await user.save();

  console.log(`\n  ✓ Password reset for ${user.email || user.user_id}`);
  console.log(`     Log in with:  ${user.email || user.user_id}`);
  console.log(`     Password:     ${pwArg}\n`);
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("reset-user-password failed:", e?.message || e);
    process.exit(1);
  });
