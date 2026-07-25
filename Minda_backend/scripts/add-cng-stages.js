// Minda_backend/scripts/add-cng-stages.js
/**
 * Makes the CNG line DATA instead of a hardcoded array.
 *
 *   • creates cng_stage
 *   • seeds it with the 5 stages that were hardcoded in cng.constants.js,
 *     preserving their numbers, names, man/auto type and animation keys — so the
 *     line behaves identically on the first boot after this runs
 *   • drops nothing: cng_machine.machine_type / form_fields (if an earlier build
 *     added them) are simply left alone and ignored — man/auto now lives on the
 *     stage. Remove them by hand once you're happy.
 *
 * stage_no is IDENTITY and ORDER, and it is immutable — it is denormalised into
 * cng_cylinder, cng_stage_record, cng_machine, cng_machine_reading and cng_defect.
 * The seed therefore writes 1..5 exactly as the code always meant them.
 *
 * Non-destructive + idempotent — safe to re-run.
 * Run:  node scripts/add-cng-stages.js
 */
import { config } from "../src/config.js";
import { sequelize } from "../src/sequelize.js";
import { CngStageModel } from "../src/cng/models/cngStage.model.js";
import { SEED_STAGES } from "../src/cng/cng.constants.js";

void config; // ensure .env is loaded

async function main() {
  await sequelize.authenticate();

  // 1) table
  await CngStageModel.sync(); // CREATE TABLE IF NOT EXISTS
  const [[t]] = await sequelize.query(`SELECT OBJECT_ID('cng_stage') AS id`);
  console.log(t.id != null ? "  ✓ cng_stage table present" : "  ✗ cng_stage failed");

  // 2) seed — only stages that don't exist yet, so a re-run never clobbers an
  //    admin's edits (a renamed stage, a changed type, a new 6th station).
  let added = 0;
  for (let i = 0; i < SEED_STAGES.length; i++) {
    const s = SEED_STAGES[i];
    const no = i + 1;
    const existing = await CngStageModel.findOne({ where: { stage_no: no } });
    if (existing) continue;
    await CngStageModel.create({
      stage_no: no,
      name: s.n,
      gate: !!s.gate,
      stage_type: s.type === "auto" ? "auto" : "man",
      form_fields: [], // no operator form defined yet — the admin builds it
      animation_key: s.animation || null,
      icon_key: s.icon || null,
      active: true,
    });
    added++;
  }
  console.log(`  ✓ seeded ${added} stage(s) (${SEED_STAGES.length - added} already present)`);

  // 3) show the resulting line
  const rows = await CngStageModel.findAll({ order: [["stage_no", "ASC"]] });
  console.log("\n  The line:");
  for (const r of rows) {
    const anim = r.animation_key ? r.animation_key : "— no animation (placeholder)";
    console.log(`   ${r.stage_no}. ${r.name}  [${r.stage_type}]  anim: ${anim}`);
  }

  console.log("\nDone. Stages are data now — add more from the CNG dashboard.");
  console.log("Reminder: stages can only be APPENDED. stage_no is baked into pipe history.");
}

main()
  .then(() => sequelize.close())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("add-cng-stages failed:", e?.message || e);
    process.exit(1);
  });