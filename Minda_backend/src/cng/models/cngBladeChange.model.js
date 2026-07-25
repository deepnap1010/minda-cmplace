// Minda_backend/src/cng/models/cngBladeChange.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Blade-change log for the Pipe Cutting stage — one row per blade replacement,
// per line. The running "cuts on the current blade" is deliberately NOT stored
// here: it is counted on demand as the cng_cylinder rows for the line created
// AFTER the most recent change (see getBladeStatus in cng.service.js). That way
// there is no mutable counter to keep in sync, no increment race on the hot cut
// path, and rejected/failed pipes still count toward blade wear (the blade cut
// them regardless of the pipe's later fate). This table is the durable record
// the operator's confirmation is saved into and the Excel checksheet is built
// from. No FKs — same convention as the rest of CNG (joined by the `line` name).
export const CngBladeChangeModel = sequelize.define(
  "CngBladeChange",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    line: { type: DataTypes.STRING(50), allowNull: false }, // the line this blade serves
    change_no: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 }, // 1st, 2nd, … change for the line
    cuts_on_blade: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }, // pipes the removed blade cut
    total_cuts: { type: DataTypes.INTEGER, allowNull: true }, // cumulative line cuts at the moment of change
    changed_by: { type: DataTypes.STRING(120), allowNull: true }, // operator display name
    changed_by_id: { type: DataTypes.STRING(120), allowNull: true }, // operator id (audit)
    note: { type: DataTypes.STRING(255), allowNull: true },
    changed_at: { type: DataTypes.DATE, allowNull: false },
  },
  { tableName: "cng_blade_change", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);