// Minda_backend/src/cng/models/cngSerialConfig.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// The CNG pipe-model registry (managed by the plant admin). One row per litre
// model, each with its own serial PREFIX and independent number sequence.
//   next_number is a floor: the next serial for a model =
//     max(highest existing serial for that model + 1, next_number)
//   so setting it jumps the sequence forward but never creates a duplicate.
export const CngSerialConfigModel = sequelize.define(
  "CngSerialConfig",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    model: { type: DataTypes.STRING(20), allowNull: false, unique: true }, // litre, e.g. "60"
    prefix: { type: DataTypes.STRING(10), allowNull: true }, // serial prefix, e.g. "V"
    next_number: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    // Owning production line (matches cng_line.name). NULL = shared / any line —
    // the model shows up whichever line is selected.
    line: { type: DataTypes.STRING(50), allowNull: true },
    // Accept/reject limits for the Pipe Cutting measurements, PER MODEL:
    //   { length: {min,max}, thickness: {min,max}, taper: {min,max}, diameter: {min,max} }
    //
    // Per model because the limits are physical: a 77 L cylinder is not the size of
    // a 55 L one. A single global range would have to span every model to avoid
    // false rejects, and would then catch nothing — which is worse than no limit,
    // because it looks like a check.
    //
    // length/thickness are measured at three points (A/B/C) and share one range —
    // they are three readings of the same dimension, not three dimensions.
    //
    // min and max are independently optional: {min: 6.2} alone is a valid floor
    // with no ceiling. A missing or empty object means this model is unchecked.
    //
    // TEXT + JSON get/set — DataTypes.JSON does not serialise through tedious.
    // Material sizes (raw pipe stock, e.g. "316 X 6.5") this model may be cut
    // from, PER MODEL for the same reason limits are: the stock is physical, and
    // a 77 L cylinder is not made from the same tube as a 55 L one. Stored as a
    // JSON array of strings; empty/absent means "no per-model list" and the
    // operator gets the plant-wide default set, so an unconfigured model keeps
    // working exactly as it did before this column existed.
    //
    // TEXT + JSON get/set — DataTypes.JSON does not serialise through tedious.
    material_sizes: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue('material_sizes')
        try {
          const parsed = v ? JSON.parse(v) : null
          return Array.isArray(parsed) ? parsed : []
        } catch {
          return []
        }
      },
      set(value) {
        this.setDataValue('material_sizes', value == null ? null : JSON.stringify(value))
      },
    },
    limits: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue('limits')
        try {
          const parsed = v ? JSON.parse(v) : null
          return parsed && typeof parsed === 'object' ? parsed : {}
        } catch {
          return {}
        }
      },
      set(value) {
        this.setDataValue('limits', value == null ? null : JSON.stringify(value))
      },
    },
  },
  { tableName: "cng_serial_config", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);