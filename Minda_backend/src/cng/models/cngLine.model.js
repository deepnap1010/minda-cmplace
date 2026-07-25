import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Production-line master (managed by the plant admin). One row per line, e.g.
// "Suzuki", "Tata". A line groups the models and machines that belong to it:
//   - cng_serial_config.line ties a model to a line (NULL = shared / any line)
//   - cng_machine.line ties a machine to a line       (NULL = shared / any line)
// Selecting a line in the operator flow filters the model + machine dropdowns to
// that line's own rows plus the shared ones. Deleting a line never touches
// historical cylinders (no FKs — same convention as the rest of CNG).
export const CngLineModel = sequelize.define(
  "CngLine",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    name: { type: DataTypes.STRING(50), allowNull: false, unique: true }, // e.g. "Suzuki"
    code: { type: DataTypes.STRING(20), allowNull: true }, // optional short code
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: "cng_line", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
