import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// A rejection: which stage/machine produced it, captured vs spec.
export const CngDefectModel = sequelize.define(
  "CngDefect",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    cylinder_id: { type: DataTypes.UUID, allowNull: true },
    pipe_id: { type: DataTypes.STRING(255), allowNull: false },
    stage_no: { type: DataTypes.INTEGER, allowNull: true },
    stage_name: { type: DataTypes.STRING(100), allowNull: true },
    machine_id: { type: DataTypes.STRING(100), allowNull: true },
    captured: { type: DataTypes.STRING(255), allowNull: true },
    spec: { type: DataTypes.STRING(255), allowNull: true },
    batch: { type: DataTypes.STRING(100), allowNull: true },
    occurred_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "cng_defect", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
