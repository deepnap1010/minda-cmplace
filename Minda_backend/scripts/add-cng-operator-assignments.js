// Minda_backend/scripts/add-cng-operator-assignments.js
/**
 * Creates cng_operator_assignment — which EMPLOYEE is planned on which MACHINE.
 * (users.user_id <-> cng_machine.machine_id; stage/line/shift are looked up from
 * their owning tables at read time, never copied here.)
 *
 * For the office/production server, where NODE_ENV=production means
 * sequelize.sync() never runs and so never creates new tables. On a local dev
 * database (NODE_ENV=development) sync creates this table by itself and this
 * script just prints "already present".
 *
 * DDL below was emitted by Sequelize's own mssql query generator from the
 * model — not typed by hand. Idempotent + non-destructive; safe to run on a
 * live server BEFORE deploying the code (old code doesn't know the table).
 * Run:  node scripts/add-cng-operator-assignments.js
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";

void config; // ensure .env is loaded

const DDL = [
  `IF OBJECT_ID('[cng_operator_assignment]', 'U') IS NULL CREATE TABLE [cng_operator_assignment] ([_id] CHAR(36) DEFAULT NEWID() , [machine_id] NVARCHAR(100) NOT NULL, [user_id] NVARCHAR(50) NOT NULL, [user_name] NVARCHAR(120) NULL, [by_user] NVARCHAR(120) NULL, [created_at] DATETIMEOFFSET NOT NULL, [updated_at] DATETIMEOFFSET NOT NULL, PRIMARY KEY ([_id]));`,
  `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='cng_operator_assignment_machine_id') CREATE INDEX [cng_operator_assignment_machine_id] ON [cng_operator_assignment] ([machine_id]);`,
  `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='cng_operator_assignment_user_id') CREATE INDEX [cng_operator_assignment_user_id] ON [cng_operator_assignment] ([user_id]);`,
  `IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='uq_cng_op_assign_machine_user') CREATE UNIQUE INDEX [uq_cng_op_assign_machine_user] ON [cng_operator_assignment] ([machine_id], [user_id]);`,
];

async function main() {
  await sequelize.authenticate();
  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('cng_operator_assignment') AS id`);
  if (t.id != null) console.log("  = cng_operator_assignment already present (indexes checked below)");
  for (const q of DDL) await sequelize.query(q);
  console.log("  ✓ cng_operator_assignment ready (table + 3 indexes)");
  console.log("\nAssign operators from: Cng dashboard -> Operators.");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-cng-operator-assignments failed:", e?.message || e);
    process.exit(1);
  });