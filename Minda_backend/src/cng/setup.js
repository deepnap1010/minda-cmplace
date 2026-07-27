// Minda_backend/src/cng/setup.js
/**
 * Brings the CNG schema up to date — every table and column the module's newer
 * features need, in one command.
 *
 *   npm run cng:setup
 *
 * Why this exists: each feature shipped with its own setup script, and a deploy
 * that ran four of the five left the module half-configured. Worse, the failure
 * was invisible — a missing table surfaced as an empty list or a raw driver error
 * somewhere unrelated, and only for non-super-admins. One command that is safe to
 * run every deploy removes that whole class of problem: there is nothing to
 * remember and nothing to get out of order.
 *
 * Every step is create-if-missing. Nothing is dropped, altered destructively, or
 * back-filled, so running this against a healthy database changes nothing.
 *
 * A failing step is reported and the rest still run — a partial schema you can
 * SEE beats stopping at the first problem and leaving the remaining state unknown.
 * The exit code is non-zero if anything failed, so a deploy script can catch it.
 */
import { config } from "../config.js";
import { sequelize } from "../sequelize.js";
import {
  CngOperatorLineModel,
  CngSettingModel,
  CngBladeChangeModel,
  CngChecklistTemplateModel,
  CngChecklistStageFormModel,
  CngReasonModel,
} from "./models/index.js";

void config; // ensure .env is loaded

// Each step names the object it guarantees, so the summary can be verified
// against the database rather than against "the code didn't throw".
const STEPS = [
  {
    object: "cng_operator_line",
    what: "operator → line scoping",
    run: () => CngOperatorLineModel.sync(),
  },
  {
    object: "cng_setting",
    what: "CNG module settings (which plant the floor runs on)",
    run: () => CngSettingModel.sync(),
  },
  {
    object: "cng_blade_change",
    what: "blade-change log",
    run: () => CngBladeChangeModel.sync(),
  },
  {
    object: "cng_checklist_template",
    what: "checklist form library",
    run: () => CngChecklistTemplateModel.sync(),
  },
  {
    object: "cng_checklist_stage_form",
    what: "which form each stage runs",
    run: () => CngChecklistStageFormModel.sync(),
  },
  {
    object: "cng_reason",
    what: "pause / reject reasons",
    run: () => CngReasonModel.sync(),
  },
  {
    object: "cng_serial_config.material_sizes",
    what: "per-model material sizes",
    // A column, not a table: sync({alter:false}) only creates missing TABLES, so
    // this needs raw DDL. COL_LENGTH keeps it idempotent.
    run: () =>
      sequelize.query(`
        IF COL_LENGTH('cng_serial_config', 'material_sizes') IS NULL
          ALTER TABLE cng_serial_config ADD material_sizes NVARCHAR(MAX) NULL;
      `),
    verify: async () => {
      const [[r]] = await sequelize.query(
        `SELECT COL_LENGTH('cng_serial_config', 'material_sizes') AS present`
      );
      return r?.present != null;
    },
  },
];

const tableExists = async (name) => {
  const [[r]] = await sequelize.query(`SELECT OBJECT_ID(:name, 'U') AS present`, {
    replacements: { name },
  });
  return r?.present != null;
};

async function main() {
  await sequelize.authenticate();
  console.log("\nCNG schema setup\n");

  let failed = 0;
  for (const step of STEPS) {
    const check = step.verify || (() => tableExists(step.object));
    let existedBefore = false;
    try {
      existedBefore = await check();
    } catch {
      existedBefore = false;
    }

    try {
      await step.run();
      const ok = await check();
      if (!ok) {
        failed += 1;
        console.log(`  ✗ ${step.object.padEnd(34)} could not be verified — ${step.what}`);
      } else {
        console.log(
          `  ${existedBefore ? "·" : "✓"} ${step.object.padEnd(34)} ${
            existedBefore ? "already present" : "created"
          } — ${step.what}`
        );
      }
    } catch (e) {
      failed += 1;
      console.log(`  ✗ ${step.object.padEnd(34)} ${e?.message || e}`);
    }
  }

  console.log(
    failed === 0
      ? "\nCNG schema is up to date.\n"
      : `\n${failed} step(s) failed — the module still runs, but the features above stay off.\n`
  );
  return failed;
}

main()
  .then(async (failed) => {
    await sequelize.close();
    process.exit(failed === 0 ? 0 : 1);
  })
  .catch(async (e) => {
    console.error("cng:setup failed:", e?.message || e);
    try {
      await sequelize.close();
    } catch {
      /* already closed */
    }
    process.exit(1);
  });