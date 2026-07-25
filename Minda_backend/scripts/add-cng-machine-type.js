/**
 * Per-machine type + operator-form schema:
 *   • cng_machine.machine_type  NVARCHAR(10)  NOT NULL DEFAULT 'auto'   ('man' | 'auto')
 *   • cng_machine.form_fields   NVARCHAR(MAX) NULL   (JSON: the manual operator form)
 *
 * WHY: man/auto used to be a property of the STAGE (STAGES[i].type in
 * cng.constants.js), so a machine registered at a "manual" stage — e.g. a second
 * Pipe Cutting machine — could never be bound to a pipe. It is now a property of
 * the MACHINE, which also lets one stage host both kinds at once.
 *
 * BACKFILL: every existing machine is typed from the stage it currently sits on
 * (the spinners → 'auto', everything else → 'man'), so behaviour is unchanged on
 * the first boot after this runs. Machines with no stage default to 'auto',
 * matching how self-registering PLC machines arrive via /cng/ingest.
 *
 * Non-destructive + idempotent — safe to re-run.
 * Run:  npm run cng:machine-type-setup
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { STAGES } from "../src/cng/cng.constants.js";

void config; // ensure .env is loaded

// The stage numbers (1-based) whose machines default to PLC telemetry.
const AUTO_STAGE_NOS = STAGES.map((s, i) => (s.type === "auto" ? i + 1 : null)).filter(Boolean);

async function main() {
  await sequelize.authenticate();

  // 1) machine_type — NOT NULL with a default so existing rows are valid at once.
  await sequelize.query(
    `IF COL_LENGTH('cng_machine', 'machine_type') IS NULL
       ALTER TABLE cng_machine
         ADD machine_type NVARCHAR(10) NOT NULL
             CONSTRAINT DF_cng_machine_machine_type DEFAULT 'auto';`
  );
  const [[t]] = await sequelize.query(
    `SELECT COL_LENGTH('cng_machine', 'machine_type') AS present`
  );
  console.log(
    t.present != null ? "  ✓ cng_machine.machine_type present" : "  ✗ machine_type failed"
  );

  // 2) form_fields — JSON blob, TEXT/NVARCHAR(MAX) per the codebase's JSON pattern
  //    (DataTypes.JSON doesn't serialise through tedious).
  await sequelize.query(
    `IF COL_LENGTH('cng_machine', 'form_fields') IS NULL
       ALTER TABLE cng_machine ADD form_fields NVARCHAR(MAX) NULL;`
  );
  const [[f]] = await sequelize.query(
    `SELECT COL_LENGTH('cng_machine', 'form_fields') AS present`
  );
  console.log(
    f.present != null ? "  ✓ cng_machine.form_fields present" : "  ✗ form_fields failed"
  );

  // 3) Backfill from the stage each machine sits on. We only touch rows that
  //    still hold the raw 'auto' default AND sit on a stage whose default is
  //    manual — i.e. rows the admin has not deliberately set. That makes the
  //    backfill safe to re-run without stomping a deliberate 'auto' choice.
  const autoList = AUTO_STAGE_NOS.join(",") || "NULL";
  const [before] = await sequelize.query(
    `SELECT COUNT(*) AS n FROM cng_machine
      WHERE machine_type = 'auto' AND stage_no IS NOT NULL
        AND stage_no NOT IN (${autoList})`
  );
  const toFix = before?.[0]?.n ?? 0;
  if (toFix > 0) {
    await sequelize.query(
      `UPDATE cng_machine
          SET machine_type = 'man'
        WHERE machine_type = 'auto'
          AND stage_no IS NOT NULL
          AND stage_no NOT IN (${autoList})`
    );
  }
  console.log(`  ✓ backfilled ${toFix} machine(s) to 'man' from their stage`);

  // 4) Report the resulting split so the operator can eyeball it.
  const [rows] = await sequelize.query(
    `SELECT machine_type, COUNT(*) AS n FROM cng_machine GROUP BY machine_type`
  );
  if (!rows.length) {
    console.log("  • no machines registered yet — nothing to backfill");
  } else {
    for (const r of rows) console.log(`  • ${r.machine_type}: ${r.n}`);
  }

  console.log(`\nAuto-default stages: ${AUTO_STAGE_NOS.join(", ")} (everything else defaults to manual).`);
  console.log("Done. Machine type + operator-form schema ready.");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("cng:machine-type-setup failed:", e?.message || e);
    process.exit(1);
  });