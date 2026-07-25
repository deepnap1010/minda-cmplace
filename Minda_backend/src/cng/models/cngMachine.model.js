// Minda_backend/src/cng/models/cngMachine.model.js
import { Sequelize, DataTypes } from 'sequelize'
import { sequelize } from '../../sequelize.js'

// Machine master for the CNG stations + the cylinder each is processing now.
export const CngMachineModel = sequelize.define(
  'CngMachine',
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
    machine_id: { type: DataTypes.STRING(100), allowNull: false }, // e.g. PC-2, IHF-2
    name: { type: DataTypes.STRING(255), allowNull: true },
    // NOTE: a machine has no type of its own. man/auto — and the operator form
    // for a manual station — belong to the STAGE (cng_stage.stage_type /
    // form_fields) and every machine here inherits them. Read them with
    // stageType(stage_no) / stageFormFields(stage_no) from cng.constants.js.
    stage_name: { type: DataTypes.STRING(100), allowNull: true },
    stage_no: { type: DataTypes.INTEGER, allowNull: true },
    line: { type: DataTypes.STRING(50), allowNull: true },
    // Machine "conversion": when a machine is re-tasked to another stage, stage_no
    // is set to the target and stage_locked = true so incoming PLC telemetry can
    // NOT silently revert it (see ingestReading). home_stage_no records the native
    // stage so a conversion is reversible. Normal (unconverted) machines keep
    // stage_locked = false and follow whatever stage their telemetry reports.
    stage_locked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    home_stage_no: { type: DataTypes.INTEGER, allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: true }, // run | idle | err
    current_pipe_id: { type: DataTypes.STRING(255), allowNull: true },
    last_pipe_id: { type: DataTypes.STRING(255), allowNull: true },
    cleared_today: { type: DataTypes.INTEGER, allowNull: true },
    // TEXT + JSON get/set — the codebase pattern for JSON on SQL Server
    // (DataTypes.JSON doesn't serialize for the tedious driver).
    meta: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue('meta')
        try {
          return v ? JSON.parse(v) : null
        } catch {
          return null
        }
      },
      set(value) {
        this.setDataValue('meta', value == null ? null : JSON.stringify(value))
      },
    },
    last_seen_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'cng_machine', timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' },
)