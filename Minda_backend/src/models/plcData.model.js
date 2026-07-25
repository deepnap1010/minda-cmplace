// Minda_backend/src/models/plcData.model.js
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../sequelize.js";

export const PlcDataModel = sequelize.define(
  "PlcData",
  {
    _id: {
      type: DataTypes.UUID,
      defaultValue: Sequelize.literal("NEWID()"),
      primaryKey: true,
    },
    company_name: { type: DataTypes.STRING(255), allowNull: true },
    plant_name: { type: DataTypes.STRING(255), allowNull: true },
    line_number: { type: DataTypes.STRING(50), allowNull: true },
    device_id: { type: DataTypes.STRING(255), allowNull: true },
    timestamp: { type: DataTypes.DATE, allowNull: true },
    start_time: { type: DataTypes.DATE, allowNull: true },
    stop_time: { type: DataTypes.DATE, allowNull: true },
    status: { type: DataTypes.STRING(255), allowNull: true },
    latch_force: { type: DataTypes.INTEGER, allowNull: true },
    claw_force: { type: DataTypes.INTEGER, allowNull: true },
    safety_lever: { type: DataTypes.INTEGER, allowNull: true },
    claw_lever: { type: DataTypes.INTEGER, allowNull: true },
    stroke: { type: DataTypes.INTEGER, allowNull: true },
    production_count: { type: DataTypes.INTEGER, allowNull: true },
    model: { type: DataTypes.STRING(255), allowNull: true },
    alarm: { type: DataTypes.STRING(255), allowNull: true },
    // part_no + error_status are real indexed columns that the report aggregates
    // over the full window (filled on insert + one-time backfill). barcode_id is
    // intentionally NOT defined here: it is a COMPUTED column maintained by SQL
    // Server from extra_data, so Sequelize must never try to write it.
    part_no: { type: DataTypes.STRING(255), allowNull: true },
    error_status: { type: DataTypes.STRING(100), allowNull: true },
    // WHY TEXT AND NOT DataTypes.JSON: SQL Server has no `json` data type, so on
    // a FRESH database `sequelize.sync()` dies creating this table with
    // "Cannot find data type json" — and because dbConnection retries forever,
    // the whole backend sits in a loop. The bug never showed on the office/prod
    // DB only because those tables already existed, so sync never tried to
    // CREATE them. TEXT emits NVARCHAR(MAX) (what prod already has — the barcode_id computed column reads it with JSON_VALUE, which only works on text), and
    // the get/set pair below keeps runtime behaviour identical to what
    // DataTypes.JSON was doing on this stack: stringify on write, parse on read.
    // Same TEXT+JSON pattern as the cng models (see cngMachine.model.js).
    extra_data: {
      type: DataTypes.TEXT,
      allowNull: true,
      // Every reader of this column already tolerates BOTH shapes
      // (parseMaybeJson / parseExtraData / mapRawToPlain all typeof-check), so
      // returning the parsed object is safe; on unparsable legacy text, fall
      // back to the raw value rather than null so no reader loses data.
      get() {
        const v = this.getDataValue("extra_data");
        if (v == null) return null;
        try {
          return JSON.parse(v);
        } catch {
          return v;
        }
      },
      // String passthrough: the known writers pass OBJECTS (PlcDataModel.create
      // at plcData.service.js:305, the dashboard worker's toJsonObject payload),
      // which get stringified ONCE — but if any caller ever sends a
      // pre-stringified string, storing it as-is avoids double-encoding, which
      // would silently NULL the barcode_id computed column (JSON_VALUE over
      // extra_data) on every new row.
      set(value) {
        this.setDataValue(
          "extra_data",
          value == null ? null : typeof value === "string" ? value : JSON.stringify(value),
        );
      },
    }, // Dynamic fields - kitni bhi aaye, sab store
  },
  {
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    tableName: "plc_data",
  }
);

// Response structure: input JSON jaisa (companyname, parameters nested, etc.)
const PARAMS_MAP = {
  latch_force: "LATCH_FORCE",
  claw_force: "CLAW_FORCE",
  safety_lever: "SAFETY_LEVER",
  claw_lever: "CLAW_LEVER",
  stroke: "STROKE",
  alarm: "ALARM",
};

PlcDataModel.prototype.toJSON = function () {
  const values = { ...this.get() };
  let extra = values.extra_data || {};
  if (typeof extra === "string") {
    try {
      extra = JSON.parse(extra);
    } catch (_) {
      extra = {};
    }
  }

  const parameters = {};
  
  // Only include primitive values from extra_data (exclude nested objects)
  for (const [key, value] of Object.entries(extra)) {
    // Skip nested objects and arrays
    if (key === "product" || key === "PRODUCTION_COUNT" || key === "Barcode_details") {
      continue; // Skip these - they're handled separately
    }
    // Only include primitive values (string, number, boolean, null)
    if (value !== null && typeof value !== "object") {
      parameters[key] = value;
    }
  }
  
  // Add mapped parameters from DB columns
  for (const [dbCol, paramKey] of Object.entries(PARAMS_MAP)) {
    if (values[dbCol] !== undefined && values[dbCol] !== null) {
      parameters[paramKey] = values[dbCol];
    }
  }

  const product = values.product ?? extra.product ?? null;
  const Barcode_details = extra.Barcode_details ?? null;

  return {
    _id: values._id,
    companyname: values.company_name,
    plantname: values.plant_name,
    linenumber: values.line_number,
    device_id: values.device_id,
    timestamp: values.timestamp,
    Start_time: values.start_time,
    Stop_time: values.stop_time,
    Status: values.status,
    product,
    production_count: values.production_count ?? extra.PRODUCTION_COUNT ?? null,
    machine: values.model ? { model: values.model } : {},
    parameters,
    Barcode_details,
    stopped_duration: values.stopped_duration,
    created_at: values.created_at,
    updated_at: values.updated_at,
  };
};