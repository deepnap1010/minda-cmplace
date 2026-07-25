// Minda_backend/src/cng/models/cngSetting.model.js
import { DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Small key/value store for CNG-module settings that belong to the module rather
// than to any one line, machine or stage.
//
// First key: `plant_id` — WHICH PLANT the CNG floor runs on. That question had no
// answer anywhere: plants own shift timings, but nothing tied the CNG module to a
// plant, so for a super admin (who owns no plant by design) "what shift is it?"
// was unanswerable and their cut form never auto-selected. Guessing from the data
// doesn't work either — plant.shifts predates this module, so several plants
// legitimately have shifts and the signal is ambiguous.
//
// A key/value table rather than columns on a settings row: CNG will accumulate a
// few of these, and adding a key should not mean another ALTER TABLE.
export const CngSettingModel = sequelize.define(
  "CngSetting",
  {
    key: { type: DataTypes.STRING(60), primaryKey: true },
    value: { type: DataTypes.STRING(255), allowNull: true },
    updated_by: { type: DataTypes.STRING(120), allowNull: true },
  },
  { tableName: "cng_setting", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" },
);