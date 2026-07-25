// Minda_backend/src/cng/models/cngChecklistStageForm.model.js
import { DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Which form each stage runs. One row per stage, so a stage has exactly one
// form — but several stages may point at the SAME template_id, which is how one
// form is shared across stations without copying it.
//
// stage_no is the primary key rather than a surrogate id: "this stage uses that
// form" is a single fact, and making it the key means it cannot be recorded
// twice and contradict itself.
//
// A stage with no row here falls back to the built-in form for that stage, so
// nothing has to be assigned before the module works.
export const CngChecklistStageFormModel = sequelize.define(
  "CngChecklistStageForm",
  {
    stage_no: { type: DataTypes.INTEGER, primaryKey: true },
    template_id: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.STRING(120), allowNull: true },
  },
  {
    tableName: "cng_checklist_stage_form",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  },
);