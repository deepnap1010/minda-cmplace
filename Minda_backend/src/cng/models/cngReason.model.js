// Minda_backend/src/cng/models/cngReason.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// The pause / reject reasons an operator may pick from.
//
// These were free text, which reads as flexible and behaves as a data leak: the
// same fault gets typed "crack", "cracked", "crk nk" and "CRACK ", so nobody can
// count how often it happens — which is the entire point of recording it. A
// managed list makes rejections countable.
//
// `stage_no` is nullable and means "every stage". Failure modes are genuinely
// station-specific — a bad cut at Pipe Cutting has nothing to do with thread
// damage at Neck Spinning — so an admin can scope a reason to one station, or
// leave it global and have it appear everywhere.
export const CngReasonModel = sequelize.define(
  "CngReason",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    // 'reject' — the pipe is scrapped here. 'pause' — work is halted, pipe survives.
    // Two different decisions, so two different lists.
    kind: { type: DataTypes.STRING(10), allowNull: false },
    text: { type: DataTypes.STRING(160), allowNull: false },
    // null = shown at every stage
    stage_no: { type: DataTypes.INTEGER, allowNull: true },
    // Retire a reason without deleting it: history keeps its own copy of the text,
    // but an obsolete option should stop appearing in the dropdown.
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    updated_by: { type: DataTypes.STRING(120), allowNull: true },
  },
  {
    tableName: "cng_reason",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [{ fields: ["kind"] }, { fields: ["stage_no"] }],
  },
);