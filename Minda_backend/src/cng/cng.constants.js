// Minda_backend/src/cng/cng.constants.js
// The CNG line definition.
//
// This file used to hold a hardcoded STAGES array. The line is now DATA
// (cng_stage), so the plant admin can append stations as the real factory grows.
//
// WHY A CACHE, NOT A QUERY
// STAGES was consumed synchronously in ~20 places (`STAGES[sNo - 1]`, mappers,
// validators, hot paths inside startStage/completeStage). Going async would have
// rippled through every one of them and put a DB round-trip on each pipe move.
// Instead the table is read once at boot into memory and re-read whenever a stage
// is created or edited, so `getStages()` stays a synchronous array read.
//
// Single-instance assumption: the cache refreshes in the process that performed
// the write. The app runs as one PM2 process (`pm2 start src/index.js --name
// minda-checklist`), so that is the same process. If this is ever scaled to a
// cluster, add a short TTL or pub/sub invalidation — otherwise a stage added on
// worker A stays invisible to worker B until restart.
import { CngStageModel } from './models/cngStage.model.js'

// The 5 stages the line shipped with. Two jobs:
//   1. seed cng_stage on first run (scripts/add-cng-stages.js), and
//   2. act as the in-memory fallback until loadStages() succeeds — the flow must
//      never see an empty line, or every pipe would look "already finished"
//      (completeStage passes a cylinder once sNo >= total).
// `animation` maps to the SCENES registry in the frontend's StageAnimation.jsx.
export const SEED_STAGES = [
  { n: 'CNG Pipe Cutting', gate: false, type: 'man', animation: 'cut', icon: 'scissors' },
  { n: 'CNG Bottom Spinning', gate: false, type: 'auto', animation: 'spin', icon: 'rotate-cw' },
  { n: 'CNG Bottom Milling', gate: false, type: 'man', animation: 'mill', icon: 'cog' },
  { n: 'CNG Cyl. Sr. No. Marking', gate: false, type: 'man', animation: 'mark', icon: 'tag' },
  { n: 'CNG Neck Spinning', gate: false, type: 'auto', animation: 'neck', icon: 'refresh-cw' },
]

// Normalise a cng_stage row into the shape the rest of the module expects. `mc`
// and `mn` are retained (always null) because a couple of legacy branches in
// cng.service.js still read them.
const fromRow = (r) => ({
  no: r.stage_no,
  n: r.name,
  gate: !!r.gate,
  type: r.stage_type === 'auto' ? 'auto' : 'man',
  fields: Array.isArray(r.form_fields) ? r.form_fields : [],
  animation: r.animation_key || null,
  icon: r.icon_key || null,
  active: r.active !== false,
  mc: null,
  mn: null,
})

const fromSeed = () =>
  SEED_STAGES.map((s, i) => ({ ...s, no: i + 1, fields: [], active: true, mc: null, mn: null }))

let _stages = fromSeed()
let _loaded = false

// Synchronous read of the cached line — the ONLY way the rest of the module
// should get at the stages.
export const getStages = () => _stages
export const getTotalStages = () => _stages.length
export const isStagesLoaded = () => _loaded

// Re-read cng_stage into memory. Called at boot and after every stage write.
// On failure the previous cache (or the seed) is kept: a transient DB blip must
// not empty the line out from under a running shift.
export const loadStages = async () => {
  try {
    const rows = await CngStageModel.findAll({ order: [['stage_no', 'ASC']] })
    if (rows.length) {
      _stages = rows.map(fromRow)
      _loaded = true
    }
    return _stages
  } catch {
    return _stages // keep whatever we had
  }
}

/* ------------------------- derived helpers ------------------------- */
// All 0-based `idx` here, matching the original signatures.
export const stageName = (idx) => _stages[idx]?.n || null
export const stageIndexByName = (name) => _stages.findIndex((s) => s.n === name)
export const isGate = (idx) => Boolean(_stages[idx]?.gate)

// A stage's man/auto type — the AUTHORITY for every machine standing at it.
// Machines inherit this and carry no type of their own, so a stage is entirely
// operator-driven or entirely PLC-driven. 1-based stage number.
export const stageType = (stageNo) => (_stages[stageNo - 1]?.type === 'auto' ? 'auto' : 'man')
export const stageIsAuto = (stageNo) => stageType(stageNo) === 'auto'

// The operator form for a manual stage (empty for an auto stage). 1-based.
export const stageFormFields = (stageNo) => {
  const s = _stages[stageNo - 1]
  if (!s || s.type === 'auto') return []
  return Array.isArray(s.fields) ? s.fields : []
}

// Stages cleared for a cylinder (for progress), from frontend-shape fields.
export const clearedCount = (c) => {
  if (c.status === 'fail') return c.failAt ?? 0
  if (c.status === 'pass') return getTotalStages()
  return c.done ?? 0
}