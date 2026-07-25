// ============================================================================
// FILE: Minda_backend/src/models/sapMasterData.model.js   (NEW FILE)
// ============================================================================
// Local MSSQL cache of SAP HANA master data (pulled from OData / pushed by SAP
// team). The app NEVER hits SAP directly for autosuggest — it always reads
// these tables, so dropdown/autosuggest works even when the VPN to SAP is down.
// ============================================================================
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../sequelize.js";

// ---------------------------------------------------------------------------
// ZEMPLOYE  ->  sap_employees
// ---------------------------------------------------------------------------
export const SapEmployeeModel = sequelize.define(
  "SapEmployee",
  {
    emp_code: { type: DataTypes.STRING(30), primaryKey: true }, // JPM0110004
    emp_name: { type: DataTypes.STRING(120), allowNull: false },
    company_code: { type: DataTypes.STRING(10), allowNull: true },
    source: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "PULL" }, // PULL | PUSH
    synced_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal("GETDATE()") },
  },
  // NOTE: no `indexes` here on purpose. The app's global sequelize.sync() and
  // MSSQL don't get along when creating a table + its indexes in one pass, so
  // indexes are created separately (raw, guarded) in ensureSapMasterTables().
  { timestamps: true, tableName: "sap_employees" }
);

// ---------------------------------------------------------------------------
// ZMATERIAL_MASTER  ->  sap_materials   (composite PK: material_code + plant)
// ---------------------------------------------------------------------------
export const SapMaterialModel = sequelize.define(
  "SapMaterial",
  {
    material_code: { type: DataTypes.STRING(60), primaryKey: true }, // CP-SM-SSS-D-207109
    plant: { type: DataTypes.STRING(10), primaryKey: true }, // 2001 / 2003 / 2005 ...
    material_description: { type: DataTypes.STRING(255), allowNull: true },
    material_type: { type: DataTypes.STRING(20), allowNull: true }, // ZBOP
    hsn_code: { type: DataTypes.STRING(20), allowNull: true },
    uom: { type: DataTypes.STRING(10), allowNull: true }, // NOS
    storage_location: { type: DataTypes.STRING(30), allowNull: true },
    created_on: { type: DataTypes.DATE, allowNull: true }, // parsed from /Date(ms)/
    created_by: { type: DataTypes.STRING(40), allowNull: true },
    changed_on: { type: DataTypes.DATE, allowNull: true },
    changed_by: { type: DataTypes.STRING(40), allowNull: true },
    source: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "PULL" },
    synced_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal("GETDATE()") },
  },
  { timestamps: true, tableName: "sap_materials" }
);

// ---------------------------------------------------------------------------
// ZPLANT_MASTER  ->  sap_plants
// ---------------------------------------------------------------------------
export const SapPlantModel = sequelize.define(
  "SapPlant",
  {
    plant_code: { type: DataTypes.STRING(10), primaryKey: true }, // 1001, 2005, 5004 ...
    plant_name1: { type: DataTypes.STRING(120), allowNull: true }, // JAY USHIN LIMITED
    plant_name2: { type: DataTypes.STRING(120), allowNull: true }, // GURGAON
    plant_address: { type: DataTypes.STRING(255), allowNull: true },
    pincode: { type: DataTypes.STRING(10), allowNull: true },
    search_term: { type: DataTypes.STRING(60), allowNull: true }, // JUL_GGN_OU
    source: { type: DataTypes.STRING(10), allowNull: false, defaultValue: "PULL" },
    synced_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal("GETDATE()") },
  },
  { timestamps: true, tableName: "sap_plants" }
);

// ---------------------------------------------------------------------------
// Sync run log — every pull/push attempt is recorded here so /sap-master/status
// can show "last synced 3h ago, 190k materials, source PULL".
// ---------------------------------------------------------------------------
export const SapSyncRunModel = sequelize.define(
  "SapSyncRun",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    entity: { type: DataTypes.STRING(20), allowNull: false }, // EMPLOYEE | MATERIAL | PLANT
    mode: { type: DataTypes.STRING(10), allowNull: false }, // PULL | PUSH
    status: { type: DataTypes.STRING(10), allowNull: false }, // OK | FAILED
    rows: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    message: { type: DataTypes.TEXT, allowNull: true },
  },
  { timestamps: true, tableName: "sap_sync_runs" }
);