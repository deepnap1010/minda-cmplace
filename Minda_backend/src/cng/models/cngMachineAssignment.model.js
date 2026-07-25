import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Audit trail for machine "conversions" (re-tasking a machine from one stage to
// another and back). One row per reassignment. `ended_at` is set when the
// machine is later moved off `to_stage_no` again, so the open row (ended_at
// null) is the machine's current assignment. Purely historical — the live state
// lives on cng_machine (stage_no / stage_locked / home_stage_no).
export const CngMachineAssignmentModel = sequelize.define(
  "CngMachineAssignment",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    machine_id: { type: DataTypes.STRING(100), allowNull: false },
    from_stage_no: { type: DataTypes.INTEGER, allowNull: true },
    to_stage_no: { type: DataTypes.INTEGER, allowNull: true },
    line: { type: DataTypes.STRING(50), allowNull: true },
    reason: { type: DataTypes.STRING(255), allowNull: true },
    by_user: { type: DataTypes.STRING(120), allowNull: true },
    started_at: { type: DataTypes.DATE, allowNull: true },
    ended_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "cng_machine_assignment", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
