import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// One row per CNG pipe. `pipe_id` is composed at Pipe Cutting as
// `Pipecutting<machine>-<model>-<serial>` e.g. Pipecutting1-60-V40958.
// `serial_number` is the auto-incrementing V-part; `model` is the litre size.
export const CngCylinderModel = sequelize.define(
  "CngCylinder",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    pipe_id: { type: DataTypes.STRING(255), allowNull: false },
    serial_number: { type: DataTypes.STRING(50), allowNull: true }, // V40958
    model: { type: DataTypes.STRING(20), allowNull: true }, // 60 | 50 (litre)
    machine: { type: DataTypes.STRING(80), allowNull: true }, // Pipe Cutting 1
    heat_no: { type: DataTypes.STRING(100), allowNull: true },
    // cut measurements (A/B/C at three points)
    length_a: { type: DataTypes.FLOAT, allowNull: true },
    length_b: { type: DataTypes.FLOAT, allowNull: true },
    length_c: { type: DataTypes.FLOAT, allowNull: true },
    thickness_a: { type: DataTypes.FLOAT, allowNull: true },
    thickness_b: { type: DataTypes.FLOAT, allowNull: true },
    thickness_c: { type: DataTypes.FLOAT, allowNull: true },
    taper: { type: DataTypes.FLOAT, allowNull: true },
    diameter: { type: DataTypes.FLOAT, allowNull: true },
    material_size: { type: DataTypes.STRING(60), allowNull: true }, // 316 X 6.5
    // production context
    line: { type: DataTypes.STRING(50), allowNull: true },
    shift: { type: DataTypes.STRING(20), allowNull: true },
    assigned_operator: { type: DataTypes.STRING(120), allowNull: true }, // optional
    // process state
    current_stage: { type: DataTypes.INTEGER, allowNull: true }, // 0-based live stage index
    status: { type: DataTypes.STRING(20), allowNull: true }, // live | pass | fail
    fail_stage: { type: DataTypes.INTEGER, allowNull: true },
    // Machine-alert roll-up for this pipe (IHF/SPG out of band during its run).
    // Powers the "alerts only" filter + badge in pipe history.
    has_alert: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    alert_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    last_alert_at: { type: DataTypes.DATE, allowNull: true },
    started_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "cng_cylinder", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
