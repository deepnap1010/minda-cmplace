// Minda_backend/src/cng/models/cngChecklistTemplate.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// The DEFINITION of a stage's shift-start validation form — what
// cng_checklist stores SUBMISSIONS of. One row per stage.
//
// Split from the submission deliberately: a submission is a historical record
// and must never change when the form is edited, or last month's checksheet
// would quietly rewrite itself. The submission keeps its own copy of the labels
// and limits as filled (see cngChecklist.items), so editing this template
// affects future shifts only.
//
// `items` is a JSON array of field definitions:
//   { label, type: 'bool' | 'number', unit?, min?, max? }
// A 'number' field is in-spec when min <= value <= max; either bound may be
// absent, meaning unbounded on that side.
//
// A stage with NO row here falls back to the built-in defaults in the service,
// so nothing changes until an admin edits a form.
export const CngChecklistTemplateModel = sequelize.define(
  "CngChecklistTemplate",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    stage_no: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    updated_by: { type: DataTypes.STRING(120), allowNull: true },
    // TEXT + JSON get/set — DataTypes.JSON does not serialise through tedious.
    items: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue("items");
        try {
          const p = v ? JSON.parse(v) : null;
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      },
      set(value) {
        this.setDataValue("items", JSON.stringify(Array.isArray(value) ? value : []));
      },
    },
  },
  {
    tableName: "cng_checklist_template",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  },
);