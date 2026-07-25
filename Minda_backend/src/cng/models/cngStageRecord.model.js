import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Per-stage record for a cylinder — the genealogy / sign-off trail.
// `values` holds whatever the stage captured (flexible JSON).
export const CngStageRecordModel = sequelize.define(
  "CngStageRecord",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    cylinder_id: { type: DataTypes.UUID, allowNull: true }, // logical -> cng_cylinder._id
    pipe_id: { type: DataTypes.STRING(255), allowNull: false }, // denormalised join key
    stage_no: { type: DataTypes.INTEGER, allowNull: false }, // 1..21
    stage_name: { type: DataTypes.STRING(100), allowNull: true },
    // The specific machine that ran this pipe at this stage. Set when the operator
    // starts work on a chosen machine; lets two machines share one stage (after a
    // conversion) — the in-progress lock + telemetry attribution key on it. NULL
    // for manual stages / single-machine stages where no machine was chosen.
    machine_id: { type: DataTypes.STRING(100), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: true }, // done | live | fail | pend
    is_gate: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: false },
    result: { type: DataTypes.STRING(20), allowNull: true }, // PASS | FAIL | null
    values: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue("values");
        try { return v ? JSON.parse(v) : null; } catch { return null; }
      },
      set(value) {
        this.setDataValue("values", value == null ? null : JSON.stringify(value));
      },
    },
    operator_id: { type: DataTypes.STRING(50), allowNull: true },
    started_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "cng_stage_record", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
