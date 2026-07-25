// Minda_backend/src/models/plcMachine.model.js
import { DataTypes } from "sequelize";
import { sequelize } from "../sequelize.js";

// Machine display names, keyed by the device_id the PLC agent reports.
//
// Every other table identifies a machine by that raw ID (plc_data.device_id,
// plc_products.machine_name, production_logs.machine), so reports could only
// ever show "JPM0100001". This is the one place a human-readable name lives.
//
// A table of its own rather than a column on plc_products, because machine_name
// REPEATS there — one row per part/model per machine — so a label column would
// have to be kept identical across every row of the same machine, and the day
// one row is edited and the others aren't, the same machine shows up under two
// names in the same report. One row per machine makes that impossible.
//
// device_id is the primary key: it is the identity the whole system already
// joins on, so there is no second key to keep in sync.
export const PlcMachineModel = sequelize.define(
  "PlcMachine",
  {
    device_id: { type: DataTypes.STRING(255), primaryKey: true },
    machine_label: { type: DataTypes.STRING(255), allowNull: false },
    line_number: { type: DataTypes.STRING(50), allowNull: true },
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  {
    tableName: "plc_machines",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  },
);