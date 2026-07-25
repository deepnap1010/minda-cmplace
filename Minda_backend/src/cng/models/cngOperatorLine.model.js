// Minda_backend/src/cng/models/cngOperatorLine.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Which LINE(s) a CNG operator is scoped to.
//
// One row per (user, line) pair. This is the CNG module's own scoping table: the
// Employee module owns the account, its company/plant/shift and its ROLE (which
// grants stages via /cng/live/N — see operatorScope.js); this table adds the
// orthogonal axis the floor actually works by — WHICH LINE. Keeping it here and
// not as a users column means the Employee module stays generic and CNG can
// evolve its own scoping without a shared-table migration.
//
// Stage/machine/shift are deliberately NOT stored here, for the same reason
// cng_operator_assignment omits them: cng_machine owns stage+line, users.shift
// owns the shift. One owner per fact, so nothing can silently contradict.
//
// SEMANTICS (see lineScope.js — the single source of truth):
//   no rows for a user -> 'all' lines. Scoping is opt-in, so deploying this
//   changes nothing until an admin actually assigns a line.
//   is_admin           -> always 'all'; an admin can never lock themselves out.
//   rows present       -> exactly those lines, whatever the role says. The
//                         assignment is the admin's explicit intent.
// Resources with line = NULL (shared models/machines) stay visible to everyone.
export const CngOperatorLineModel = sequelize.define(
  "CngOperatorLine",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    // users.user_id — the same business key cng_operator_assignment and
    // cng_stage_record.operator_id use, so people join on one key everywhere.
    user_id: { type: DataTypes.STRING(50), allowNull: false },
    // cng_line.name
    line: { type: DataTypes.STRING(50), allowNull: false },
    // Display snapshot, so the matrix stays readable if the user row is renamed
    // or removed. The live name still wins when the user exists.
    user_name: { type: DataTypes.STRING(120), allowNull: true },
    // Who made the assignment (admin's user_id/email) — cheap audit.
    by_user: { type: DataTypes.STRING(120), allowNull: true },
  },
  {
    tableName: "cng_operator_line",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [
      { fields: ["user_id"] },
      { fields: ["line"] },
      // One row per pair — re-assigning is an upsert, not a duplicate.
      { unique: true, fields: ["user_id", "line"], name: "uq_cng_op_line_user_line" },
    ],
  },
);