// Minda_backend/src/cng/models/cngStage.model.js
import { Sequelize, DataTypes } from 'sequelize'
import { sequelize } from '../../sequelize.js'

// The CNG line definition — one row per stage, in process order.
//
// This used to be the hardcoded STAGES array in cng.constants.js. It is data now
// so the plant admin can add stages as the real line grows (a 6th station, a 7th…)
// without a code change.
//
// IMPORTANT — stage_no is IDENTITY *and* ORDER, and it is immutable.
// `stage_no` is denormalised into cng_cylinder.current_stage / fail_stage,
// cng_stage_record.stage_no, cng_machine.stage_no / home_stage_no,
// cng_machine_reading.stage_no, cng_defect.stage_no, and the RBAC grants
// ("/cng/live/3"). The flow also advances a pipe with `ensurePending(…, sNo + 1)`,
// i.e. it assumes the number IS the position in the line.
//
// So renumbering — inserting a stage in the middle, reordering, or deleting one —
// would silently re-point every historical record at a different operation. On a
// pressure-vessel traceability system that is data corruption, not a UI quirk.
// The service therefore only ever APPENDS (next free stage_no) and allows edits
// to the descriptive fields. Deletion is refused once a stage has any history.
export const CngStageModel = sequelize.define(
  'CngStage',
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
    // 1-based position in the line. Immutable once created — see above.
    stage_no: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    // QA gate (reserved — the current line has none, kept from the original model).
    gate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    // How EVERY machine at this stage produces its values:
    //   'man'  — operator station: the operator fills `form_fields` on Complete.
    //   'auto' — IoT/PLC station: values arrive on POST /cng/ingest as gauges.
    // Machines inherit this; they carry no type of their own.
    stage_type: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'man' },
    // The operator form for a MANUAL stage, shared by every machine here:
    //   [{ key, label, unit, min, max, dec, required }]
    // TEXT + JSON get/set — DataTypes.JSON doesn't serialise through tedious.
    form_fields: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue('form_fields')
        try {
          const parsed = v ? JSON.parse(v) : null
          return Array.isArray(parsed) ? parsed : []
        } catch {
          return []
        }
      },
      set(value) {
        this.setDataValue('form_fields', value == null ? null : JSON.stringify(value))
      },
    },
    // Which Process-view animation to draw, e.g. 'cut' | 'spin' | 'mill' | 'mark'
    // | 'neck'. Looked up in the frontend's SCENES registry
    // (components/StageAnimation.jsx). A key with no scene — or null, which is
    // what a newly created stage gets — renders the generic placeholder.
    // To give a new stage a real animation: write the scene, register it under a
    // key, then set that key here. No other code changes.
    animation_key: { type: DataTypes.STRING(40), allowNull: true },
    // Lucide icon name for the pipeline node, e.g. 'scissors' | 'rotate-cw'.
    // Unknown / null falls back to a neutral dot.
    icon_key: { type: DataTypes.STRING(40), allowNull: true },
    // Soft-off: keeps history intact where a hard delete could not. An inactive
    // stage still occupies its stage_no — numbers are never reused.
    active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'cng_stage', timestamps: true, createdAt: 'created_at', updatedAt: 'updated_at' },
)