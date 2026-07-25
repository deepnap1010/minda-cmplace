import { DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// High-volume IoT telemetry. BIGINT identity PK (cheap inserts, no GUID
// fragmentation on a hot insert path). `payload` keeps the raw reading shape.
export const CngMachineReadingModel = sequelize.define(
  "CngMachineReading",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true, allowNull: false },
    machine_id: { type: DataTypes.STRING(100), allowNull: false },
    pipe_id: { type: DataTypes.STRING(255), allowNull: true },
    stage_no: { type: DataTypes.INTEGER, allowNull: true },
    payload: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue("payload");
        try { return v ? JSON.parse(v) : null; } catch { return null; }
      },
      set(value) {
        this.setDataValue("payload", value == null ? null : JSON.stringify(value));
      },
    },
    // Alert flag + detail for this reading (IHF/SPG out of band). Lets machine
    // history filter/highlight the exact readings that raised an operator alert.
    has_alert: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    alerts: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue("alerts");
        try { return v ? JSON.parse(v) : null; } catch { return null; }
      },
      set(value) {
        this.setDataValue("alerts", value == null ? null : JSON.stringify(value));
      },
    },
    recorded_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "cng_machine_reading", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
