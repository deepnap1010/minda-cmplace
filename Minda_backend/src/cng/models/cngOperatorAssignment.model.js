// Minda_backend/src/cng/models/cngOperatorAssignment.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Which EMPLOYEE is planned on which MACHINE.
//
// One row per (machine, employee) pair. Stage and line are deliberately NOT
// stored here — the machine registry (cng_machine.stage_no / line) already owns
// them, and copying them would let an assignment silently contradict the
// machine after an admin moves it. Same reason shift isn't here: the employee's
// shift lives on users.shift; an assignment saying "shift B" for an employee
// whose shift is A would be a lie one of the two tables tells.
//
// This is PLANNING data, not a lock. The operator console uses it to take the
// operator straight to their station and to pre-fill identity; the server
// stamps cng_stage_record.operator_id from the logged-in session on every
// action regardless. If someone covers another station, the work is allowed —
// and the record still says exactly who did it, which is the traceability
// requirement. Hard stage-gating, where wanted, already exists via role
// permissions (/cng/live/N — see operatorScope.js).
//
// NOT to be confused with cng_machine_assignment, which is the audit trail of
// machine↔stage conversions and has nothing to do with people.
export const CngOperatorAssignmentModel = sequelize.define(
  "CngOperatorAssignment",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    // cng_machine.machine_id (business key, not the UUID)
    machine_id: { type: DataTypes.STRING(100), allowNull: false },
    // users.user_id — the same value stamped into cng_stage_record.operator_id,
    // so assignments and work records join on one key.
    user_id: { type: DataTypes.STRING(50), allowNull: false },
    // Display snapshot, so the matrix stays readable even if the user row is
    // later renamed or removed. The live name still wins when the user exists.
    user_name: { type: DataTypes.STRING(120), allowNull: true },
    // Who made the assignment (admin's user_id/email) — cheap audit.
    by_user: { type: DataTypes.STRING(120), allowNull: true },
  },
  {
    tableName: "cng_operator_assignment",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [
      { fields: ["machine_id"] },
      { fields: ["user_id"] },
      // One row per pair — re-assigning is an upsert, not a duplicate.
      { unique: true, fields: ["machine_id", "user_id"], name: "uq_cng_op_assign_machine_user" },
    ],
  },
);