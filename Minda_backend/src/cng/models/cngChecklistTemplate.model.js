// Minda_backend/src/cng/models/cngChecklistTemplate.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// A NAMED shift-start validation form — a reusable library entry, not something
// owned by one stage.
//
// Keyed by its own id rather than by stage_no, because the same form genuinely
// runs at several stations: Bottom Spinning and Neck Spinning check the same
// things. Keying by stage forced a copy per stage, and copies drift — someone
// edits the checkpoint at stage 2, forgets stage 5, and two stations quietly
// validate against different rules while both look configured. One form, many
// stages (see cngChecklistStageForm) makes that impossible.
//
// `items` is a JSON array of field definitions:
//   { label, type: 'bool' | 'number', unit?, min?, max? }
// A 'number' field is in-spec when min <= value <= max; either bound may be
// absent, meaning unbounded on that side.
//
// Submissions (cng_checklist) keep their OWN copy of the labels and limits as
// filled, so editing a form here never rewrites a checksheet that was already
// signed.
export const CngChecklistTemplateModel = sequelize.define(
  "CngChecklistTemplate",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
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