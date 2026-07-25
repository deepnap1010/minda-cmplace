// Minda_backend/src/cng/services/cng.service.js
import { Op } from 'sequelize'

import {
  CngCylinderModel,
  CngStageRecordModel,
  CngMachineModel,
  CngMachineReadingModel,
  CngDefectModel,
  CngSerialConfigModel,
  CngLineModel,
  CngMachineAssignmentModel,
  CngStageModel,
  CngOperatorAssignmentModel,
  CngBladeChangeModel,
  CngOperatorLineModel,
  CngSettingModel,
  CngReasonModel,
} from '../models/index.js'
import { UserModel } from '../../models/user.modal.js'
import { RoleModel } from '../../models/role.modal.js'
import { PlantModel } from '../../models/plant.modal.js'
import { CompanyModel } from '../../models/company.modal.js'
import { employeePlantFilter } from '../../utils/plantScope.js'
import { CreateNotification } from '../../services/notification.service.js'
import { sendNewNotification } from '../../socket/notification.socket.js'
import {
  getStages,
  getTotalStages,
  stageName,
  stageType,
  stageIsAuto,
  stageFormFields,
  loadStages,
} from '../cng.constants.js'
import { BadRequestError, NotFoundError } from '../../utils/errorHandler.js'
import { logger } from '../../utils/logger.js'
import { getCngWriteDisabledMessage, isCngWriteEnabled } from '../writeGuard.js'
import { isMetricStage, applyPipeMetrics } from '../pipeMetrics.js'
import { operatorStages } from '../operatorScope.js'
import { operatorLines, canSeeLine, canWriteLine, linesLabel, LINE_ALL } from '../lineScope.js'
import { isSetupError, setupMessage } from '../setupErrors.js'

/* ----------------------------- mappers ----------------------------- */
// DB row -> the shape the frontend consumes.
const mapCylinder = (r) => ({
  id: r.pipe_id,
  serialNumber: r.serial_number,
  model: r.model,
  machine: r.machine,
  heat: r.heat_no,
  lengthA: r.length_a,
  lengthB: r.length_b,
  lengthC: r.length_c,
  thicknessA: r.thickness_a,
  thicknessB: r.thickness_b,
  thicknessC: r.thickness_c,
  taper: r.taper,
  diameter: r.diameter,
  materialSize: r.material_size,
  line: r.line,
  shift: r.shift,
  assignedOperator: r.assigned_operator,
  done: r.current_stage ?? 0,
  status: r.status,
  failAt: r.fail_stage ?? null,
  hasAlert: !!r.has_alert,
  alertCount: r.alert_count ?? 0,
  lastAlertAt: r.last_alert_at ?? null,
  createdAt: r.created_at,
  completedAt: r.completed_at,
})

// A machine is "offline" if it hasn't posted a reading in this long. Real
// values persist (meta.lastValues) and are still shown; only the status flips.
// Kept in sync with the frontend card logic (src/cng/pages/CngMachines.jsx).
const OFFLINE_MS = 10 * 60 * 1000

// Effective status derived from the last reading time, so a machine that stops
// posting is reported offline everywhere (cards, summary, dashboard) without a
// background job. err always wins; a fresh machine keeps run/idle.
export const effectiveMachineStatus = (r) => {
  if (r.status === 'err') return 'err'
  const stale = !r.last_seen_at || Date.now() - new Date(r.last_seen_at).getTime() > OFFLINE_MS
  if (stale) return 'offline'
  return r.status === 'run' ? 'run' : 'idle'
}

const mapMachine = (r) => {
  const meta = r.meta || {}
  return {
    id: r.machine_id,
    name: r.name,
    // Inherited from the stage — a machine has no type of its own. Exposed here
    // so the UI can render gauges vs the operator form without a second lookup.
    type: r.stage_no != null ? stageType(r.stage_no) : 'man',
    formFields: r.stage_no != null ? stageFormFields(r.stage_no) : [],
    stage: r.stage_name,
    stageNo: r.stage_no ?? null,
    line: r.line,
    stageLocked: !!r.stage_locked, // converted / re-tasked to a non-native stage
    homeStageNo: r.home_stage_no ?? null, // native stage (revert target)
    stat: effectiveMachineStatus(r), // run | idle | err | offline (from last_seen)
    current: r.current_pipe_id || null,
    last: r.last_pipe_id || null,
    today: r.cleared_today ?? null,
    lastValues: meta.lastValues || null, // { label: [value, unit] } from the last reading
    lastSeen: r.last_seen_at || null,
    primL: meta.primL,
    primV: meta.primV,
    primU: meta.primU,
    sec: meta.sec || [],
    gauges: meta.gauges || [],
    err: meta.err,
  }
}

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

const writeDisabledResult = (extra = {}) => ({
  disabled: true,
  message: getCngWriteDisabledMessage(),
  ...extra,
})

/* --------------------------- cylinders ----------------------------- */
// Paginated + filterable list (powers History and the Live-Processing search).
// `from`/`to` (ISO) filter by cut date (created_at) for the dated pipe history.
export const listCylinders = async ({
  search = '',
  status = '',
  page = 1,
  limit = 8,
  from = '',
  to = '',
  alertsOnly = false,
}, currentUser = null) => {
  const where = {}
  // Line scope: a pipe carries the line it was cut for. Applied in SQL so paging
  // counts stay honest — post-filtering would report totals the caller can't see.
  const lineScope = await userLines(currentUser)
  if (Array.isArray(lineScope) && lineScope.length) {
    where[Op.and] = [{ [Op.or]: [{ line: { [Op.in]: lineScope } }, { line: null }] }]
  }
  const s = String(search).trim()
  if (s) {
    where[Op.or] = [
      { pipe_id: { [Op.like]: `%${s}%` } },
      { serial_number: { [Op.like]: `%${s}%` } },
      { heat_no: { [Op.like]: `%${s}%` } },
      { model: { [Op.like]: `%${s}%` } },
    ]
  }
  if (status) where.status = status
  if (alertsOnly === true || alertsOnly === 'true') where.has_alert = true
  const fromD = from ? new Date(from) : null
  const toD = to ? new Date(to) : null
  if ((fromD && !isNaN(fromD)) || (toD && !isNaN(toD))) {
    where.created_at = {}
    if (fromD && !isNaN(fromD)) where.created_at[Op.gte] = fromD
    if (toD && !isNaN(toD)) where.created_at[Op.lte] = toD
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 8, 100))
  const safePage = Math.max(1, Number(page) || 1)

  const { count, rows } = await CngCylinderModel.findAndCountAll({
    where,
    order: [['created_at', 'DESC']],
    offset: (safePage - 1) * safeLimit,
    limit: safeLimit,
  })

  const [total, live, pass, fail, alerted] = await Promise.all([
    CngCylinderModel.count(),
    CngCylinderModel.count({ where: { status: 'live' } }),
    CngCylinderModel.count({ where: { status: 'pass' } }),
    CngCylinderModel.count({ where: { status: 'fail' } }),
    CngCylinderModel.count({ where: { has_alert: true } }),
  ])

  return {
    data: rows.map(mapCylinder),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: count,
      totalPages: Math.max(1, Math.ceil(count / safeLimit)),
    },
    summary: { total, live, pass, fail, alerted },
  }
}

// One cylinder + its captured per-stage values (for the trace modal).
export const getCylinderTrace = async (pipeId) => {
  const cyl = await CngCylinderModel.findOne({ where: { pipe_id: pipeId } })
  if (!cyl) return null
  const records = await CngStageRecordModel.findAll({
    where: { pipe_id: pipeId },
    order: [['stage_no', 'ASC']],
  })
  const stageData = {}
  // What actually HAPPENED at each stage, alongside the measurements. The UI was
  // deriving a stage's state from the cylinder's overall status and current
  // stage, which can show that a pipe failed but never where or why — and the
  // rejection reason sat inside `values` under a `__reason` key the UI filters
  // out, so the one thing a rejected pipe is opened to find was the one thing
  // hidden. Sent as its own field rather than left for the caller to dig out.
  const stageMeta = {}
  for (const r of records) {
    if (r.values) stageData[r.stage_no] = r.values // {Label: [value, unit, [min,max]?]}
    stageMeta[r.stage_no] = {
      status: r.status ?? null,
      machineId: r.machine_id ?? null,
      operator: r.operator_name || r.operator_id || null,
      startedAt: r.started_at ?? null,
      completedAt: r.completed_at ?? null,
      // Only a failed stage carries one; anything else would be stale text from
      // a rejection that was later reworked.
      reason: r.status === 'fail' ? r.values?.__reason?.[0] || 'Rejected' : null,
    }
  }
  return { cylinder: mapCylinder(cyl), stageData, stageMeta }
}

/* ---------------------------- line scope ---------------------------- */
// The lines this user may see, resolved once per request. lineScope.js owns the
// rule; this is just the DB read that feeds it. Returns 'all' | string[].
// A read against a table that a migration creates must never be the reason a
// page fails. These tables are created by `npm run cng:*-setup`, so between
// deploying code and running it they do not exist — and every one of these reads
// sits on a path the floor uses. `fallback` is always the pre-feature behaviour.
// Writes are the mirror image of softRead: they must NOT swallow the failure —
// an admin who is told "saved" when nothing was stored will walk away believing
// the floor is configured. But the driver's own wording is useless to them, so
// translate it into the command that fixes it and let it fail loudly.
const guardSetup = async (fn, where) => {
  try {
    return await fn()
  } catch (e) {
    if (isSetupError(e)) throw new BadRequestError(setupMessage(e), where)
    throw e
  }
}

const softRead = async (fn, fallback) => {
  try {
    return await fn()
  } catch {
    return fallback
  }
}

export const userLines = async (user) => {
  if (!user || user.is_admin) return LINE_ALL
  const uId = user.user_id
  if (!uId) return LINE_ALL
  // Fail-soft, and this one mattered most: a super admin returns LINE_ALL above
  // without ever touching cng_operator_line, so a missing table broke the CNG
  // module for EVERYONE EXCEPT the super admin — who therefore could not see it.
  // No table means nobody is scoped, which is exactly how the module behaved
  // before line scoping existed.
  const rows = await softRead(
    () => CngOperatorLineModel.findAll({ where: { user_id: uId }, attributes: ['line'] }),
    null,
  )
  if (rows === null) return LINE_ALL
  return operatorLines(user, rows.map((r) => r.line))
}

/* ---------------------------- machines ----------------------------- */
export const listMachines = async (currentUser) => {
  const rows = await CngMachineModel.findAll({ order: [['stage_no', 'ASC']] })
  // Scope to the operator's stage(s): a single-stage operator sees only their
  // own station's machine; admins/supervisors ("all") see every machine.
  const stages = operatorStages(currentUser)
  const byStage = stages === 'all' ? rows : rows.filter((m) => stages.includes(m.stage_no))
  // …then to the line(s) the admin assigned them. Machines with no line are
  // shared kit and stay visible. Unassigned users are unaffected ('all').
  const lines = await userLines(currentUser)
  const scoped = lines === LINE_ALL ? byStage : byStage.filter((m) => canSeeLine(lines, m.line))
  const eff = (m) => effectiveMachineStatus(m)
  const summary = {
    total: scoped.length,
    running: scoped.filter((m) => eff(m) === 'run').length,
    error: scoped.filter((m) => eff(m) === 'err').length,
    idle: scoped.filter((m) => eff(m) === 'idle').length,
    offline: scoped.filter((m) => eff(m) === 'offline').length,
  }
  return { data: scoped.map(mapMachine), summary }
}

// Register (create or update) one machine. Upserts on machine_id. Accepts
// camelCase or snake_case so it's easy to call from Postman / a device.
const registerOne = async (m = {}) => {
  const machineId = m.machineId || m.machine_id
  if (!machineId) throw new BadRequestError('machineId is required', 'registerMachine()')
  const data = {
    machine_id: String(machineId),
    name: m.name ?? null,
    stage_name: m.stageName ?? m.stage_name ?? null,
    stage_no: m.stageNo ?? m.stage_no ?? null,
    line: m.line ?? null,
    status: m.status || 'idle', // run | idle | err
    current_pipe_id: m.currentPipeId ?? m.current_pipe_id ?? null,
    last_pipe_id: m.lastPipeId ?? m.last_pipe_id ?? null,
    cleared_today: m.clearedToday ?? m.cleared_today ?? null,
    meta: m.meta ?? null, // { primL, primV, primU, sec, gauges, err }
    last_seen_at: new Date(),
  }
  const existing = await CngMachineModel.findOne({ where: { machine_id: data.machine_id } })
  const row = existing ? await existing.update(data) : await CngMachineModel.create(data)
  return { row: mapMachine(row), created: !existing }
}

// Remove a machine from the registry. Its historical readings stay (no cascade);
// it just stops appearing in the machine list + station dropdowns.
export const deleteMachineService = async (machineId) => {
  if (!machineId) throw new BadRequestError('machineId is required', 'deleteMachine()')
  const count = await CngMachineModel.destroy({ where: { machine_id: String(machineId) } })
  return count > 0
}

// Admin create/edit of a machine's *registry* fields only — name, stage, line.
// Unlike registerMachines (device-oriented, resets status/meta/last_seen), this
// NEVER touches live telemetry state (status, current_pipe_id, meta, last_seen,
// cleared_today), so editing a running machine's line is safe. A brand-new
// machine starts offline (last_seen_at null) until it actually reports.
// Create or edit a machine's registry fields (name / stage / line). A machine
// carries no type and no form of its own — both are inherited from its stage
// (cng_stage.stage_type / form_fields), so moving a machine to another stage
// changes how it captures values with no extra step.
export const saveMachineService = async ({ machineId, name, stageNo, line } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ machine: null })
  const id = String(machineId ?? '').trim()
  if (!id) throw new BadRequestError('machineId is required', 'saveMachine()')
  const sNo = stageNo != null && stageNo !== '' ? Number(stageNo) : null
  if (sNo != null && (!Number.isInteger(sNo) || sNo < 1 || sNo > getTotalStages()))
    throw new BadRequestError(`Stage ${stageNo} does not exist`, 'saveMachine()')
  const s = sNo != null ? getStages()[sNo - 1] : null
  const fields = {
    name: name == null || String(name).trim() === '' ? null : String(name).trim(),
    stage_no: sNo,
    stage_name: s?.n ?? null,
    line: cleanLine(line),
  }
  const existing = await CngMachineModel.findOne({ where: { machine_id: id } })
  let row
  if (existing) {
    row = await existing.update(fields) // only the four registry fields
  } else {
    row = await CngMachineModel.create({
      machine_id: id,
      ...fields,
      status: 'idle',
      cleared_today: 0,
      last_seen_at: null, // offline until it reports real telemetry
    })
  }
  return { machine: mapMachine(row), created: !existing }
}

// Convert / re-task a machine to another stage (e.g. a Bottom-Spinning machine
// re-tasked to Neck-Spinning to clear a backlog), or revert it home. Locks the
// machine's stage so PLC telemetry can't revert it; keeps an audit trail so the
// move is reversible and analytics can attribute output across the change.
//   toStageNo   — target stage (must be an auto/machine stage).
//   reason, by  — audit metadata.
// Refuses while the machine is mid-pipe (finish/reject first). Reverting to the
// machine's home stage unlocks it (telemetry drives it again).
export const reassignMachineService = async ({ machineId, toStageNo, reason = '', by = '', spinningOnly = false } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ machine: null })
  const id = String(machineId ?? '').trim()
  if (!id) throw new BadRequestError('machineId is required', 'reassignMachine()')
  const to = Number(toStageNo)
  if (!Number.isInteger(to) || to < 1 || to > getTotalStages())
    throw new BadRequestError(`Target stage ${toStageNo} is out of range`, 'reassignMachine()')
  // Any stage is a valid target: stages no longer own a man/auto identity, the
  // machine does. A manual machine can be re-tasked to Bottom Milling exactly as
  // a PLC spinner can be re-tasked to Neck Spinning.
  const machine = await CngMachineModel.findOne({ where: { machine_id: id } })
  if (!machine) throw new NotFoundError(`Machine "${id}" not found`, 'reassignMachine()')
  // Operator-initiated switch: only allowed between the auto (spinning) stations,
  // so an operator can't quietly move a machine off to an unrelated stage.
  if (spinningOnly && !stageIsAuto(machine.stage_no))
    throw new BadRequestError(
      `Only spinning machines can be switched here.`,
      'switchOperation()',
    )
  if (machine.current_pipe_id)
    throw new BadRequestError(
      `Machine ${id} is processing ${machine.current_pipe_id} — finish or reject it before converting.`,
      'reassignMachine()',
    )

  const from = machine.stage_no ?? null
  if (from === to) return { machine: mapMachine(machine), unchanged: true }
  const now = new Date()
  // remember the native stage so we know where "home" is
  if (machine.home_stage_no == null) machine.home_stage_no = from
  const revertingHome = machine.home_stage_no != null && to === machine.home_stage_no

  machine.stage_no = to
  machine.stage_name = stageName(to - 1)
  // At home again → unlock (telemetry-driven). Elsewhere → lock so pings can't revert.
  machine.stage_locked = !revertingHome
  machine.current_pipe_id = null // stale pointer from the old stage
  await machine.save()

  // audit: close the machine's previous open assignment, open a new one
  await CngMachineAssignmentModel.update(
    { ended_at: now },
    { where: { machine_id: id, ended_at: null } },
  )
  await CngMachineAssignmentModel.create({
    machine_id: id,
    from_stage_no: from,
    to_stage_no: to,
    line: machine.line ?? null,
    reason: reason ? String(reason).slice(0, 255) : null,
    by_user: by ? String(by).slice(0, 120) : null,
    started_at: now,
    ended_at: null,
  })

  return { machine: mapMachine(machine), from, to, revertedHome: revertingHome }
}

// Body can be a single object, an array, or { machines: [...] }.
export const registerMachines = async (body) => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({ data: [], created: 0, updated: 0 })
  }

  const list = Array.isArray(body) ? body : Array.isArray(body?.machines) ? body.machines : [body]
  const out = []
  let createdCount = 0
  for (const m of list) {
    const { row, created } = await registerOne(m)
    if (created) createdCount += 1
    out.push(row)
  }
  return { data: out, created: createdCount, updated: out.length - createdCount }
}

/* ---------------------------- dashboard ---------------------------- */
export const getDashboard = async (currentUser = null) => {
  const today = startOfToday()

  // Line scope: a scoped operator's dashboard must agree with the stations and
  // machine lists they can actually reach, or the KPIs describe someone else's
  // floor. Pipes carry their line; machines carry theirs; null = shared.
  const lineScope = await userLines(currentUser)
  const scoped = Array.isArray(lineScope) && lineScope.length
  const pipeLine = scoped ? { [Op.or]: [{ line: { [Op.in]: lineScope } }, { line: null }] } : null
  const withLine = (where) => (pipeLine ? { ...where, [Op.and]: [pipeLine] } : where)
  // Defects have no line column of their own — scope them through their pipe.
  let defectWhere = { occurred_at: { [Op.gte]: today } }
  if (scoped) {
    const scopedPipes = await CngCylinderModel.findAll({
      where: withLine({}),
      attributes: ['pipe_id'],
      limit: 5000,
    })
    defectWhere = {
      ...defectWhere,
      pipe_id: { [Op.in]: scopedPipes.map((c) => c.pipe_id) },
    }
  }

  const freshSince = new Date(Date.now() - OFFLINE_MS)
  const [inProcess, clearedToday, rejectedToday, machinesTotal, machinesOnlineCount] = await Promise.all([
    CngCylinderModel.count({ where: withLine({ status: 'live' }) }),
    CngCylinderModel.count({ where: withLine({ status: 'pass', completed_at: { [Op.gte]: today } }) }),
    CngDefectModel.count({ where: defectWhere }),
    CngMachineModel.count({ where: withLine({}) }),
    // online = posted a reading within the offline window AND not in error
    CngMachineModel.count({
      where: withLine({ last_seen_at: { [Op.gte]: freshSince }, status: { [Op.ne]: 'err' } }),
    }),
  ])

  // Stage occupancy — cylinders currently on the line, by stage.
  const liveCyls = await CngCylinderModel.findAll({
    where: withLine({ status: { [Op.in]: ['live', 'fail'] } }),
    order: [['current_stage', 'ASC']],
    limit: 8,
  })
  const occupancy = liveCyls.map((c) => [
    c.current_stage ?? 0,
    stageName(c.current_stage ?? 0),
    c.serial_number || c.pipe_id,
    c.status === 'fail' ? 'fail' : 'live',
    c.pipe_id, // [4] full Pipe ID for deep-linking to Live Processing
  ])

  // Recent activity — last few completed/failed stage records.
  const recent = await CngStageRecordModel.findAll({
    where: { status: { [Op.in]: ['done', 'fail'] } },
    order: [['completed_at', 'DESC']],
    limit: 6,
  })
  const feed = recent.map((r) => [
    (r.pipe_id || '').split('-').pop(),
    r.status === 'fail' ? 'rejected' : 'cleared',
    r.stage_name || stageName(r.stage_no - 1),
    r.status === 'fail' ? 'fail' : 'pass',
    relativeTime(r.completed_at),
    r.pipe_id || '', // [5] full Pipe ID for deep-linking to Live Processing
  ])

  return {
    kpis: {
      clearedToday,
      inProcess,
      rejectedToday,
      machinesOnline: `${machinesOnlineCount} / ${machinesTotal}`,
    },
    occupancy,
    feed,
  }
}

/* ----------------------------- defects ----------------------------- */
export const listDefects = async () => {
  const rows = await CngDefectModel.findAll({ order: [['occurred_at', 'DESC']], limit: 100 })
  return rows.map((d) => [
    d.pipe_id,
    d.stage_name,
    d.machine_id,
    d.captured,
    d.spec,
    d.batch,
    relativeTime(d.occurred_at, true),
  ])
}

/* --------------------------- ingestion ----------------------------- */
// Machines POST telemetry here. Auth (x-api-key) is enforced by the
// requireCngApiKey middleware before this runs.
// OCR/PLC payloads lie in predictable ways: a Keyence screen misread arrives as
// the literal string "NULL" (or "null", "N/A", "----", "ERROR"). `if (pipeId)`
// only stops real null/'' — a junk STRING is truthy, and one such payload gave
// production a cylinder named NULL that sat oldest in a stage queue and blocked
// FIFO for every real pipe behind it. Garbage must die at the door: this
// normalises the id and returns null for anything that cannot be a pipe.
// The machine READING is still stored either way — telemetry is never lost,
// only the ghost cylinder/stage-record/defect creation is refused.
const JUNK_PIPE_IDS = new Set(['null', 'undefined', 'none', 'nan', 'na', 'n/a', 'error', '-', '--', '----', '—'])
// SPG4 turned out to send pipeId:"NULL" on EVERY 5-second payload, not on the
// odd misread — an unthrottled warn would print ~17k lines a day and bury every
// other log. One line per machine per 5 minutes keeps the evidence without the
// noise; the readings table itself remains the complete record.
const _badPipeWarnAt = new Map()
const warnBadPipeId = (machineId, raw) => {
  const now = Date.now()
  const last = _badPipeWarnAt.get(machineId) || 0
  if (now - last < 5 * 60 * 1000) return
  _badPipeWarnAt.set(machineId, now)
  logger.warn(`[cng ingest] machine ${machineId} sent unusable pipeId ${JSON.stringify(raw)} — reading stored, pipe binding refused (repeats suppressed 5 min)`)
}

/* ------------------------ machine alert -> bell -------------------------- */
// When a machine reports out-of-band readings during an active run, the people
// responsible should not have to be standing at that station to find out.
//
// WHO GETS IT — by existing semantics, not by magic role names:
//   is_admin (super admin) · is_plant_admin (plant head) · any role holding the
//   '/cng/live' grant (that grant already MEANS "all stations" — a supervisor).
//   A stage-scoped operator (/cng/live/N) is at the machine; the bell adds nothing.
//
// THROTTLED, or it is spam: SPG4 streams every 5 seconds, so a persistent
// condition would mint thousands of notifications. One notification per
// (machine + alert set) per 30 minutes; a NEW alert on the same machine is a
// different set and fires immediately. In-memory is fine — single PM2 process,
// same assumption the stage cache already makes.
//
// FIRE-AND-FORGET: ingestion must never fail because the bell hiccuped.
const ALERT_NOTIFY_COOLDOWN_MS = 30 * 60 * 1000
const _alertNotifiedAt = new Map()
const notifyMachineAlert = async ({ machineId, machineName, stageNo, pipeId, alerts }) => {
  try {
    const sig = `${machineId}|${[...alerts].sort().join('|')}`
    const nowMs = Date.now()
    if (nowMs - (_alertNotifiedAt.get(sig) || 0) < ALERT_NOTIFY_COOLDOWN_MS) return
    _alertNotifiedAt.set(sig, nowMs)

    const [users, roles] = await Promise.all([
      UserModel.findAll({ attributes: ['_id', 'is_admin', 'is_plant_admin', 'role'] }),
      RoleModel.findAll({ attributes: ['_id', 'permissions'] }),
    ])
    const supervisorRoles = new Set(
      roles
        .filter((r) => (Array.isArray(r.permissions) ? r.permissions : []).includes('/cng/live'))
        .map((r) => String(r._id)),
    )
    const receivers = users.filter(
      (u) => u.is_admin || u.is_plant_admin || (u.role && supervisorRoles.has(String(u.role))),
    )
    if (!receivers.length) return

    const title = `⚠ ${machineName || machineId} — machine alert`
    const description =
      `${alerts.join('; ')}` +
      (pipeId ? ` · Pipe ${pipeId}` : '') +
      (stageNo != null ? ` · Stage ${stageNo}` : '')
    for (const u of receivers) {
      const n = await CreateNotification({
        title,
        description,
        reciverId: u._id,
        senderId: null,
        type: 'machine_alert',
      })
      sendNewNotification(n) // header bell refetches live
    }
  } catch (e) {
    logger.warn(`machine-alert notify failed (ingest unaffected): ${e?.message || e}`)
  }
}

const cleanIngestPipeId = (v) => {
  if (v == null) return null
  const t = String(v).trim()
  if (!t) return null
  if (JUNK_PIPE_IDS.has(t.toLowerCase())) return null
  // Every real Pipe ID this line mints looks like <slug>-<model>-<serial>:
  // has a dash, has a digit, and is longer than any OCR burp. Loose on purpose —
  // reject only what cannot possibly be a pipe, not what merely looks unusual.
  if (t.length < 6) return null
  if (!/\d/.test(t)) return null
  return t
}

export const ingestReading = async ({
  machineId,
  machineName,
  pipeId,
  stageNo,
  stageName: stageNameIn,
  values,
  recordedAt,
}) => {
  if (!machineId) throw new BadRequestError('machineId is required', 'ingestReading()')
  // Normalise ONCE, up front — every later `if (pipeId ...)` then inherits the
  // guard, including the cylinder findOrCreate and the stage-record/defect writes.
  const rawPipeId = pipeId
  pipeId = cleanIngestPipeId(pipeId)
  if (rawPipeId != null && String(rawPipeId).trim() !== '' && !pipeId) {
    warnBadPipeId(machineId, rawPipeId)
  }

  if (!isCngWriteEnabled()) {
    const data = values && typeof values === 'object' && !Array.isArray(values) ? values : {}
    return writeDisabledResult({
      machineId,
      machineName: machineName || null,
      stageNo: stageNo != null && stageNo !== '' ? Number(stageNo) : null,
      pipeId: pipeId || null,
      values: data,
      recordedAt: recordedAt ? new Date(recordedAt) : null,
    })
  }

  const now = new Date()
  const ts = recordedAt ? new Date(recordedAt) : now
  const sNo = stageNo != null && stageNo !== '' ? Number(stageNo) : null
  // dynamic readings — accept whatever the PLC sends, store it verbatim
  const data = values && typeof values === 'object' && !Array.isArray(values) ? values : {}
  const hasData = Object.keys(data).length > 0

  // 2) Store the raw reading (time-series). Alert flags are set in step 4b — and
  //    ONLY when a pipe is actually being processed at this stage. Idle/between-pipe
  //    readings are stored but never flagged as alerts.
  const reading = await CngMachineReadingModel.create({
    machine_id: machineId,
    pipe_id: pipeId || null,
    stage_no: sNo,
    payload: data,
    has_alert: false,
    alerts: null,
    recorded_at: ts,
  })

  // A stage the line doesn't have is a device misconfiguration, not an instruction.
  // Previously any number was written straight to machine.stage_no, so a PLC typo
  // ("stageNo": 99) parked the machine at a stage that doesn't exist and it
  // vanished from every dropdown — silently, with no error and no log.
  const sNoValid = sNo != null && Number.isInteger(sNo) && sNo >= 1 && sNo <= getTotalStages()
  if (sNo != null && !sNoValid) {
    logger.warn(
      `CNG ingest: machine ${machineId} reported stage ${sNo}, which is not on the line (1..${getTotalStages()}). Keeping its configured stage.`,
    )
  }

  // 3) Upsert the machine row + keep it current so the dashboards show it live.
  //    Nothing to type here — man/auto belongs to the stage the machine reports.
  const [machine, created] = await CngMachineModel.findOrCreate({
    where: { machine_id: machineId },
    defaults: {
      machine_id: machineId,
      name: machineName || null,
      status: 'run',
      // Only trust the device's stage when it names a real one.
      stage_no: sNoValid ? sNo : null,
    },
  })
  // findOrCreate's second element is the ONLY reliable "was it created" signal —
  // instance.isNewRecord is already false by the time it returns, because the row
  // has been saved. A pre-existing machine with no stage yet counts as unplaced.
  const isUnplaced = created || machine.stage_no == null
  machine.status = 'run'
  machine.last_seen_at = now
  if (machineName) machine.name = machineName
  if (machine.home_stage_no == null && sNoValid) machine.home_stage_no = sNo

  // WHO OWNS PLACEMENT: the admin, not the device.
  //
  // A PLC's stageNo is a static value in its own config — it reports the same
  // number forever. The registry (Manage machines) is what the plant actually
  // operates from. This used to be `if (sNo != null && !stage_locked)
  // machine.stage_no = sNo`, so a device silently overrode the admin: place IHF-2
  // at Bottom Spinning, and the next ping saying "5" moved it to Neck Spinning.
  //
  // That got worse once type moved onto the stage: a machine dragged from an auto
  // stage to a manual one starts reporting type 'man', so the operator is shown a
  // form while the PLC is streaming, and LiveReadings hides its gauges.
  //
  // So: the device's stage only places a machine NOBODY has placed yet (a fresh
  // self-registration). Once it has a stage, only an admin moves it. Mismatches
  // are logged, never applied — the reading row still records what the device said.
  if (isUnplaced && sNoValid) {
    machine.stage_no = sNo
  } else if (sNoValid && machine.stage_no !== sNo && !machine.stage_locked) {
    logger.warn(
      `CNG ingest: machine ${machineId} reports stage ${sNo} but is configured at stage ${machine.stage_no}. Keeping the configured stage — fix the device config or move it in Manage machines.`,
    )
  }

  const effStage = machine.stage_no ?? (sNoValid ? sNo : null)
  // Name follows the stage the machine is ACTUALLY at, never the one it claims.
  const stageLabel = effStage != null ? stageName(effStage - 1) : machine.stage_name
  if (stageLabel) machine.stage_name = stageLabel
  void stageNameIn // the device's label is advisory only; the line owns stage names
  if (pipeId) machine.current_pipe_id = pipeId
  // Expose the latest dynamic readings to the UI (mapMachine -> lastValues).
  // An empty ping just refreshes "last seen" and keeps the previous readings.
  if (hasData) machine.meta = { ...(machine.meta || {}), lastValues: data }
  await machine.save()

  // The stage this reading actually belongs to. For a converted (locked) machine
  // the device keeps posting its native stageNo, but it physically runs its new
  // stage — so attribute telemetry to the machine's effective stage.
  // Attribute telemetry to where the machine ACTUALLY stands (the registry), not
  // to whatever the device claims — same reason as the placement rule above.
  const effStageNo = machine.stage_no ?? (sNoValid ? sNo : null)

  // 4a) Derived per-pipe metrics + operator alerts for the machine stages
  //     (Bottom Spinning / Neck Spinning): fold this reading into the pipe
  //     currently being worked on THIS machine (its in-progress stage record).
  //     The raw reading already went to machine history above; this is the pipe
  //     side. Best-effort — ingestion never fails on it.
  let pipeMetrics = null
  if (hasData && effStageNo != null && isMetricStage(effStageNo)) {
    try {
      pipeMetrics = await applyPipeMetrics(effStageNo, data, ts, machineId)
    } catch {
      /* non-fatal: raw telemetry is already stored */
    }
  }

  // 4b) Alerts fire ONLY while a pipe is being processed here. `pipeMetrics` is
  //     non-null only when applyPipeMetrics found an in-progress pipe at this
  //     stage, so `pipeMetrics.alerts` are exactly the out-of-band readings during
  //     an active run — idle readings produce none. Flag the reading + roll the
  //     alert up onto the cylinder for the history views.
  const readingAlerts = pipeMetrics?.alerts || []
  const alertPipeId = pipeMetrics?.pipeId || pipeId || null
  if (readingAlerts.length > 0) {
    try {
      reading.has_alert = true
      reading.alerts = readingAlerts
      if (!reading.pipe_id && alertPipeId) reading.pipe_id = alertPipeId
      await reading.save()
      if (alertPipeId) {
        const cyl = await CngCylinderModel.findOne({ where: { pipe_id: alertPipeId } })
        if (cyl) {
          cyl.has_alert = true
          cyl.alert_count = (cyl.alert_count || 0) + readingAlerts.length
          cyl.last_alert_at = ts
          await cyl.save()
        }
      }
      // Push it to the people responsible (throttled inside; never blocks ingest).
      notifyMachineAlert({
        machineId,
        machineName: machine?.name || machineName || null,
        stageNo: effStageNo ?? machine?.stage_no ?? sNo,
        pipeId: alertPipeId,
        alerts: readingAlerts,
      })
    } catch {
      /* non-fatal: the raw reading is already stored */
    }
  }

  // 4) If a Pipe ID + stage came in, keep the stage record live + the cylinder
  //    pointer current (best-effort; ingestion never fails the request on this).
  //    Uses the machine's effective stage so a converted machine points the pipe
  //    at the stage it actually runs, not the native stage it still reports.
  if (pipeId && effStageNo != null) {
    try {
      // Ensure the cylinder exists (it's born at Pipe Cutting; auto-create if a
      // reading arrives for a Pipe ID we haven't seen) and point it at this stage.
      const [cyl, cylCreated] = await CngCylinderModel.findOrCreate({
        where: { pipe_id: pipeId },
        defaults: {
          pipe_id: pipeId,
          serial_number: String(pipeId).split('-').pop(),
          current_stage: effStageNo - 1,
          status: 'live',
          started_at: now,
        },
      })
      if (!cylCreated && cyl.status !== 'pass' && cyl.status !== 'fail') {
        cyl.current_stage = effStageNo - 1
        cyl.status = 'live'
        await cyl.save()
      }

      const [rec] = await CngStageRecordModel.findOrCreate({
        where: { pipe_id: pipeId, stage_no: effStageNo },
        defaults: {
          pipe_id: pipeId,
          cylinder_id: cyl._id,
          stage_no: effStageNo,
          stage_name: stageName(effStageNo - 1),
          is_gate: !!getStages()[effStageNo - 1]?.gate,
          status: 'live',
          started_at: now,
          values: values || {},
        },
      })
      // Telemetry must NOT reset a status the operator flow owns. Once the
      // operator has started (in-progress), parked (paused), or finished (done)
      // this stage, a live PLC reading only enriches the recorded values — it
      // never rewinds the lifecycle. This was the cause of the "a started pipe
      // jumps straight back to Start" bug at the spinning stages (2 / 5), where
      // the machine streams the same pipeId every few seconds: each ping flipped
      // 'in-progress' -> 'live', so (a) the station queue stopped seeing the pipe
      // as in-progress and re-offered it as the head, and (b) applyPipeMetrics —
      // which keys on status:'in-progress' — could no longer find the record to
      // accumulate IHF/SPG metrics or raise alerts. Only a record still in a
      // telemetry-owned state ('pending' or a freshly auto-created one) is
      // nudged to 'live'.
      // Only a record still in a TELEMETRY-owned state may be moved to 'live'.
      // Stated as a whitelist, not a blacklist: 'fail' was the one the blacklist
      // missed, and a missed status here silently rewrites history. A pipe
      // rejected at a PLC stage keeps streaming for a few seconds afterwards, and
      // the next ping used to flip its record 'fail' -> 'live' — the rejection
      // vanished from the stage record while the cylinder stayed failed, so the
      // audit trail and the pipe disagreed about what happened.
      const TELEMETRY_OWNED = new Set(['pending', 'live'])
      if (TELEMETRY_OWNED.has(rec.status)) rec.status = 'live'
      rec.values = { ...(rec.values || {}), ...(values || {}) }
      await rec.save()
    } catch {
      /* non-fatal: telemetry is still stored */
    }
  }

  return {
    id: String(reading.id),
    machineId,
    machineName: machine.name || null,
    stageNo: sNo,
    pipeId: pipeId || pipeMetrics?.pipeId || null,
    values: data,
    alerts: pipeMetrics?.alerts || [],
    recordedAt: ts,
  }
}

/* ------------------------- operator flow --------------------------- */
// The interactive Live-Processing flow (operator starts a pipe at Pipe
// Cutting; it then advances stage-by-stage). Session-authenticated — these
// are the UI counterpart of the machine x-api-key ingest.


const numOrNull = (v) => {
  const n = parseFloat(v)
  return isNaN(n) ? null : n
}

// Serial series: the numeric part of the Pipe ID (V40958 …), independent per model.
const SERIAL_BASE = 40000 // series starts at <prefix>40001 when a model is empty
const normModel = (model) => String(model ?? '').replace(/[^0-9]/g, '')
const cleanPrefix = (p) => String(p ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
// A line name -> trimmed string, or null for "shared / any line".
const cleanLine = (l) => {
  const v = String(l ?? '').trim()
  return v ? v.slice(0, 50) : null
}

// ---- operator-form schema (manual stages) ---------------------------------

// Normalise the admin-defined operator form for a manual machine.
// In:  [{ key?, label, unit?, min?, max?, dec?, required? }]
// Out: the same, sanitised — label required, key slugged from the label when
// absent and de-duped, numeric bounds coerced, max 20 fields.
// `key` is what lands in the stage record's `values`, so it must be stable:
// once a field has a key we keep it, or historical readings stop lining up.
const cleanFormFields = (fields) => {
  if (!Array.isArray(fields)) return []
  const out = []
  const seen = new Set()
  for (const f of fields.slice(0, 20)) {
    const label = String(f?.label ?? '').trim().slice(0, 60)
    if (!label) continue // a field with no label is not a field
    let key = String(f?.key ?? '').trim().replace(/[^A-Za-z0-9_]/g, '')
    if (!key) key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    if (!key) continue
    key = key.slice(0, 40)
    let uniq = key
    let n = 2
    while (seen.has(uniq)) uniq = `${key}_${n++}`
    seen.add(uniq)
    const min = numOrNull(f?.min)
    const max = numOrNull(f?.max)
    out.push({
      key: uniq,
      label,
      unit: String(f?.unit ?? '').trim().slice(0, 16),
      // keep min/max sane: an inverted range would reject every entry
      min: min != null && max != null ? Math.min(min, max) : min,
      max: min != null && max != null ? Math.max(min, max) : max,
      dec: Math.max(0, Math.min(4, Math.floor(Number(f?.dec) || 0))),
      required: !!f?.required,
    })
  }
  return out
}

// Built-in default models — seeded into cng_serial_config on first use and used
// as a prefix fallback for any legacy model not yet in the registry.
const DEFAULT_MODELS = [
  { model: '60', prefix: 'V' },
  { model: '55', prefix: 'TK' },
  { model: '65', prefix: 'C' },
]
const DEFAULT_PREFIX = Object.fromEntries(DEFAULT_MODELS.map((m) => [m.model, m.prefix]))

const serialFromNum = (n, prefix) => `${prefix}${n}`

// The model registry rows — exactly what the plant admin has defined. No
// auto-seeding: an empty registry stays empty (models are managed via the panel).
// The model registry powers the cut form's Model dropdown, so this read must
// survive `material_sizes` not being added yet. That column arrives via an
// ALTER TABLE (add-material-sizes-column.js) rather than a table create, and a
// missing COLUMN fails the whole SELECT — which would have emptied the Model
// dropdown and made cutting impossible. Retry without it; every model then falls
// back to the plant-wide material sizes, exactly as before the column existed.
const MODEL_COLS_WITHOUT_SIZES = ['_id', 'model', 'prefix', 'next_number', 'line', 'limits']

const loadModels = async () => {
  try {
    return await CngSerialConfigModel.findAll({ order: [['created_at', 'ASC']] })
  } catch {
    return CngSerialConfigModel.findAll({
      attributes: MODEL_COLS_WITHOUT_SIZES,
      order: [['created_at', 'ASC']],
    })
  }
}

// Prefix for a model — from its registry row, else the built-in default, else 'V'.
// A registry row WINS even when its prefix is blank: '' is a deliberate "this
// model has no prefix" (plain numeric serials), not "unset". Falling through to
// the defaults on '' would silently stamp 'V' on it — and collide with model 60.
// The defaults only apply to models that aren't in the registry at all.
const prefixForModel = async (model) => {
  const m = normModel(model)
  const row = await CngSerialConfigModel.findOne({ where: { model: m }, attributes: ['prefix'] })
  if (row) return row.prefix || ''
  return DEFAULT_PREFIX[m] || 'V'
}

// Smallest whole number >= base that isn't already used (pure — collision skip).
const nextFreeFrom = (base, usedSet) => {
  let n = Math.max(1, Math.floor(base))
  while (usedSet.has(n)) n++
  return n
}

// Next serial NUMBER for a model. If the plant admin has set a next-serial value
// (next_number > 0) it is AUTHORITATIVE: the sequence starts exactly there — even
// below older serials of the model — and only advances over numbers already used
// so it can never duplicate an existing serial. With nothing set, it derives from
// the highest existing serial + 1. Independent per model.
const resolveNextSerial = async (model) => {
  const m = normModel(model)
  const [row, rows] = await Promise.all([
    CngSerialConfigModel.findOne({ where: { model: m } }),
    CngCylinderModel.findAll({ attributes: ['serial_number'], where: m ? { model: m } : {} }),
  ])
  const used = new Set()
  let maxUsed = SERIAL_BASE
  for (const r of rows) {
    const mm = /(\d+)/.exec(r.serial_number || '')
    if (mm) {
      const n = parseInt(mm[1], 10)
      used.add(n)
      if (n > maxUsed) maxUsed = n
    }
  }
  const floor = row ? Number(row.next_number) || 0 : 0
  const base = floor > 0 ? floor : maxUsed + 1
  return nextFreeFrom(base, used)
}
// Machine number -> "Pipecutting1" (the static prefix). Falls back to 1.
const machineSlug = (machine) =>
  `Pipecutting${(String(machine || '').match(/(\d+)/) || [])[1] || '1'}`
// Compose the dynamic Pipe ID: Pipecutting1-60-V40958
const composePipeId = (machine, model, serial) =>
  `${machineSlug(machine)}-${String(model || '').trim() || 'NA'}-${serial}`

// The next serial to preview in the form for a model (its own sequence + prefix).
export const getNextSerial = async (model) => {
  const [n, prefix] = await Promise.all([resolveNextSerial(model), prefixForModel(model)])
  return { number: n, serialNumber: serialFromNum(n, prefix) }
}

// The full model registry for the admin UI: each model's prefix, current next
// serial, and owning line (null = shared / any line).
export const getSerialConfigService = async () => {
  const rows = await loadModels()
  const out = []
  for (const row of rows) {
    const n = await resolveNextSerial(row.model)
    // Registry row wins — '' means "no prefix" (see prefixForModel), so never
    // fall back to DEFAULT_PREFIX here or the admin panel would show a phantom 'V'.
    const prefix = row.prefix || ''
    out.push({
      model: row.model,
      prefix,
      nextNumber: n,
      nextSerial: serialFromNum(n, prefix),
      line: row.line ?? null,
      // Drives the cut form's live guard-rails. The server re-checks on submit —
      // this is for the operator's benefit, not the rule.
      limits: row.limits || {},
      // What the cut form should offer for this model…
      materialSizes: materialSizesFor(row),
      // …and what is actually stored, so the admin panel can tell "using the
      // plant default" apart from "explicitly set to the same values".
      ownMaterialSizes: row.material_sizes || [],
    })
  }
  return out
}

// Create or update a model: set its litre, serial prefix, next-serial floor, and
// owning line. The prefix is OPTIONAL — blank means plain numeric serials. When
// one IS given it must be unique across models (else two models' serials could
// collide). `line` is optional — pass undefined to leave it unchanged, an
// empty string / null to mark the model shared across all lines.
// Normalise a limits payload to { field: {min,max} } with numeric-or-null bounds.
// Anything unparsable is dropped rather than stored: a bound that can't be
// compared would silently never fire, which looks like a working check.
const LIMIT_FIELDS = ['length', 'thickness', 'taper', 'diameter']
const cleanLimits = (v) => {
  if (!v || typeof v !== 'object') return {}
  const out = {}
  for (const f of LIMIT_FIELDS) {
    const r = v[f]
    if (!r || typeof r !== 'object') continue
    const num = (x) => {
      if (x == null || String(x).trim() === '') return null
      const n = Number(x)
      return Number.isFinite(n) ? n : null
    }
    const min = num(r.min)
    const max = num(r.max)
    if (min == null && max == null) continue
    // An inverted range can never pass — refuse it rather than store a trap that
    // rejects every pipe of this model.
    if (min != null && max != null && min > max)
      throw new BadRequestError(`${f}: minimum ${min} is above maximum ${max}`, 'upsertModel()')
    out[f] = {}
    if (min != null) out[f].min = min
    if (max != null) out[f].max = max
  }
  return out
}

// The plant-wide fallback set, used when a model has no list of its own. Lives
// here (not only in the frontend) so the submit-time guard and the dropdown can
// never disagree about what is allowed.
export const DEFAULT_MATERIAL_SIZES = [
  '316 X 6.5',
  '317 X 7.0',
  '356 X 7.3',
  '232 X 5.4',
  '267 X 6.0',
  '267 X 8.3',
]

// Normalise a material-size payload to a clean, de-duplicated string array.
// Blank entries are dropped rather than stored: a blank option in the operator's
// dropdown is a pipe with no recorded stock, which is worse than no option.
const cleanMaterialSizes = (list) => {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const v = String(raw ?? '').trim().replace(/\s+/g, ' ')
    if (!v) continue
    if (v.length > 60)
      throw new BadRequestError(`Material size "${v}" is too long (60 characters max).`, 'upsertModel()')
    const k = v.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(v)
  }
  return out
}

// What the operator may actually pick for a model: its own list when set,
// otherwise the plant-wide default.
export const materialSizesFor = (row) => {
  const own = Array.isArray(row?.material_sizes) ? row.material_sizes : []
  return own.length ? own : DEFAULT_MATERIAL_SIZES
}

export const upsertModelService = async (model, prefix, nextNumber, line, limits, materialSizes) => {
  const m = normModel(model)
  if (!m) throw new BadRequestError('A numeric model (litre) is required', 'upsertModel()')
  // Prefix is OPTIONAL: '' = plain numeric serials for this model.
  const pfx = cleanPrefix(prefix)
  // Uniqueness only applies to a real prefix — two blank-prefix models must not
  // be treated as clashing with each other.
  if (pfx) {
    const clash = await CngSerialConfigModel.findOne({ where: { prefix: pfx, model: { [Op.ne]: m } } })
    if (clash) throw new BadRequestError(`Prefix "${pfx}" is already used by model ${clash.model}`, 'upsertModel()')
  }
  const num = Math.max(0, Math.floor(Number(nextNumber) || 0))
  const lineGiven = line !== undefined
  const ln = lineGiven ? cleanLine(line) : null
  const limitsGiven = limits !== undefined
  const lm = limitsGiven ? cleanLimits(limits) : {}
  const sizesGiven = materialSizes !== undefined
  const ms = sizesGiven ? cleanMaterialSizes(materialSizes) : []
  const [row, created] = await CngSerialConfigModel.findOrCreate({
    where: { model: m },
    defaults: {
      model: m,
      prefix: pfx,
      next_number: num,
      line: ln,
      limits: limitsGiven ? lm : {},
      material_sizes: sizesGiven ? ms : [],
    },
  })
  if (!created) {
    row.prefix = pfx
    if (num) row.next_number = num // only raise the floor when a number is given
    if (lineGiven) row.line = ln // only touch the line when the caller sent one
    if (limitsGiven) row.limits = lm // only touch limits when the caller sent them
    if (sizesGiven) row.material_sizes = ms // same: only when the caller sent them
    await row.save()
  }
  const n = await resolveNextSerial(m)
  return {
    model: m,
    prefix: pfx,
    nextNumber: n,
    nextSerial: serialFromNum(n, pfx),
    line: row.line ?? null,
    limits: row.limits || {},
    materialSizes: materialSizesFor(row),
    ownMaterialSizes: row.material_sizes || [],
  }
}

// Remove a model from the registry (it no longer appears in the cut form).
export const deleteModelService = async (model) => {
  const count = await CngSerialConfigModel.destroy({ where: { model: normModel(model) } })
  return count > 0
}

/* ------------------------- line registry --------------------------- */
// The production-line master (Suzuki, Tata, …). Managed by the plant admin; it
// drives the "Select line" dropdown and, in turn, filters the model + machine
// lists for each line. A model/machine with line = NULL is shared across lines.

// All lines for the admin UI + the operator "Select line" dropdown, scoped to
// the lines the admin assigned this user (everyone sees all until assigned).
export const listLinesService = async (currentUser) => {
  const rows = await CngLineModel.findAll({ order: [['created_at', 'ASC']] })
  const scope = await userLines(currentUser)
  const scoped = scope === LINE_ALL ? rows : rows.filter((r) => canWriteLine(scope, r.name))
  return scoped.map((r) => ({ name: r.name, code: r.code ?? null, active: !!r.active }))
}

// Add or rename/update a line. Keyed on name (unique). `active` toggles whether
// it shows in the operator dropdown without deleting it.
export const upsertLineService = async (name, code, active) => {
  const nm = cleanLine(name)
  if (!nm) throw new BadRequestError('A line name is required', 'upsertLine()')
  const cd = code == null || String(code).trim() === '' ? null : String(code).trim().slice(0, 20)
  const act = active === undefined ? true : !!(active === true || active === 'true')
  const [row, created] = await CngLineModel.findOrCreate({
    where: { name: nm },
    defaults: { name: nm, code: cd, active: act },
  })
  if (!created) {
    row.code = cd
    row.active = act
    await row.save()
  }
  return { name: row.name, code: row.code ?? null, active: !!row.active }
}

// Remove a line. Historical cylinders keep their free-text `line` string (no
// FKs / no cascade) — same behaviour as deleting a model. Models/machines that
// pointed at this line are left as-is (they simply reference a line that's gone;
// clear or reassign them from their own panels if desired).
export const deleteLineService = async (name) => {
  const count = await CngLineModel.destroy({ where: { name: cleanLine(name) } })
  return count > 0
}

// FIFO ordering key = the numeric part of the serial (V40007 -> 40007). A pipe
// cut earlier has a lower key, so it is always ahead in every station's queue.
const fifoKey = (c) => {
  const m = /(\d+)/.exec(c.serial_number || '')
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER
}

// The pipes resting at a stage, in FIFO order, each with its stage-record status
// and its CLAIM (the machine that has reserved it, if any).
//
// One query for the cylinders + one for their records — this is also what killed
// the N+1 that getStageQueue used to run (a findOne per pipe, on a polled endpoint).
const queueAt = async (stageNo, { line = '', model = '', lineScope = LINE_ALL } = {}) => {
  const where = { status: 'live', current_stage: stageNo - 1 }
  const md = model != null && String(model).trim() !== '' ? String(model).trim() : null
  const ln = line != null && String(line).trim() !== '' ? String(line).trim() : null
  if (md) where.model = md
  // Line conditions are AND-ed so they can stack: the operator's SELECTOR (`ln`,
  // a view choice) narrows within the operator's SCOPE (`lineScope`, an access
  // boundary). Both admit null-line pipes, which are shared and run anywhere.
  // Applied in SQL rather than after the fetch — post-filtering behind LIMIT 300
  // would let another line's pipes eat the window and hide this operator's work.
  const conds = []
  if (ln) conds.push({ [Op.or]: [{ line: ln }, { line: null }] })
  if (Array.isArray(lineScope) && lineScope.length)
    conds.push({ [Op.or]: [{ line: { [Op.in]: lineScope } }, { line: null }] })
  if (conds.length) where[Op.and] = conds
  const cyls = await CngCylinderModel.findAll({ where, limit: 300 })
  if (!cyls.length) return []
  cyls.sort((a, b) => fifoKey(a) - fifoKey(b))
  const ids = cyls.map((c) => c.pipe_id)
  const recs = await CngStageRecordModel.findAll({
    where: { stage_no: stageNo, pipe_id: { [Op.in]: ids } },
  })
  const byPipe = new Map(recs.map((r) => [r.pipe_id, r]))
  return cyls.map((c) => {
    const r = byPipe.get(c.pipe_id)
    return {
      cyl: c,
      pipeId: c.pipe_id,
      rec: r || null,
      status: r?.status || 'pending',
      claim: r?.machine_id || null, // set on claim, or on start
    }
  })
}

// The pipe a given machine may start next at a stage — its own FIFO head.
//
// Two rules, in order:
//   1. If the machine has CLAIMED pipes, its head is the earliest of those. This
//      is how a converted machine takes a slice of another station's backlog:
//      claim from #7, and #7..#10 are yours while the native machine keeps #1..#6.
//   2. Otherwise its head is the earliest UNCLAIMED pipe.
//
// In-progress pipes are skipped. That is the fix for the bug that made machine
// conversion pointless: stageHead() used to sort over `current_stage`, which does
// not advance until a pipe COMPLETES, so the pipe machine A was actively running
// stayed "the head" and machine B could never start anything. The UI offered the
// next pipe (it skipped in-progress) and the server rejected it — the two
// disagreed about what the head was, and the second machine was dead weight.
// A pipe that is in-progress or PAUSED is not up for grabs. Paused matters as
// much as in-progress here: a paused pipe still rests at this stage, so if it
// stayed eligible it would go straight back to being the head and the operator
// could never move past it — which is the whole point of pausing.
const NOT_AVAILABLE = ['in-progress', 'paused']
// `sel` carries { line, model } AND may carry lineScope — the head must be
// computed over exactly the slice of the queue the caller can see. Scoping the
// queue but not the head was a deadlock: a Line-1 operator's queue showed their
// pipe as next, the head was computed globally and came back a Line-2 pipe, and
// Start was refused naming a pipe they cannot see and can never clear. Lines are
// physically separate flows, so FIFO belongs WITHIN a line anyway.
const machineHead = async (stageNo, machineId, sel = {}) => {
  const q = await queueAt(stageNo, sel)
  const free = q.filter((p) => !NOT_AVAILABLE.includes(p.status))
  if (!free.length) return null
  if (machineId) {
    const mine = free.filter((p) => p.claim === machineId)
    if (mine.length) return mine[0].pipeId
  }
  const unclaimed = free.filter((p) => !p.claim)
  return unclaimed.length ? unclaimed[0].pipeId : null
}

// Which machine the operator is starting on at this stage.
//  - a specific machineId (from the station's Machine selector) is validated
//    against the machines registered at that stage and used as-is;
//  - otherwise, if exactly one machine runs the stage, it is auto-selected;
//  - zero registered machines → null (legacy: fall back to a per-stage lock);
//  - two+ machines with no choice → ambiguous: caller must let the operator pick
//    (strict), or we take the first (non-strict, e.g. internal bypass).
// Which machine the operator is starting on at this stage.
//  - a specific machineId (from the station's Machine selector) is validated
//    against the machines registered at that stage and used as-is;
//  - otherwise, if exactly one machine runs the stage, it is auto-selected;
//  - zero registered machines → null (bare station: legacy per-stage lock);
//  - two+ machines with no choice → ambiguous: caller must let the operator pick
//    (strict), or we take the first (non-strict, e.g. internal bypass).
//
// Resolved purely from the REGISTRY — man/auto plays no part here. The previous
// version short-circuited to null when the STAGE was 'man', which meant a second
// Pipe Cutting machine could be registered but never bound to a stage record.
// A manual machine now binds exactly like a PLC one; the only difference is
// where its values come from (operator form vs /cng/ingest).
const resolveStageMachine = async (sNo, requested, { strict = true } = {}) => {
  const machines = await CngMachineModel.findAll({ where: { stage_no: sNo }, attributes: ['machine_id'] })
  const ids = machines.map((m) => m.machine_id)
  const req = requested != null ? String(requested).trim() : ''
  if (req) {
    if (ids.length && !ids.includes(req))
      throw new BadRequestError(`Machine "${req}" is not assigned to stage ${sNo}.`, 'startStage()')
    return req
  }
  if (ids.length === 1) return ids[0]
  if (ids.length === 0) return null
  if (strict)
    throw new BadRequestError(
      `More than one machine runs this stage — pick which one you're starting on.`,
      'startStage()',
    )
  return ids[0]
}

// Machine is now actively working this pipe (operator started the stage). When a
// specific machineId is resolved (incl. after a conversion that put 2 machines on
// one stage), we bind THAT machine; otherwise we fall back to the legacy paths.
// No stage-type gate: a manual machine binds like any other. With no machine
// registered at the stage, machineId is null and this is a no-op — which is the
// old "bare manual station" behaviour, preserved.
const machineStart = async (stageNo, pipeId, values, now, machineId = null) => {
  const s = getStages()[stageNo - 1]
  if (!s) return
  if (machineId) {
    // Bind the exact machine the operator started on (does not disturb others at
    // the stage — enables concurrent machines after a conversion). Status /
    // last_seen stay telemetry-driven, exactly like the dynamic path below.
    void now
    await CngMachineModel.update(
      { current_pipe_id: pipeId, last_pipe_id: pipeId, stage_name: s.n },
      { where: { machine_id: machineId } },
    )
    return
  }
  if (s.mc) {
    // Configured machine code (legacy) — upsert that specific machine row.
    const [m] = await CngMachineModel.findOrCreate({
      where: { machine_id: s.mc },
      defaults: { machine_id: s.mc, name: s.mn, stage_name: s.n, stage_no: stageNo, status: 'run' },
    })
    m.name = m.name || s.mn
    m.stage_name = s.n
    m.stage_no = stageNo
    m.status = 'run'
    m.current_pipe_id = pipeId
    m.last_pipe_id = pipeId
    m.last_seen_at = now
    if (values && Object.keys(values).length) m.meta = { ...(m.meta || {}), lastValues: values }
    await m.save()
    return
  }
  // No hardcoded code: machines self-register via PLC telemetry (/cng/ingest).
  // Link whatever machine already reports for this stage to the pipe. If none has
  // reported yet, this updates 0 rows — we never create a machine with a null id.
  await CngMachineModel.update(
    { current_pipe_id: pipeId, last_pipe_id: pipeId, stage_name: s.n },
    { where: { stage_no: stageNo } },
  )
}

// Machine finished with this pipe (stage completed or rejected) -> free it up.
// When a specific machineId is known (the one the pipe was started on), free that
// exact machine and bump its cleared-count. No stage-type gate — a manual machine
// clears exactly like a PLC one. No machine bound → no-op.
const machineDone = async (stageNo, pipeId, values, now, machineId = null) => {
  const s = getStages()[stageNo - 1]
  if (!s) return
  if (machineId) {
    void now
    const m = await CngMachineModel.findOne({ where: { machine_id: machineId } })
    if (m) {
      // Free the machine + count throughput. Status/last_seen stay telemetry-driven
      // (don't mask a stale machine as fresh just because a pipe was completed).
      m.stage_name = s.n
      m.current_pipe_id = null
      m.last_pipe_id = pipeId
      m.cleared_today = (m.cleared_today || 0) + 1
      if (values && Object.keys(values).length) m.meta = { ...(m.meta || {}), lastValues: values }
      await m.save()
    }
    return
  }
  if (s.mc) {
    const [m] = await CngMachineModel.findOrCreate({
      where: { machine_id: s.mc },
      defaults: { machine_id: s.mc, name: s.mn, stage_name: s.n, stage_no: stageNo, status: 'idle' },
    })
    m.name = m.name || s.mn
    m.stage_name = s.n
    m.stage_no = stageNo
    m.status = 'idle'
    m.current_pipe_id = null
    m.last_pipe_id = pipeId
    m.last_seen_at = now
    m.cleared_today = (m.cleared_today || 0) + 1
    if (values && Object.keys(values).length) m.meta = { ...(m.meta || {}), lastValues: values }
    await m.save()
    return
  }
  // Dynamic machines: just clear the pipe from whatever machine was working it
  // here (status stays telemetry-driven). Never create a null-id row.
  await CngMachineModel.update(
    { current_pipe_id: null, last_pipe_id: pipeId },
    { where: { stage_no: stageNo, current_pipe_id: pipeId } },
  )
}

// Ensure a pipe has an incoming ('pending') record at a stage.
const ensurePending = async (pipeId, cylId, stageNo, now) => {
  const s = getStages()[stageNo - 1]
  void now
  await CngStageRecordModel.findOrCreate({
    where: { pipe_id: pipeId, stage_no: stageNo },
    defaults: {
      pipe_id: pipeId,
      cylinder_id: cylId,
      stage_no: stageNo,
      stage_name: s?.n,
      is_gate: !!s?.gate,
      status: 'pending',
      started_at: null,
      values: {},
    },
  })
}

// Pipe Cutting entry: the operator fills the cut form and submits. The Pipe ID
// is composed automatically as Pipecutting<machine>-<model>-V<serial>. The pipe
// enters the line at Pipe Cutting (in-progress) with all the cut measurements.
// `assignedOperator` is optional.
// `operatorId` is the LOGGED-IN user's id (users.user_id), stamped by the
// controller from the session — never from the request body, which would let
// any client claim to be anyone. body.assignedOperator stays what it always
// was: a free-text display name.
export const cuttingEntry = async (body = {}, operatorId = '', currentUser = null) => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({
      pipeId: null,
      serialNumber: null,
      model: body?.model ?? null,
      nextStage: null,
      cylinder: null,
    })
  }

  const model = (body.model != null && String(body.model).trim()) || null
  if (!model) throw new BadRequestError('Model is required', 'cuttingEntry()')

  // The model must be one this line is allowed to cut. The console filters the
  // dropdown by line, but that is not the boundary: a stale selection (switch the
  // line and the old model stayed selected, invisibly, in a blank dropdown) or a
  // direct POST both arrive here. Without this, a model-60 pipe could be cut on a
  // line model 60 isn't configured for, burning that model's serial sequence — and
  // line/model scoping would be advisory rather than real.
  //
  // A model with no line is shared and runs anywhere. A request with no line is
  // unscoped and skips the check — the existing behaviour for callers that don't
  // send one.
  const cutLine = body.line != null && String(body.line).trim() !== '' ? String(body.line).trim() : null

  // Line scope is an ACCESS boundary, so it is enforced on the write, not just
  // hidden in the dropdown. A scoped operator may only cut onto a line they were
  // assigned; note canWriteLine() refuses a BLANK line for them too, otherwise
  // "send no line" would be the hole that creates unscoped pipes. Unassigned
  // users and admins resolve to 'all' and are unaffected.
  const lineScope = await userLines(currentUser)
  if (lineScope !== LINE_ALL && !canWriteLine(lineScope, cutLine)) {
    throw new BadRequestError(
      cutLine
        ? `You are assigned to ${linesLabel(lineScope)} — you cannot cut a pipe onto ${cutLine}.`
        : `Pick a line before cutting — you are assigned to ${linesLabel(lineScope)}.`,
      'cuttingEntry()',
    )
  }


  // Material size is validated on SUBMIT, not just filtered in the dropdown —
  // otherwise the admin's list is decoration and any client can post any string
  // into a field the quality record depends on. Blank stays allowed (the field is
  // optional today); a value that IS sent must be one the model permits.
  if (body.materialSize != null && String(body.materialSize).trim() !== '') {
    const msRow = await CngSerialConfigModel.findOne({ where: { model: normModel(model) } })
    const allowed = materialSizesFor(msRow)
    const given = String(body.materialSize).trim().replace(/\s+/g, ' ')
    const hit = allowed.find((a) => a.toLowerCase() === given.toLowerCase())
    if (!hit)
      throw new BadRequestError(
        `Material size "${given}" is not set up for model ${model}. Allowed: ${allowed.join(', ')}.`,
        'cuttingEntry()',
      )
    // Store the admin's spelling, not the caller's — one canonical form on the
    // record, so reports don't split "316 X 6.5" from "316 x 6.5".
    body.materialSize = hit
  }
  if (cutLine) {
    const cfgRow = await CngSerialConfigModel.findOne({ where: { model: normModel(model) } })
    if (cfgRow?.line && String(cfgRow.line) !== cutLine)
      throw new BadRequestError(
        `Model ${model} is set up for line ${cfgRow.line}, not ${cutLine}. Pick a model for this line, or move it in Serial No.`,
        'cuttingEntry()',
      )
  }

  // Reject an out-of-spec pipe BEFORE it exists: this runs ahead of
  // resolveNextSerial, so a rejected cut burns no serial number and creates no
  // cylinder row. Serials are a per-model sequence used for traceability — a gap
  // in them is a question somebody has to answer later.
  //
  // Limits are per model (cng_serial_config.limits) because they're physical: a
  // 77 L cylinder is not a 55 L one. A model with no limits set is unchecked and
  // passes, so this can be rolled out one model at a time.
  //
  // Length and thickness are measured at three points that share one range —
  // three readings of the same dimension, not three dimensions. Every violation
  // is reported at once, so the operator fixes the pipe in one pass instead of
  // discovering the next problem after each retry.
  const lim = await limitsForModel(model)
  const bad = [
    checkRange('Length A', body.lengthA, lim.length, 'mm'),
    checkRange('Length B', body.lengthB, lim.length, 'mm'),
    checkRange('Length C', body.lengthC, lim.length, 'mm'),
    checkRange('Thickness A', body.thicknessA, lim.thickness, 'mm'),
    checkRange('Thickness B', body.thicknessB, lim.thickness, 'mm'),
    checkRange('Thickness C', body.thicknessC, lim.thickness, 'mm'),
    checkRange('Taper', body.taper, lim.taper),
    checkRange('Diameter', body.diameter, lim.diameter, 'mm'),
  ].filter(Boolean)
  if (bad.length)
    throw new BadRequestError(
      `Outside the limits set for model ${model}: ${bad.join('; ')}.`,
      'cuttingEntry()',
    )

  const now = new Date()
  const serialNum = await resolveNextSerial(model) // per-model sequence + admin floor
  const serial = serialFromNum(serialNum, await prefixForModel(model)) // prefix from the registry
  const machine = body.machine ? String(body.machine).trim() : 'Pipe Cutting 1'
  const id = composePipeId(machine, model, serial)

  const meas = {
    length_a: numOrNull(body.lengthA),
    length_b: numOrNull(body.lengthB),
    length_c: numOrNull(body.lengthC),
    thickness_a: numOrNull(body.thicknessA),
    thickness_b: numOrNull(body.thicknessB),
    thickness_c: numOrNull(body.thicknessC),
    taper: numOrNull(body.taper),
    diameter: numOrNull(body.diameter),
  }
  // cut measurements also shown on the Pipe Cutting stage record (for the trace)
  const dimsValues = {}
  const L = [meas.length_a, meas.length_b, meas.length_c].filter((v) => v != null)
  const T = [meas.thickness_a, meas.thickness_b, meas.thickness_c].filter((v) => v != null)
  if (L.length) dimsValues['Length A/B/C'] = [L.join(' / '), 'mm']
  if (T.length) dimsValues['Thickness A/B/C'] = [T.join(' / '), 'mm']
  if (meas.taper != null) dimsValues['Taper'] = [String(meas.taper), '']
  if (meas.diameter != null) dimsValues['Diameter'] = [String(meas.diameter), 'mm']
  if (body.materialSize) dimsValues['Material Size'] = [String(body.materialSize), '']

  const cyl = await CngCylinderModel.create({
    pipe_id: id,
    serial_number: serial,
    model,
    machine,
    heat_no: body.heat || body.heatNo || null,
    ...meas,
    material_size: body.materialSize || null,
    line: body.line || null,
    shift: body.shift || null,
    assigned_operator:
      (body.assignedOperator != null && String(body.assignedOperator).trim()) || null,
    current_stage: 1, // cut complete on submit -> waiting at the next station
    status: 'live',
    started_at: now,
  })
  // The cut is done at submit -> record stage-1 complete (with the measurements)…
  await CngStageRecordModel.create({
    pipe_id: id,
    cylinder_id: cyl._id,
    stage_no: 1,
    stage_name: stageName(0),
    is_gate: false,
    status: 'done',
    started_at: now,
    completed_at: now,
    // who actually cut it — the session identity, joinable against
    // cng_operator_assignment.user_id and users.user_id
    operator_id: operatorId || null,
    values: dimsValues,
  })
  // …and queue the pipe straight into the next station (Bottom Spinning).
  await ensurePending(id, cyl._id, 2, now)
  return {
    pipeId: id,
    serialNumber: serial,
    model,
    nextStage: stageName(1),
    cylinder: mapCylinder(cyl),
  }
}

// Operator at a station enters the Pipe ID and starts work (stage in-progress).
// One pipe at a time + strict FIFO: only the earliest-cut pipe waiting here may
// start, and not while another pipe is already in progress at this station.
export const startStage = async ({ pipeId, stageNo, bypass = false, pick = false, line = '', model = '', machineId = '', operatorId = '' } = {}, currentUser = null) => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({ pipeId: pipeId || null, stageNo: Number(stageNo) || null })
  }

  if (!pipeId) throw new BadRequestError('pipeId is required', 'startStage()')
  const cyl = await CngCylinderModel.findOne({ where: { pipe_id: pipeId } })
  if (!cyl) throw new NotFoundError(`Pipe "${pipeId}" not found`, 'startStage()')
  const sNo = Number(stageNo)
  // Line scope, checked against the PIPE's own line (cyl.line) rather than the
  // request's `line`, which is only a view selector the caller controls. A pipe
  // with no line is shared and may be worked by anyone.
  const lineScope = await userLines(currentUser)
  if (lineScope !== LINE_ALL && !canSeeLine(lineScope, cyl.line))
    throw new BadRequestError(
      `${pipeId} is on line ${cyl.line} — you are assigned to ${linesLabel(lineScope)}.`,
      'startStage()',
    )
  if (cyl.status !== 'live')
    throw new BadRequestError(`Pipe is ${cyl.status} — not in process`, 'startStage()')
  if ((cyl.current_stage ?? 0) !== sNo - 1)
    throw new BadRequestError(`Pipe ${pipeId} is not waiting at stage ${sNo}`, 'startStage()')
  // Which physical machine is this pipe being started on (auto-picks the single
  // machine at the stage; requires a choice only when a conversion put 2+ there).
  const boundMachine = await resolveStageMachine(sNo, machineId, { strict: !bypass })
  if (!bypass) {
    // One pipe per machine: block only if THIS machine is already running a pipe.
    // (A stage with two converted machines can run two pipes concurrently.) With
    // no bound machine (manual / unregistered stage) this is a per-stage lock.
    const busyWhere = { stage_no: sNo, status: 'in-progress', pipe_id: { [Op.ne]: pipeId } }
    if (boundMachine) busyWhere.machine_id = boundMachine
    const busy = await CngStageRecordModel.findOne({ where: busyWhere })
    if (busy)
      throw new BadRequestError(
        boundMachine
          ? `Machine ${boundMachine} is busy with ${busy.pipe_id} — finish it first.`
          : `Another pipe (${busy.pipe_id}) is in progress here — finish it first.`,
        'startStage()',
      )
    // Resuming is a distinct action, with its own timestamp in the pause log.
    // Without this, Start on a paused pipe would fall through to the ordering
    // check and be refused with a message about queue order, which is not the
    // reason and would send the operator hunting for a problem that isn't there.
    const paused = await CngStageRecordModel.findOne({
      where: { pipe_id: pipeId, stage_no: sNo, status: 'paused' },
      attributes: ['machine_id'],
    })
    if (paused)
      throw new BadRequestError(
        `${pipeId} is paused at this station — resume it instead of starting it again.`,
        'startStage()',
      )
    // A pipe another machine has claimed is not ours to take — say so plainly
    // rather than letting the FIFO message below blame the ordering.
    const claimed = await CngStageRecordModel.findOne({
      where: { pipe_id: pipeId, stage_no: sNo, status: 'pending' },
      attributes: ['machine_id'],
    })
    if (claimed?.machine_id && boundMachine && claimed.machine_id !== boundMachine)
      throw new BadRequestError(
        `${pipeId} is claimed by machine ${claimed.machine_id} — pick from your own queue.`,
        'startStage()',
      )
    // The picked pipe itself must not already be running here — a pipe is in
    // progress on only one machine at a time. The FIFO block below used to catch
    // this implicitly (machineHead skips in-progress pipes); an explicit
    // out-of-order start (`pick`) skips FIFO, so guard it directly. Harmless in
    // FIFO mode too, where it simply never fires.
    const already = await CngStageRecordModel.findOne({
      where: { pipe_id: pipeId, stage_no: sNo, status: 'in-progress' },
      attributes: ['machine_id'],
    })
    if (already)
      throw new BadRequestError(`${pipeId} is already being worked here.`, 'startStage()')
    // FIFO within this machine's own share of the queue: its claimed pipes if it
    // has any, else the unclaimed ones. Two machines at a stage now advance
    // concurrently, each taking the next pipe it is entitled to.
    //
    // `pick` is an explicit operator override from the Serial picker — "start
    // THIS specific pipe now." It skips ONLY the ordering rule; every other guard
    // above still applies (pipe live + waiting here, machine free, not paused,
    // not claimed by another machine, not already running), and no other pipe in
    // the queue is touched or reordered. A hand-scanned pipe that isn't the head
    // still follows FIFO — the override rides on a deliberate Serial selection.
    if (!pick) {
      const head = await machineHead(sNo, boundMachine, { line, model, lineScope })
      if (!head)
        throw new BadRequestError(
          `Nothing here is available for this machine — every waiting pipe is claimed by another machine.`,
          'startStage()',
        )
      if (head !== pipeId)
        throw new BadRequestError(
          `Work pipes in order — ${head} is ahead of ${pipeId} in this machine's queue.`,
          'startStage()',
        )
    }
  }
  const now = new Date()
  const s = getStages()[sNo - 1]
  const [rec] = await CngStageRecordModel.findOrCreate({
    where: { pipe_id: pipeId, stage_no: sNo },
    defaults: {
      pipe_id: pipeId,
      cylinder_id: cyl._id,
      stage_no: sNo,
      stage_name: s?.n,
      is_gate: !!s?.gate,
      status: 'in-progress',
      started_at: now,
      machine_id: boundMachine || null,
      operator_id: operatorId || null,
      values: {},
    },
  })
  rec.status = 'in-progress'
  rec.started_at = rec.started_at || now
  rec.machine_id = boundMachine || null // record which machine ran this pipe here
  // The person who pressed Start owns this run. Stamped from the session, so it
  // holds even when they're covering a machine assigned to someone else — which
  // is exactly when "who did it" matters most.
  if (operatorId) rec.operator_id = operatorId
  await rec.save()
  await machineStart(sNo, pipeId, {}, now, boundMachine)
  return mapCylinder(cyl)
}

// Operator marks the current stage complete -> hand off to the next stage,
// or pass the whole cylinder if this was the last stage.
export const completeStage = async ({ pipeId, stageNo, values = {}, bypass = false, line = '', model = '', operatorId = '' } = {}, currentUser = null) => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({ pipeId: pipeId || null, stageNo: Number(stageNo) || null, values })
  }

  if (!pipeId) throw new BadRequestError('pipeId is required', 'completeStage()')
  const cyl = await CngCylinderModel.findOne({ where: { pipe_id: pipeId } })
  if (!cyl) throw new NotFoundError(`Pipe "${pipeId}" not found`, 'completeStage()')
  const sNo = Number(stageNo)
  // Line scope, against the PIPE's own line — same rule as startStage. Also feeds
  // the ordering check below, which must see the caller's slice of the queue.
  const lineScope = await userLines(currentUser)
  if (lineScope !== LINE_ALL && !canSeeLine(lineScope, cyl.line))
    throw new BadRequestError(
      `${pipeId} is on line ${cyl.line} — you are assigned to ${linesLabel(lineScope)}.`,
      'completeStage()',
    )
  if ((cyl.current_stage ?? 0) !== sNo - 1)
    throw new BadRequestError(`Pipe ${pipeId} is not at stage ${sNo}`, 'completeStage()')

  // The stage's own min/max, enforced. These were configured in Manage stages and
  // then ignored by everything: the console drew a red border and submitted the
  // value anyway (`outOfRange` was computed and never checked), and this function
  // never looked at them. An operator saw a guard-rail that didn't guard.
  //
  // Matched by LABEL because that is what the console sends —
  // `values[f.label] = [raw, unit]` — the same { label: [value, unit] } shape PLC
  // readings use, so both render identically downstream. A field whose label the
  // admin has since renamed simply won't be found, and won't be checked: refusing
  // work over a rename would be worse than the gap.
  //
  // bypass is a deliberate escape hatch for admin correction and stays exempt.
  if (!bypass) {
    const outOfRange = stageFormFields(sNo)
      .map((f) => {
        const v = values?.[f.label]
        const raw = Array.isArray(v) ? v[0] : v
        return checkRange(f.label, raw, { min: f.min, max: f.max }, f.unit)
      })
      .filter(Boolean)
    if (outOfRange.length)
      throw new BadRequestError(
        `Outside the limits set for this stage: ${outOfRange.join('; ')}.`,
        'completeStage()',
      )
  }

  // FIFO: only the head may be finished. With a line/model selection that's the
  // head of the (line, model) lane; otherwise the global earliest-cut pipe. The
  // pipe always flows on to the next station's queue — no downstream wait.
  if (!bypass) {
    // Completing is bound to the machine that STARTED the pipe (the stage record
    // holds it), so the order check runs against that machine's own queue. Using a
    // stage-wide head here would let one machine's in-progress pipe block the
    // other's completion — the same class of bug that made conversion useless.
    const own = await CngStageRecordModel.findOne({
      where: { pipe_id: pipeId, stage_no: sNo },
      attributes: ['machine_id', 'status'],
    })
    if (own?.status === 'paused')
      throw new BadRequestError(
        `${pipeId} is paused — resume it before completing, so the record shows when work actually restarted.`,
        'completeStage()',
      )
    // An in-progress pipe is already this machine's to finish; only guard the
    // ordering when it hasn't been started (Complete without Start).
    if (own?.status !== 'in-progress') {
      const head = await machineHead(sNo, own?.machine_id || null, { line, model, lineScope })
      if (head && head !== pipeId)
        throw new BadRequestError(
          `Finish pipes in order — ${head} is ahead of ${pipeId} in this machine's queue.`,
          'completeStage()',
        )
    }
  }
  const now = new Date()
  const s = getStages()[sNo - 1]
  const [rec] = await CngStageRecordModel.findOrCreate({
    where: { pipe_id: pipeId, stage_no: sNo },
    defaults: {
      pipe_id: pipeId,
      cylinder_id: cyl._id,
      stage_no: sNo,
      stage_name: s?.n,
      is_gate: !!s?.gate,
      status: 'done',
      started_at: now,
      values,
    },
  })
  rec.status = 'done'
  rec.completed_at = now
  // Start already stamped the owner; this covers the manual-stage flow where an
  // operator completes directly. Never overwrites — the starter keeps the run.
  if (operatorId && !rec.operator_id) rec.operator_id = operatorId
  rec.values = { ...(rec.values || {}), ...values }
  await rec.save()
  // Free + attribute to the exact machine the pipe was started on (falls back to
  // the stage's synthetic code for legacy records with no bound machine).
  const doneMachine = rec.machine_id || null
  // Record the completion values against the machine that actually ran the pipe.
  // For a MANUAL machine these operator-typed values are the only reading that
  // station will ever produce, so this is how manual data reaches the history /
  // gauges. For an AUTO machine it's a completion marker alongside its own
  // /cng/ingest stream. Skipped entirely when no machine is bound (bare station).
  if (doneMachine)
    await CngMachineReadingModel.create({
      machine_id: doneMachine,
      pipe_id: pipeId,
      stage_no: sNo,
      payload: values || {},
      recorded_at: now,
    })
  await machineDone(sNo, pipeId, values, now, doneMachine)

  if (sNo >= getTotalStages()) {
    cyl.status = 'pass'
    cyl.current_stage = getTotalStages()
    cyl.completed_at = now
    await cyl.save()
  } else {
    cyl.current_stage = sNo // now waiting at stage sNo + 1
    await cyl.save()
    await ensurePending(pipeId, cyl._id, sNo + 1, now)
  }
  return mapCylinder(cyl)
}

// Operator rejects the pipe at a stage with a reason -> cylinder halted (fail).
export const rejectStage = async ({ pipeId, stageNo, reason = '' } = {}) => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({ pipeId: pipeId || null, stageNo: Number(stageNo) || null, reason })
  }

  if (!pipeId) throw new BadRequestError('pipeId is required', 'rejectStage()')
  const cyl = await CngCylinderModel.findOne({ where: { pipe_id: pipeId } })
  if (!cyl) throw new NotFoundError(`Pipe "${pipeId}" not found`, 'rejectStage()')
  const sNo = Number(stageNo)
  const now = new Date()
  const s = getStages()[sNo - 1]
  const [rec] = await CngStageRecordModel.findOrCreate({
    where: { pipe_id: pipeId, stage_no: sNo },
    defaults: {
      pipe_id: pipeId,
      cylinder_id: cyl._id,
      stage_no: sNo,
      stage_name: s?.n,
      is_gate: !!s?.gate,
      status: 'fail',
      started_at: now,
      values: {},
    },
  })
  const failMachine = rec.machine_id || null
  rec.status = 'fail'
  rec.completed_at = now
  rec.values = { ...(rec.values || {}), __reason: [String(reason || 'Rejected'), ''] }
  await rec.save()
  cyl.status = 'fail'
  cyl.fail_stage = sNo - 1
  await cyl.save()
  await machineDone(sNo, pipeId, {}, now, failMachine)
  await CngDefectModel.create({
    pipe_id: pipeId,
    stage_name: s?.n,
    machine_id: failMachine || s?.mc,
    captured: String(reason || 'Rejected'),
    spec: 'Operator rejection',
    batch: cyl.heat_no,
    occurred_at: now,
  })
  return mapCylinder(cyl)
}

// The pipes currently sitting at a given stage (that station's work queue), in
// strict FIFO order — earliest-cut first. `seq` is the 1-based queue position;
// seq === 1 is the head (the only pipe the operator may start/advance next).
// Pipes that have PASSED this stage — the station's own recently-cleared list.
// Unlike RecentlyCut (every pipe, every stage, mixed) this is scoped to ONE
// stage's `done` records, newest first, and carries the derived values captured
// AT THIS STAGE (IHF Peak, SPG Chuck, averages — the __ accumulator keys are
// stripped, same as the queue). Clicking a row in the UI shows exactly what the
// pipe recorded here. Default 5, matching the operator's "last few" mental model.
export const getStageHistory = async (stageNo, { limit = 5 } = {}) => {
  const sNo = Number(stageNo)
  const n = Math.min(Math.max(Number(limit) || 5, 1), 50)
  const recs = await CngStageRecordModel.findAll({
    where: { stage_no: sNo, status: 'done' },
    order: [['completed_at', 'DESC']],
    limit: n,
  })
  if (!recs.length) return { data: [] }
  const pipeIds = recs.map((r) => r.pipe_id)
  const cyls = await CngCylinderModel.findAll({ where: { pipe_id: { [Op.in]: pipeIds } } })
  const cylBy = new Map(cyls.map((c) => [c.pipe_id, c]))
  return {
    data: recs.map((r) => {
      const c = cylBy.get(r.pipe_id)
      const v = r.values || {}
      return {
        pipeId: r.pipe_id,
        serialNumber: c?.serial_number ?? null,
        model: c?.model ?? null,
        line: c?.line ?? null,
        shift: c?.shift ?? null,
        heat: c?.heat_no ?? null,
        diameter: c?.diameter ?? null,
        materialSize: c?.material_size ?? null,
        operatorId: r.operator_id || null,
        completedAt: r.completed_at || null,
        // the values recorded AT THIS STAGE — peak / entry / averages + any
        // operator-typed fields; internal accumulator keys removed.
        recorded: Object.fromEntries(
          Object.entries(v).filter(([k]) => !String(k).startsWith('__')),
        ),
      }
    }),
  }
}

export const getStageQueue = async (stageNo, { line = '', model = '' } = {}, currentUser = null) => {
  const sNo = Number(stageNo)
  // The operator's line scope is an access boundary, applied on top of whatever
  // line they picked in the selector. machineHead()/claimStageQueue() stay
  // unscoped on purpose: they compute the TRUE FIFO head of a machine's queue,
  // which is an ordering fact, not a visibility one — scoping it would let two
  // operators disagree about who is next.
  const lineScope = await userLines(currentUser)
  const q = await queueAt(sNo, { line, model, lineScope })
  // Per-machine sequence: a pipe's position within the queue it actually belongs
  // to. The old global `seq` told a converted machine it was 4th when it was
  // really 1st in its own claimed slice.
  const seqOf = new Map()
  const counters = new Map()
  for (const p of q) {
    const key = p.claim || '__free'
    const n = (counters.get(key) || 0) + 1
    counters.set(key, n)
    seqOf.set(p.pipeId, n)
  }
  return q.map((p) => {
    const c = p.cyl
    const rec = p.rec
    return {
      pipeId: c.pipe_id,
      serialNumber: c.serial_number,
      model: c.model,
      line: c.line,
      shift: c.shift,
      heat: c.heat_no,
      lengthA: c.length_a,
      lengthB: c.length_b,
      lengthC: c.length_c,
      thicknessA: c.thickness_a,
      thicknessB: c.thickness_b,
      thicknessC: c.thickness_c,
      taper: c.taper,
      diameter: c.diameter,
      materialSize: c.material_size,
      assignedOperator: c.assigned_operator,
      status: p.status, // pending | in-progress | paused
      operatorId: rec?.operator_id || null, // who started/did this pipe here
      machineId: p.claim, // the machine that claimed it, or that is running it
      claimed: !!p.claim,
      startedAt: rec?.started_at || null,
      // Pause detail, so the console can show why a pipe is parked and for how
      // long without a second request per row.
      pausedAt: p.status === 'paused' ? lastPause(rec)?.at || null : null,
      pauseNote: p.status === 'paused' ? lastPause(rec)?.note || null : null,
      pauseLog: rec?.values?.__pauseLog || [],
      // derived metrics + operator alerts captured while this pipe is worked
      alerts: rec?.values?.__alertState || [],
      alertLog: rec?.values?.__alertLog || [],
      metrics: rec?.values
        ? Object.fromEntries(Object.entries(rec.values).filter(([k]) => !String(k).startsWith('__')))
        : {},
      seq: seqOf.get(c.pipe_id), // 1-based position WITHIN this pipe's own queue
    }
  })
}

// The most recent pause entry on a record — used to show when and why a pipe was
// parked. Reads the same __pauseLog that pauseStageService appends to.
const lastPause = (rec) => {
  const log = rec?.values?.__pauseLog
  if (!Array.isArray(log)) return null
  for (let i = log.length - 1; i >= 0; i--) if (log[i]?.action === 'pause') return log[i]
  return null
}

/* --------------------------- measurement limits --------------------- */
// Accept/reject ranges, enforced on the SERVER.
//
// The UI already drew a red border on an out-of-range value — and then submitted
// it anyway: `outOfRange` was computed and never checked, and completeStage never
// looked at min/max at all. So the limits were decoration on both sides. A browser
// is not an integrity boundary: a stale tab, a direct POST, or a bypassed field
// all reach the same endpoint. On a pressure vessel, "the UI stopped it" is not an
// answer, so the refusal lives here.

// One field's value against one {min,max}. Both bounds independently optional.
// Returns a human-readable violation, or null when it passes.
const checkRange = (label, value, range, unit = '') => {
  if (!range || typeof range !== 'object') return null
  const n = typeof value === 'number' ? value : parseFloat(value)
  if (!Number.isFinite(n)) return null // blank/unparsable is a "required" problem, not a range one
  const min = Number.isFinite(Number(range.min)) && range.min !== '' && range.min != null ? Number(range.min) : null
  const max = Number.isFinite(Number(range.max)) && range.max !== '' && range.max != null ? Number(range.max) : null
  const u = unit ? ` ${unit}` : ''
  if (min != null && n < min) return `${label} ${n}${u} is below the minimum ${min}${u}`
  if (max != null && n > max) return `${label} ${n}${u} is above the maximum ${max}${u}`
  return null
}

// The limits configured for a pipe model, or {} when the model is unchecked.
const limitsForModel = async (model) => {
  const m = normModel(model)
  if (!m) return {}
  const row = await CngSerialConfigModel.findOne({ where: { model: m } })
  const l = row?.limits
  return l && typeof l === 'object' ? l : {}
}

/* --------------------------- pause / resume ------------------------ */
// Parking a pipe mid-operation without blocking the machine.
//
// WHY: a cylinder can stall for reasons that have nothing to do with the machine
// — waiting on an inspection, a material query, a tool change. Before this the
// operator's only options were to finish it or reject it, so a stalled pipe held
// the station hostage: the machine's busy check is keyed on 'in-progress', and
// nothing else could start until that pipe cleared.
//
// PAUSE IS A STATUS, NOT A STAGE. A paused pipe has not left stage N — its
// cng_cylinder.current_stage is untouched, so it still sits in that station's
// queue and simply isn't offered as the next job. Modelling it as a stage of its
// own would have meant renumbering the line and rewriting current_stage, i.e.
// corrupting the very history this system exists to keep.
//
// The record keeps its machine_id and started_at: the machine that was working it
// still owns it, and the elapsed time is real. Every pause and resume is appended
// to values.__pauseLog, so a long stall is answerable later — which is the point
// on a pressure vessel.
const PAUSE_LOG_MAX = 20

// Append to the record's pause history. `values` is a TEXT column with a JSON
// get/set pair, so it must be reassigned wholesale — mutating the object in place
// never marks the field dirty and the write is silently lost.
const appendPauseLog = (rec, entry) => {
  const v = rec.values || {}
  const log = Array.isArray(v.__pauseLog) ? v.__pauseLog : []
  rec.values = { ...v, __pauseLog: [...log, entry].slice(-PAUSE_LOG_MAX) }
}

export const pauseStageService = async ({ pipeId, stageNo, note = '', operator = '' } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ paused: false })
  const sNo = Number(stageNo)
  if (!pipeId) throw new BadRequestError('pipeId is required', 'pauseStage()')
  const rec = await CngStageRecordModel.findOne({ where: { pipe_id: pipeId, stage_no: sNo } })
  if (!rec) throw new NotFoundError(`${pipeId} has no record at stage ${sNo}.`, 'pauseStage()')
  if (rec.status === 'paused') return { paused: true, alreadyPaused: true, pipeId, stageNo: sNo }
  if (rec.status !== 'in-progress')
    throw new BadRequestError(
      `${pipeId} isn't being worked at stage ${sNo} — only a pipe in progress can be paused.`,
      'pauseStage()',
    )
  const now = new Date()
  rec.status = 'paused'
  appendPauseLog(rec, {
    action: 'pause',
    at: now.toISOString(),
    machineId: rec.machine_id || null,
    operator: String(operator || '').trim() || null,
    note: String(note || '').trim().slice(0, 200) || null,
  })
  await rec.save()
  return { paused: true, pipeId, stageNo: sNo, machineId: rec.machine_id || null }
}

export const resumeStageService = async ({ pipeId, stageNo, operator = '' } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ resumed: false })
  const sNo = Number(stageNo)
  if (!pipeId) throw new BadRequestError('pipeId is required', 'resumeStage()')
  const rec = await CngStageRecordModel.findOne({ where: { pipe_id: pipeId, stage_no: sNo } })
  if (!rec) throw new NotFoundError(`${pipeId} has no record at stage ${sNo}.`, 'resumeStage()')
  if (rec.status === 'in-progress') return { resumed: true, alreadyRunning: true, pipeId, stageNo: sNo }
  if (rec.status !== 'paused')
    throw new BadRequestError(`${pipeId} isn't paused at stage ${sNo}.`, 'resumeStage()')

  // The machine that paused this pipe may have moved on to another one. Resuming
  // would put it on two pipes at once, which the one-pipe-per-machine rule in
  // startStage exists to prevent — so refuse here for the same reason, rather
  // than letting the two paths disagree.
  if (rec.machine_id) {
    const busy = await CngStageRecordModel.findOne({
      where: {
        stage_no: sNo,
        machine_id: rec.machine_id,
        status: 'in-progress',
        pipe_id: { [Op.ne]: pipeId },
      },
      attributes: ['pipe_id'],
    })
    if (busy)
      throw new BadRequestError(
        `Machine ${rec.machine_id} is working ${busy.pipe_id} — finish or pause that first.`,
        'resumeStage()',
      )
  }
  const now = new Date()
  rec.status = 'in-progress'
  appendPauseLog(rec, {
    action: 'resume',
    at: now.toISOString(),
    machineId: rec.machine_id || null,
    operator: String(operator || '').trim() || null,
  })
  await rec.save()
  return { resumed: true, pipeId, stageNo: sNo, machineId: rec.machine_id || null }
}

/* ------------------------ queue claiming --------------------------- */
// Splitting a station's backlog between two machines.
//
// WHY: a spinning machine can physically run either operation, so one converted
// from Bottom Spinning can help clear Neck Spinning's queue. Strict FIFO alone
// doesn't divide the work — both machines chase the same head. A claim lets the
// second operator take the queue from a chosen pipe onward: claim from #7 and
// #7..#10 are theirs, while the native machine keeps working #1..#6. Each side
// stays in FIFO within its own slice, and cng_stage_record.machine_id records who
// actually did every pipe.
//
// The claim is stored on the PENDING stage record, which is the same column that
// later records who ran the pipe — so a claim simply pre-assigns what start would
// have set anyway.
export const claimStageQueue = async ({ stageNo, machineId, fromPipeId, line = '', model = '' } = {}, currentUser = null) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ claimed: 0 })
  const sNo = Number(stageNo)
  const id = String(machineId ?? '').trim()
  if (!id) throw new BadRequestError('machineId is required', 'claimStageQueue()')
  if (!fromPipeId) throw new BadRequestError('fromPipeId is required', 'claimStageQueue()')
  const machine = await CngMachineModel.findOne({ where: { machine_id: id, stage_no: sNo } })
  if (!machine)
    throw new BadRequestError(
      `Machine "${id}" is not at stage ${sNo} — convert it here before claiming work.`,
      'claimStageQueue()',
    )

  // Claiming a run must stay inside the caller's line scope, or a Line-1 operator
  // sweeps Line-2 pipes into their machine's queue and strands the other line.
  const lineScope = await userLines(currentUser)
  const q = await queueAt(sNo, { line, model, lineScope })
  const from = q.findIndex((p) => p.pipeId === fromPipeId)
  if (from < 0)
    throw new NotFoundError(`${fromPipeId} is not waiting at stage ${sNo}.`, 'claimStageQueue()')

  // From the split point on, take every pipe that is still PENDING and UNCLAIMED.
  // We never steal another machine's claim and never touch a pipe being worked —
  // an operator halfway through a cylinder must not have it pulled away.
  const take = q.slice(from).filter((p) => p.status === 'pending' && !p.claim).map((p) => p.pipeId)
  if (!take.length)
    throw new BadRequestError(
      `Nothing to claim from ${fromPipeId} — those pipes are already claimed or in progress.`,
      'claimStageQueue()',
    )
  const [n] = await CngStageRecordModel.update(
    { machine_id: id },
    { where: { stage_no: sNo, pipe_id: { [Op.in]: take }, status: 'pending', machine_id: null } },
  )
  return { claimed: n, pipes: take, from: fromPipeId, machineId: id, stageNo: sNo }
}

// Hand back everything this machine claimed but hasn't started, so the other
// machine can pick it up. Started/completed pipes keep their machine_id — that is
// the record of who did the work and must never be rewritten.
export const releaseStageQueue = async ({ stageNo, machineId } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ released: 0 })
  const sNo = Number(stageNo)
  const id = String(machineId ?? '').trim()
  if (!id) throw new BadRequestError('machineId is required', 'releaseStageQueue()')
  const [n] = await CngStageRecordModel.update(
    { machine_id: null },
    { where: { stage_no: sNo, machine_id: id, status: 'pending' } },
  )
  return { released: n, machineId: id, stageNo: sNo }
}

// Time-series readings for one machine (History · machine view). Paginated:
// returns { data, pagination }. The Live-Processing sparkline just reads `data`.
export const listMachineReadings = async (machineId, { limit = 20, page = 1, alertsOnly = false } = {}, currentUser) => {
  if (!machineId) throw new BadRequestError('machineId is required', 'listMachineReadings()')
  // Scope: an operator may only read machines on stages they can OPERATE —
  // role grants OR assigned machines (the union), not the role alone.
  const machine = await CngMachineModel.findOne({ where: { machine_id: machineId }, attributes: ['stage_no'] })
  if (machine && !(await canOperateStage(currentUser, machine.stage_no))) {
    throw new NotFoundError('Machine not available for your station.', 'listMachineReadings()')
  }
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 500))
  const safePage = Math.max(1, Number(page) || 1)
  const where = { machine_id: machineId }
  if (alertsOnly === true || alertsOnly === 'true') where.has_alert = true
  const { count, rows } = await CngMachineReadingModel.findAndCountAll({
    where,
    order: [['recorded_at', 'DESC']],
    offset: (safePage - 1) * safeLimit,
    limit: safeLimit,
  })
  // How many of this machine's readings ever alerted (for the filter badge).
  const alertTotal = await CngMachineReadingModel.count({ where: { machine_id: machineId, has_alert: true } })
  return {
    data: rows.map((r) => ({
      id: String(r.id),
      machineId: r.machine_id,
      pipeId: r.pipe_id || null,
      stageNo: r.stage_no ?? null,
      stageName: r.stage_no ? stageName(r.stage_no - 1) : null,
      values: r.payload || {},
      hasAlert: !!r.has_alert,
      alerts: r.alerts || null,
      recordedAt: r.recorded_at,
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: count,
      totalPages: Math.max(1, Math.ceil(count / safeLimit)),
    },
    alertTotal,
  }
}

/* ----------------------------- helpers ----------------------------- */
function relativeTime(date, withClock = false) {
  if (!date) return withClock ? '—' : 'now'
  const d = new Date(date)
  if (withClock) return d.toTimeString().slice(0, 5)
  const mins = Math.round((Date.now() - d.getTime()) / 60000)
  if (mins <= 0) return 'now'
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  return `${h}h`
}

// The line, for anything that wants it in one shot. A FUNCTION, not an object:
// the stages are a live in-memory cache now (loaded from cng_stage at boot and
// refreshed on every stage write), so an object literal here would snapshot the
// seed stages at module-load time and never see a stage the admin added.
export const CNG_META = () => ({ stages: getStages(), totalStages: getTotalStages() })


/* -------------------------- stage registry ------------------------- */
// The line itself, admin-managed. Every write refreshes the in-memory cache
// (cng.constants.js) so the flow sees the new line immediately.
//
// APPEND-ONLY BY DESIGN. stage_no is denormalised into cng_cylinder
// (current_stage / fail_stage), cng_stage_record, cng_machine (stage_no /
// home_stage_no), cng_machine_reading and cng_defect, and it doubles as the
// position in the line (completeStage advances with `sNo + 1`). Inserting or
// reordering would silently re-point every historical record at a different
// operation — on a pressure-vessel traceability system that is data corruption.
// So: new stages take the next free number, numbers are never reused, and only
// the descriptive fields can be edited afterwards.
const ANIMATION_KEYS = ['cut', 'spin', 'mill', 'mark', 'neck'] // scenes that exist today
const cleanStageName = (v) => String(v ?? '').trim().slice(0, 100)
const cleanKey = (v) => {
  const k = String(v ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
  return k ? k.slice(0, 40) : null
}

/* --------------------- operator <-> machine assignment ------------------- */
// Planning data: which employee is expected on which machine. Stage/line come
// from the machine registry at read time (never copied here), and the shift
// comes from users.shift — each fact keeps a single owner, so an admin moving a
// machine or re-shifting an employee can't leave a stale contradiction behind.

const machineLabel = (m) => m?.name || m?.machine_id || ''

// THE access rule for operating a station, in one place:
//   operable = stages from the ROLE  ∪  stages of ASSIGNED machines.
// An assignment is itself a per-user grant: the Operators matrix is
// admin-gated, so "the admin stood you at this machine" IS the authorization
// for that machine's stage. The role is never mutated — a role is SHARED, and
// widening it for one person's assignment would hand the stage to every
// holder. Because the machine's CURRENT stage is read here, a converted
// machine carries its operator's access with it, and removing the chip
// revokes it — a cleaner audit trail than editing roles.
export const userOperableStages = async (user) => {
  const fromRole = operatorStages(user) // 'all' | [n...]
  if (fromRole === 'all') return 'all'
  const uId = user?.user_id
  if (!uId) return fromRole
  const rows = await CngOperatorAssignmentModel.findAll({ where: { user_id: uId } })
  if (!rows.length) return fromRole
  const machines = await CngMachineModel.findAll({
    where: { machine_id: { [Op.in]: rows.map((r) => r.machine_id) } },
  })
  const assigned = machines.map((m) => m.stage_no).filter((n) => n != null)
  return [...new Set([...fromRole, ...assigned])].sort((a, b) => a - b)
}

export const canOperateStage = async (user, stageNo) => {
  const st = await userOperableStages(user)
  return st === 'all' || st.includes(Number(stageNo))
}

export const listOperatorAssignmentsService = async () => {
  const [rows, machines, users] = await Promise.all([
    CngOperatorAssignmentModel.findAll({ order: [['created_at', 'ASC']] }),
    CngMachineModel.findAll(),
    UserModel.findAll({
      attributes: ['user_id', 'full_name', 'shift', 'is_admin'],
      include: [{ model: RoleModel, as: 'userRole', required: false }],
    }),
  ])
  const mByKey = new Map(machines.map((m) => [m.machine_id, m]))
  const uByKey = new Map(users.filter((u) => u.user_id).map((u) => [u.user_id, u]))
  return rows.map((r) => {
    const m = mByKey.get(r.machine_id)
    const u = uByKey.get(r.user_id)
    return {
      id: r._id,
      machineId: r.machine_id,
      machineName: machineLabel(m) || r.machine_id,
      stageNo: m?.stage_no ?? null,
      line: m?.line ?? null,
      userId: r.user_id,
      // live name wins; the snapshot only covers a since-deleted user
      userName: u?.full_name || r.user_name || r.user_id,
      shift: u?.shift ?? null,
      userExists: Boolean(u),
      // Under assignment-as-grant the chip itself carries the access, so it
      // cannot contradict the role — nothing to mark.
      hasAccess: true,
    }
  })
}

export const saveOperatorAssignmentService = async ({ machineId, userId, byUser = '' } = {}) => {
  const mId = String(machineId || '').trim()
  const uId = String(userId || '').trim()
  if (!mId) throw new BadRequestError('machineId is required', 'saveOperatorAssignment()')
  if (!uId) throw new BadRequestError('userId is required', 'saveOperatorAssignment()')
  const machine = await CngMachineModel.findOne({ where: { machine_id: mId } })
  if (!machine) throw new NotFoundError(`Machine "${mId}" not found`, 'saveOperatorAssignment()')
  const user = await UserModel.findOne({
    where: { user_id: uId },
    include: [{ model: RoleModel, as: 'userRole', required: false }],
  })
  if (!user) throw new NotFoundError(`Employee "${uId}" not found`, 'saveOperatorAssignment()')

  // ASSIGNING IS GRANTING. This block used to refuse an assignment the role
  // didn't already permit; under the union model that's backwards — the
  // admin-gated act of assigning is itself the per-user grant for this
  // machine's stage (see userOperableStages). The role stays untouched. The
  // only thing still refused is a machine with no stage: there is nothing to
  // grant access TO until it is placed.
  if (machine.stage_no == null)
    throw new BadRequestError(
      `Machine "${mId}" has no stage yet — place it in Manage machines first, then assign people to it.`,
      'saveOperatorAssignment()',
    )
  const [row, created] = await CngOperatorAssignmentModel.findOrCreate({
    where: { machine_id: mId, user_id: uId },
    defaults: { machine_id: mId, user_id: uId, user_name: user.full_name || null, by_user: byUser || null },
  })
  if (!created) {
    row.user_name = user.full_name || row.user_name
    row.by_user = byUser || row.by_user
    await row.save()
  }
  return { id: row._id, machineId: mId, userId: uId, userName: user.full_name || uId, created }
}

export const deleteOperatorAssignmentService = async (id) => {
  const row = await CngOperatorAssignmentModel.findByPk(id)
  if (!row) throw new NotFoundError('Assignment not found', 'deleteOperatorAssignment()')
  await row.destroy()
  return { id, deleted: true }
}

// Everything the operator console needs to take a logged-in person straight to
// their station: who they are (for pre-filling identity) and where they're
// planned (machine -> stage/line from the registry, so it's never stale).
export const myAssignmentService = async (currentUser) => {
  const uId = currentUser?.user_id || null
  // The caller's line scope travels with their identity, so the console can
  // default the "Select line" picker to their line and lock it when they only
  // have one. 'all' (admin / unassigned) is sent as null = no restriction.
  const scope = await userLines(currentUser)
  const me = {
    userId: uId,
    fullName: currentUser?.full_name || null,
    shift: currentUser?.shift ?? null,
    lines: scope === LINE_ALL ? null : scope,
  }
  if (!uId) return { me, assignments: [] }
  const rows = await CngOperatorAssignmentModel.findAll({ where: { user_id: uId } })
  if (!rows.length) return { me, assignments: [] }
  const machines = await CngMachineModel.findAll({
    where: { machine_id: { [Op.in]: rows.map((r) => r.machine_id) } },
  })
  const mByKey = new Map(machines.map((m) => [m.machine_id, m]))
  const assignments = rows
    .map((r) => {
      const m = mByKey.get(r.machine_id)
      if (!m) return null // machine was deleted; nothing to point at
      // Assignment IS the grant now — your own assignment is never filtered.
      return { machineId: m.machine_id, machineName: machineLabel(m), stageNo: m.stage_no ?? null, line: m.line ?? null }
    })
    .filter(Boolean)
    .sort((a, b) => (a.stageNo ?? 99) - (b.stageNo ?? 99))
  return { me, assignments }
}

// Minimal employee list for the assignment dropdown. Kept inside the CNG module
// (rather than leaning on the Employee module's API) so this feature stays
// self-contained like the rest of /cng.
export const listOperatorsService = async (currentUser) => {
  // This dropdown is "who can stand at a station", so it lists exactly that:
  //  - people whose ROLE can open at least one CNG stage. In a shared database
  //    this alone removes every other module's users (Demo Admin, Test HOD, HR
  //    accounts...) — they have no /cng/live grants, and offering them would
  //    only manufacture the refusal the capability rule now throws.
  //  - super-admin accounts are excluded too: they can open everything anyway,
  //    and "assigning" one to a machine plans nothing.
  //  - a PLANT-ADMIN caller sees only their own plant's people (same
  //    employeePlantFilter the Employee module uses); a super admin sees every
  //    capable operator.
  const plantId = employeePlantFilter(currentUser)
  const where = plantId ? { employee_plant: plantId } : {}
  const users = await UserModel.findAll({
    where,
    attributes: ['user_id', 'full_name', 'shift', 'is_admin', 'employee_plant'],
    include: [{ model: RoleModel, as: 'userRole', required: false }],
    order: [['full_name', 'ASC']],
  })
  return users
    .filter((u) => u.user_id && !u.is_admin)
    .map((u) => ({
      userId: u.user_id,
      fullName: u.full_name || u.user_id,
      shift: u.shift ?? null,
      isAdmin: false,
    }))
}

export const listStagesService = async () => {
  const rows = await CngStageModel.findAll({ order: [['stage_no', 'ASC']] })
  return rows.map((r) => ({
    stageNo: r.stage_no,
    name: r.name,
    gate: !!r.gate,
    type: r.stage_type === 'auto' ? 'auto' : 'man',
    formFields: Array.isArray(r.form_fields) ? r.form_fields : [],
    animationKey: r.animation_key || null,
    iconKey: r.icon_key || null,
    active: r.active !== false,
    // Tells the UI to show "no animation yet" rather than pretending.
    hasAnimation: ANIMATION_KEYS.includes(r.animation_key || ''),
  }))
}

// Add a stage to the END of the line. stageNo is assigned, never chosen.
export const addStageService = async ({ name, type, gate, formFields, animationKey, iconKey } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ stage: null })
  const nm = cleanStageName(name)
  if (!nm) throw new BadRequestError('A stage name is required', 'addStage()')
  const t = String(type ?? '').trim().toLowerCase() === 'auto' ? 'auto' : 'man'
  const max = await CngStageModel.max('stage_no')
  const nextNo = (Number.isFinite(max) ? max : 0) + 1
  const row = await CngStageModel.create({
    stage_no: nextNo,
    name: nm,
    gate: !!gate,
    stage_type: t,
    // An auto stage's values come from the PLC, so it never carries a form.
    form_fields: t === 'man' ? cleanFormFields(formFields) : [],
    animation_key: cleanKey(animationKey),
    icon_key: cleanKey(iconKey),
    active: true,
  })
  await loadStages()
  return { stage: { stageNo: row.stage_no, name: row.name }, created: true }
}

// Edit a stage's descriptive fields. stage_no is NOT editable — see above.
export const updateStageService = async (stageNo, { name, type, gate, formFields, animationKey, iconKey, active } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ stage: null })
  const no = Number(stageNo)
  const row = await CngStageModel.findOne({ where: { stage_no: no } })
  if (!row) throw new NotFoundError(`Stage ${stageNo} not found`, 'updateStage()')
  if (name !== undefined) {
    const nm = cleanStageName(name)
    if (!nm) throw new BadRequestError('A stage name is required', 'updateStage()')
    row.name = nm
  }
  if (type !== undefined) row.stage_type = String(type).trim().toLowerCase() === 'auto' ? 'auto' : 'man'
  if (gate !== undefined) row.gate = !!gate
  if (formFields !== undefined) row.form_fields = cleanFormFields(formFields)
  if (animationKey !== undefined) row.animation_key = cleanKey(animationKey)
  if (iconKey !== undefined) row.icon_key = cleanKey(iconKey)
  if (active !== undefined) row.active = !!active
  // Flipping a stage to auto drops its form: an auto station's values arrive from
  // the PLC, and a stale form would be shown to nobody but still saved.
  if (row.stage_type === 'auto') row.form_fields = []
  await row.save()
  await loadStages()
  // Machines denormalise the stage name for display — keep them in step.
  await CngMachineModel.update({ stage_name: row.name }, { where: { stage_no: no } })
  return { stage: { stageNo: row.stage_no, name: row.name }, created: false }
}

// Remove a stage. Only ever the LAST one, and only while it is untouched:
// deleting from the middle would renumber the line, and deleting one with
// history would orphan the records that point at it.
export const deleteStageService = async (stageNo) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ removed: false })
  const no = Number(stageNo)
  const max = await CngStageModel.max('stage_no')
  if (no !== max)
    throw new BadRequestError(
      `Only the last stage can be removed — deleting stage ${no} would renumber every stage after it and re-point existing pipe history at the wrong operation.`,
      'deleteStage()',
    )
  const [records, machines, waiting] = await Promise.all([
    CngStageRecordModel.count({ where: { stage_no: no } }),
    CngMachineModel.count({ where: { stage_no: no } }),
    // Only pipes AT or BEYOND this stage are stranded by removing it. A pipe
    // sitting at stage 2 doesn't care that stage 6 goes away — it just finishes
    // one stage earlier. current_stage is the 0-based count of stages cleared, so
    // a pipe waiting AT stage `no` has current_stage === no - 1.
    CngCylinderModel.count({ where: { status: 'live', current_stage: { [Op.gte]: no - 1 } } }),
  ])
  if (records > 0)
    throw new BadRequestError(
      `Stage ${no} has ${records} pipe record(s) in its history — deleting it would leave them pointing at a stage that no longer exists. Clear the CNG pipe data first (npm run cng:clean) if this is a test line.`,
      'deleteStage()',
    )
  if (machines > 0)
    throw new BadRequestError(
      `Stage ${no} still has ${machines} machine(s) — move or remove them in Manage machines first.`,
      'deleteStage()',
    )
  if (waiting > 0)
    throw new BadRequestError(
      `${waiting} pipe(s) are at or waiting for stage ${no} — removing it now would strand them. Finish or reject them first.`,
      'deleteStage()',
    )
  const n = await CngStageModel.destroy({ where: { stage_no: no } })
  await loadStages()
  return { removed: n > 0 }
}

/* --------------------------- blade change (Pipe Cutting) --------------------------- */
// The Pipe Cutting blade wears with every pipe it cuts. After BLADE_LIFE cuts on
// a given line the operator is prompted to change the blade; when they confirm,
// the change is logged (with their name) and the running count resets. Because
// "cuts on the current blade" is simply the pipes cut on the line SINCE the last
// logged change, that reset is automatic — the new row's timestamp becomes the
// new "since" mark. Rejected/failed pipes count too: the blade cut them.
export const BLADE_LIFE = 200

// Every line we track a blade for: the admin line registry, unioned with any line
// that already has cylinders or a blade-change history (so a renamed/removed line
// keeps reporting until its pipes age out).
const bladeLineNames = async () => {
  const [lines, cylLines, logLines] = await Promise.all([
    CngLineModel.findAll({ attributes: ['name'] }),
    CngCylinderModel.findAll({ attributes: ['line'], group: ['line'] }),
    softRead(() => CngBladeChangeModel.findAll({ attributes: ['line'], group: ['line'] }), []),
  ])
  const names = new Set()
  for (const r of lines) if (r.name) names.add(r.name)
  for (const r of cylLines) if (r.line) names.add(r.line)
  for (const r of logLines) if (r.line) names.add(r.line)
  return [...names]
}

// Pipes cut on a line since a given instant (exclusive). Every cylinder is born
// at Pipe Cutting, so its created_at IS the cut time. No status filter — a pipe
// that was later rejected still dulled the blade.
const cutsOnLineSince = async (line, since) => {
  const where = { line }
  if (since) where.created_at = { [Op.gt]: since }
  return CngCylinderModel.count({ where })
}

// Blade status for one line: cuts on the current blade, whether a change is due,
// and who changed it last.
const bladeStatusForLine = async (line) => {
  // No blade log yet (table not created) reads as "no change recorded", which is
  // the honest answer and keeps the cutting form working.
  const last = await softRead(
    () => CngBladeChangeModel.findOne({ where: { line }, order: [['changed_at', 'DESC']] }),
    null,
  )
  const cutsSinceChange = await cutsOnLineSince(line, last?.changed_at || null)
  return {
    line,
    bladeLife: BLADE_LIFE,
    cutsSinceChange,
    due: cutsSinceChange >= BLADE_LIFE,
    remaining: Math.max(0, BLADE_LIFE - cutsSinceChange),
    overBy: Math.max(0, cutsSinceChange - BLADE_LIFE),
    currentBladeNo: (last?.change_no || 0) + 1,
    changesCount: last?.change_no || 0,
    lastChangedBy: last?.changed_by || null,
    lastChangedAt: last?.changed_at || null,
  }
}

// Blade status for one line (?line=) or every tracked line. Read-only.
export const getBladeStatus = async ({ line = '' } = {}, currentUser = null) => {
  const only = line != null && String(line).trim() !== '' ? String(line).trim() : null
  // Blade wear is line data, so it obeys the same scope as everything else — a
  // Line-1 operator has no business reading Line-2's blade history.
  const scope = await userLines(currentUser)
  let names = only ? [only] : await bladeLineNames()
  if (scope !== LINE_ALL) names = names.filter((n) => canWriteLine(scope, n))
  const data = await Promise.all(names.map((n) => bladeStatusForLine(n)))
  // Due lines first, then by how far over — the most urgent blade sits at the top.
  data.sort((a, b) => Number(b.due) - Number(a.due) || b.cutsSinceChange - a.cutsSinceChange)
  return { data, bladeLife: BLADE_LIFE }
}

// Operator confirms they changed the blade on a line. Logs it (with their name),
// which resets that line's running count. operatorId / operatorName come from the
// session in the controller — never from the request body.
export const logBladeChange = async ({ line = '', note = '', operatorId = '', operatorName = '' } = {}) => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({ line: line || null })
  }
  const ln = String(line || '').trim()
  if (!ln) throw new BadRequestError('line is required', 'logBladeChange()')
  const now = new Date()
  const last = await guardSetup(
    () => CngBladeChangeModel.findOne({ where: { line: ln }, order: [['changed_at', 'DESC']] }),
    'logBladeChange()',
  )
  const cutsOnBlade = await cutsOnLineSince(ln, last?.changed_at || null)
  const totalCuts = await CngCylinderModel.count({ where: { line: ln } })
  await CngBladeChangeModel.create({
    line: ln,
    change_no: (last?.change_no || 0) + 1,
    cuts_on_blade: cutsOnBlade,
    total_cuts: totalCuts,
    changed_by: operatorName || operatorId || null,
    changed_by_id: operatorId || null,
    note: String(note || '').trim().slice(0, 255) || null,
    changed_at: now,
  })
  // Fresh status — the count is now 0 (everything cut so far predates this change).
  return bladeStatusForLine(ln)
}

// The full blade-change log, newest first — the source for the Excel checksheet
// and any in-app history view.
export const listBladeChanges = async ({ line = '' } = {}, currentUser = null) => {
  const where = {}
  const ln = String(line || '').trim()
  if (ln) where.line = ln
  // Same scope as getBladeStatus — this also backs the .xlsx export, which would
  // otherwise hand a scoped operator every line's blade log in one download.
  const scope = await userLines(currentUser)
  if (scope !== LINE_ALL) {
    where.line = ln && canWriteLine(scope, ln) ? ln : { [Op.in]: scope }
  }
  const rows = await softRead(
    () => CngBladeChangeModel.findAll({ where, order: [['changed_at', 'DESC']], limit: 5000 }),
    [],
  )
  return {
    data: rows.map((r) => ({
      line: r.line,
      changeNo: r.change_no,
      cutsOnBlade: r.cuts_on_blade,
      totalCuts: r.total_cuts,
      changedBy: r.changed_by,
      changedById: r.changed_by_id,
      note: r.note,
      changedAt: r.changed_at,
    })),
    bladeLife: BLADE_LIFE,
  }
}


/* ------------------------------ shift timing ------------------------------ */
// The plant configures its operating shifts in Company settings as
// [{ name, start, end }] with start/end "HH:MM" (24h); overnight windows
// (end <= start) wrap past midnight. This resolves which of those shifts is live
// right now so the operator's forms can auto-select it instead of guessing — and
// it rolls over on its own at each shift boundary.

const shiftToMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

// The NAME of the plant shift whose window contains `now`, or null when none is
// configured / matches. Same-day windows are [start, end); an overnight window
// (start > end) covers [start, 24:00) ∪ [00:00, end); start == end is a 24h shift.
export const currentShiftName = (shifts, now = new Date()) => {
  if (!Array.isArray(shifts) || shifts.length === 0) return null
  const cur = now.getHours() * 60 + now.getMinutes()
  for (const s of shifts) {
    const start = shiftToMinutes(s?.start)
    const end = shiftToMinutes(s?.end)
    if (start == null || end == null) continue
    const inWindow =
      start === end
        ? true
        : start < end
          ? cur >= start && cur < end
          : cur >= start || cur < end
    if (inWindow) return s?.name ?? null
  }
  return null
}

// The operator's plant shift setup + which shift is active right now. Read-only;
// drives the cutting form's auto-selected shift. The plant is the logged-in
// user's own (user.employee_plant) — never taken from the request.
// Plants this caller is allowed to read/configure shifts for.
//   super admin -> every plant (they own no single one by design, see userScope)
//   plant admin / operator -> only their own
// A super admin genuinely has employee_plant = null, so keying shifts off that
// alone made the feature unusable for exactly the person who configures it.
const shiftPlantsFor = async (currentUser) => {
  const own = currentUser?.employee_plant || null
  const where = currentUser?.is_admin ? {} : own ? { _id: own } : null
  if (!where) return []
  const rows = await PlantModel.findAll({
    where,
    attributes: ['_id', 'plant_name', 'plant_code', 'company_id', 'shifts'],
    order: [['plant_name', 'ASC']],
  })
  if (!rows.length) return []
  // Company name comes from the company row — a plant only stores company_id, and
  // "Plant A" alone is ambiguous once a group runs several companies.
  const companies = await CompanyModel.findAll({
    where: { _id: { [Op.in]: [...new Set(rows.map((r) => r.company_id).filter(Boolean))] } },
    attributes: ['_id', 'company_name', 'company_code'],
  })
  const byId = new Map(companies.map((c) => [String(c._id), c]))
  return rows.map((r) => {
    const c = byId.get(String(r.company_id))
    return {
      plantId: String(r._id),
      plantName: r.plant_name,
      plantCode: r.plant_code ?? null,
      companyName: c?.company_name ?? null,
      companyCode: c?.company_code ?? null,
      shifts: Array.isArray(r.shifts) ? r.shifts : [],
    }
  })
}

export const getCurrentShift = async (currentUser, { plantId: wanted = '' } = {}) => {
  const plants = await shiftPlantsFor(currentUser)
  // Which plant this response is about: the one asked for (if allowed), else the
  // caller's own, else — for a super admin with exactly one plant — that plant,
  // so the common single-plant install needs no picking at all.
  const want = String(wanted || '').trim()
  const own = currentUser?.employee_plant ? String(currentUser.employee_plant) : null
  // Last resort: the only plant that actually HAS shifts set up. A super admin
  // owns no plant, so on a multi-plant install their own cut form had nothing to
  // resolve and the shift never auto-selected — even though they had just
  // configured it. Configured shifts are the strongest available signal for
  // "this is the plant being operated"; if two plants have them it stays
  // ambiguous and we return null rather than guess.
  // The module's pinned plant — the only DETERMINISTIC answer for a caller who
  // owns no plant (a super admin). The heuristics below it are last resorts:
  // plant.shifts predates this module, so "the one plant with shifts" is often
  // ambiguous in a real install and quietly resolves to nothing.
  const pinned = await getCngPlantId()
  const configured = plants.filter((p) => (p.shifts || []).length > 0)
  const chosen =
    plants.find((p) => p.plantId === want) ||
    plants.find((p) => p.plantId === own) ||
    plants.find((p) => p.plantId === pinned) ||
    (plants.length === 1 ? plants[0] : null) ||
    (configured.length === 1 ? configured[0] : null)
  const plantId = chosen?.plantId || null
  const shifts = chosen?.shifts || []
  const now = new Date()
  const clean = shifts
    .filter((s) => s && s.name != null && String(s.name).trim() !== '')
    .map((s) => ({ name: String(s.name), start: s.start ?? null, end: s.end ?? null }))
  return {
    shifts: clean,
    names: clean.map((s) => s.name),
    current: currentShiftName(clean, now),
    now: now.toISOString(),
    // Picker data for the admin modal. `plantId` is what a save should target.
    plantId,
    plantName: chosen?.plantName ?? null,
    companyName: chosen?.companyName ?? null,
    canChoosePlant: plants.length > 1,
    // Which plant is pinned as THE CNG plant, so the modal can show/offer it.
    cngPlantId: pinned,
    isCngPlant: !!plantId && plantId === pinned,
    plants: plants.map(({ shifts: _s, ...rest }) => rest),
  }
}

// Set the plant's shift timings from inside the CNG module. Writes the SAME
// plant.shifts the Company settings screen edits — one source of truth, so a
// change here is instantly reflected in the operator forms, the checklist gate
// and Company settings alike. The plant is always the caller's own
// (user.employee_plant); no one can write another plant's shifts from here.
// `shifts` = [{ name, start "HH:MM", end "HH:MM" }].
export const setPlantShifts = async (currentUser, shifts, wantedPlantId = '') => {
  if (!isCngWriteEnabled()) {
    return writeDisabledResult({ shifts: [] })
  }
  // The target plant is resolved through the caller's own scope, never taken on
  // trust from the body: a super admin may configure any plant (they own none by
  // design), a plant admin only their own. Falling back to a single plant means
  // the ordinary one-plant install needs no choice at all.
  const allowed = await shiftPlantsFor(currentUser)
  if (!allowed.length)
    throw new BadRequestError(
      'There are no plants you can set shift timings for. Create a plant in Company → Plant settings first.',
      'setPlantShifts()',
    )
  const want = String(wantedPlantId || '').trim()
  const own = currentUser?.employee_plant ? String(currentUser.employee_plant) : null
  const target =
    allowed.find((p) => p.plantId === want) ||
    (want ? null : allowed.find((p) => p.plantId === own)) ||
    (want ? null : allowed.length === 1 ? allowed[0] : null)
  if (!target)
    throw new BadRequestError(
      want
        ? 'You are not allowed to set shift timings for that plant.'
        : 'Pick which plant these shift timings are for.',
      'setPlantShifts()',
    )
  const plantId = target.plantId
  if (!Array.isArray(shifts))
    throw new BadRequestError('shifts must be a list', 'setPlantShifts()')

  // The plant route validates shift_count as 0-3 (see plant.validation.js), and
  // plant.service keeps shift_count === shifts.length. Writing more than 3 here
  // would leave the plant un-editable from Company settings, so hold the same
  // ceiling rather than create a row that another screen can't save.
  if (shifts.length > 3)
    throw new BadRequestError('A plant can run at most 3 shifts.', 'setPlantShifts()')

  const clean = []
  const seen = new Set()
  for (const s of shifts) {
    const name = String(s?.name ?? '').trim()
    const start = String(s?.start ?? '').trim()
    const end = String(s?.end ?? '').trim()
    if (!name) throw new BadRequestError('Every shift needs a name.', 'setPlantShifts()')
    if (name.length > 50)
      throw new BadRequestError(`Shift name "${name}" is too long (50 characters max).`, 'setPlantShifts()')
    const key = name.toLowerCase()
    if (seen.has(key))
      throw new BadRequestError(`Duplicate shift name "${name}".`, 'setPlantShifts()')
    seen.add(key)
    if (shiftToMinutes(start) == null)
      throw new BadRequestError(`Shift "${name}" has an invalid start time — use HH:MM (24h).`, 'setPlantShifts()')
    if (shiftToMinutes(end) == null)
      throw new BadRequestError(`Shift "${name}" has an invalid end time — use HH:MM (24h).`, 'setPlantShifts()')
    clean.push({ name, start, end })
  }

  // Overlaps must be refused, not silently resolved. currentShiftName() returns
  // the FIRST window that contains the moment, so two overlapping shifts would
  // make "which shift is it?" depend on array order — the operator's form and the
  // roster would disagree with no way to see why. Windows are compared as minute
  // ranges on a 24h clock; an overnight one (start > end) is the two pieces it
  // really is, so 23:00-07:00 vs 06:00-14:00 is caught as the overlap it is.
  const pieces = (sh) => {
    const a = shiftToMinutes(sh.start)
    const b = shiftToMinutes(sh.end)
    if (a === b) return [[0, 1440]] // 24h shift
    return a < b ? [[a, b]] : [[a, 1440], [0, b]]
  }
  for (let i = 0; i < clean.length; i += 1) {
    for (let j = i + 1; j < clean.length; j += 1) {
      const overlap = pieces(clean[i]).some(([a1, b1]) =>
        pieces(clean[j]).some(([a2, b2]) => a1 < b2 && a2 < b1),
      )
      if (overlap)
        throw new BadRequestError(
          `Shifts "${clean[i].name}" (${clean[i].start}-${clean[i].end}) and "${clean[j].name}" (${clean[j].start}-${clean[j].end}) overlap. Every moment must belong to exactly one shift.`,
          'setPlantShifts()',
        )
    }
  }

  const plant = await PlantModel.findByPk(plantId)
  if (!plant) throw new BadRequestError('Plant not found.', 'setPlantShifts()')
  // shift_count mirrors shifts.length — the same invariant plant.service keeps.
  await plant.update({ shifts: clean, shift_count: clean.length })

  // Configuring a plant's shifts IS the admin saying "this is the floor we run".
  // Pin it, so their own cut form has a clock to read without a second, separate
  // step nobody would think to look for. Best-effort: the pin is a convenience,
  // and failing to record it must never fail the save the admin actually asked
  // for (the table may not exist yet on a fresh deploy).
  try {
    await CngSettingModel.upsert({
      key: CNG_PLANT_KEY,
      value: plantId,
      updated_by: currentUser?.user_id || null,
    })
  } catch {
    /* non-fatal: shifts are saved either way */
  }

  const now = new Date()
  return {
    shifts: clean,
    names: clean.map((s) => s.name),
    current: currentShiftName(clean, now),
    now: now.toISOString(),
    plantId,
    plantName: target.plantName,
    companyName: target.companyName,
  }
}


/* --------------------- operator ↔ line assignment (admin) --------------------- */
// The admin-facing matrix behind lineScope.js. The Employee module still owns the
// account (company / plant / shift / role); this owns only the CNG line axis, so
// neither module has to know about the other's fields.

export const listOperatorLinesService = async () => {
  const [rows, users] = await Promise.all([
    softRead(() => CngOperatorLineModel.findAll({ order: [['created_at', 'ASC']] }), []),
    UserModel.findAll({
      attributes: ['user_id', 'full_name', 'shift', 'is_admin'],
      include: [{ model: RoleModel, as: 'userRole', required: false }],
    }),
  ])
  const uByKey = new Map(users.filter((u) => u.user_id).map((u) => [u.user_id, u]))
  return rows.map((r) => {
    const u = uByKey.get(r.user_id)
    return {
      id: r._id,
      userId: r.user_id,
      // live name wins; the snapshot only covers a since-deleted user
      userName: u?.full_name || r.user_name || r.user_id,
      line: r.line,
      shift: u?.shift ?? null,
      userExists: Boolean(u),
      // An admin is 'all' by rule, so a row against one is inert — surface it so
      // the UI can say so instead of implying the admin got narrowed.
      isAdmin: Boolean(u?.is_admin),
    }
  })
}

export const saveOperatorLineService = async ({ userId, line, byUser = '' } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ userId: userId || null })
  const uId = String(userId || '').trim()
  const ln = String(line || '').trim()
  if (!uId) throw new BadRequestError('userId is required', 'saveOperatorLine()')
  if (!ln) throw new BadRequestError('line is required', 'saveOperatorLine()')

  const user = await UserModel.findOne({ where: { user_id: uId } })
  if (!user) throw new NotFoundError(`Employee "${uId}" not found`, 'saveOperatorLine()')
  // The line must exist in the registry — a typo'd line would scope the operator
  // to nothing at all, which looks identical to "assigned but sees no work".
  const lineRow = await CngLineModel.findOne({ where: { name: ln } })
  if (!lineRow)
    throw new NotFoundError(
      `Line "${ln}" does not exist — add it in Lines first.`,
      'saveOperatorLine()',
    )

  return guardSetup(async () => {
    const [row, created] = await CngOperatorLineModel.findOrCreate({
      where: { user_id: uId, line: ln },
      defaults: { user_id: uId, line: ln, user_name: user.full_name || null, by_user: byUser || null },
    })
    if (!created) await row.update({ user_name: user.full_name || null, by_user: byUser || null })
    return { saved: true, created, userId: uId, line: ln }
  }, 'saveOperatorLine()')
}

export const deleteOperatorLineService = async ({ userId, line } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ userId: userId || null })
  const uId = String(userId || '').trim()
  const ln = String(line || '').trim()
  if (!uId || !ln) throw new BadRequestError('userId and line are required', 'deleteOperatorLine()')
  const n = await guardSetup(
    () => CngOperatorLineModel.destroy({ where: { user_id: uId, line: ln } }),
    'deleteOperatorLine()',
  )
  return { removed: n > 0 }
}


/* --------------------------- CNG module settings --------------------------- */
// Which plant the CNG floor runs on. Everything else in CNG is plant-agnostic
// today; this is the one place that answers "whose shifts, whose clock?" for a
// caller who has no plant of their own.
export const CNG_PLANT_KEY = 'plant_id'

export const getCngPlantId = async () => {
  // Read-only and deliberately fail-soft. cng_setting is created by a migration,
  // so between deploying the code and running it the table does not exist — and
  // this is called from getCurrentShift(), which the operator's cut form polls.
  // Letting the error out took the ENTIRE shift endpoint down (no plant picker,
  // no auto-select) over an optional setting. Missing table = no pin = exactly
  // the behaviour that shipped before this feature.
  try {
    const row = await CngSettingModel.findByPk(CNG_PLANT_KEY)
    const v = String(row?.value ?? '').trim()
    return v || null
  } catch {
    return null
  }
}

// Pin (or clear, with a blank plantId) the CNG plant. The plant must be one the
// caller may actually administer — resolved through their own scope, never taken
// on trust from the body.
export const setCngPlantId = async (currentUser, plantId = '') => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ plantId: null })
  const want = String(plantId || '').trim()
  if (!want) {
    await CngSettingModel.destroy({ where: { key: CNG_PLANT_KEY } })
    return { plantId: null }
  }
  const allowed = await shiftPlantsFor(currentUser)
  const target = allowed.find((p) => p.plantId === want)
  if (!target)
    throw new BadRequestError('You are not allowed to set that plant as the CNG plant.', 'setCngPlantId()')
  return guardSetup(async () => {
    const [row, created] = await CngSettingModel.findOrCreate({
      where: { key: CNG_PLANT_KEY },
      defaults: { key: CNG_PLANT_KEY, value: want, updated_by: currentUser?.user_id || null },
    })
    if (!created) {
      row.value = want
      row.updated_by = currentUser?.user_id || null
      await row.save()
    }
    return { plantId: want, plantName: target.plantName, companyName: target.companyName }
  }, 'setCngPlantId()')
}


/* ------------------------ pause / reject reasons ------------------------ */
// The list the operator picks from. Managed by the admin so rejections stay
// countable — see cngReason.model.js for why free text was the wrong shape.

// What ships in the box, used when nobody has configured a list. Not written to
// the table: an empty table means "use these", so the feature needs no seeding
// and an admin who deletes everything gets sensible options back rather than an
// empty dropdown that blocks a rejection.
const DEFAULT_REASONS = {
  reject: [
    'Length out of spec',
    'Thickness out of spec',
    'Surface crack',
    'Bad cut / burr',
    'Diameter out of spec',
    'Material defect',
  ],
  pause: ['Machine breakdown', 'Tool / blade change', 'Material not available', 'Shift end', 'Power failure'],
}

const normKind = (k) => (String(k || '').trim().toLowerCase() === 'pause' ? 'pause' : 'reject')

// Reasons for one kind at one stage: the stage's own reasons plus the global
// ones. Fail-soft — this sits on the operator's reject path, and a missing table
// must not stop them recording a bad pipe.
export const listReasonsService = async ({ kind = 'reject', stageNo = null } = {}) => {
  const k = normKind(kind)
  const sNo = Number(stageNo)
  const rows = await softRead(
    () => CngReasonModel.findAll({ where: { kind: k, active: true }, order: [['sort_order', 'ASC'], ['created_at', 'ASC']] }),
    null,
  )
  if (rows === null || !rows.length) return { kind: k, reasons: DEFAULT_REASONS[k] || [], isDefault: true }

  const applies = rows.filter(
    (r) => r.stage_no == null || !Number.isFinite(sNo) || Number(r.stage_no) === sNo,
  )
  const list = applies.map((r) => r.text)
  // A stage whose only reasons were scoped elsewhere would otherwise get an empty
  // dropdown, which blocks the rejection entirely.
  return list.length
    ? { kind: k, reasons: list, isDefault: false }
    : { kind: k, reasons: DEFAULT_REASONS[k] || [], isDefault: true }
}

// Everything, for the admin panel — including inactive rows, which the operator
// list hides but the admin still needs to see to switch back on.
export const listAllReasonsService = async () => {
  const rows = await softRead(
    () => CngReasonModel.findAll({ order: [['kind', 'ASC'], ['sort_order', 'ASC'], ['created_at', 'ASC']] }),
    [],
  )
  return {
    reasons: rows.map((r) => ({
      id: String(r._id),
      kind: r.kind,
      text: r.text,
      stageNo: r.stage_no ?? null,
      active: !!r.active,
      sortOrder: r.sort_order ?? 0,
    })),
    defaults: DEFAULT_REASONS,
  }
}

export const saveReasonService = async ({ id = '', kind, text, stageNo = null, active = true, sortOrder = 0, byUser = '' } = {}) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ id: id || null })
  const k = normKind(kind)
  const t = String(text || '').trim().replace(/\s+/g, ' ')
  if (!t) throw new BadRequestError('A reason needs some text.', 'saveReason()')
  if (t.length > 160) throw new BadRequestError('That reason is too long (160 characters max).', 'saveReason()')
  const sNo = stageNo == null || String(stageNo).trim() === '' ? null : Number(stageNo)
  if (sNo != null && (!Number.isFinite(sNo) || sNo < 1))
    throw new BadRequestError('stageNo must be a stage number, or blank for every stage.', 'saveReason()')

  return guardSetup(async () => {
    if (id) {
      const row = await CngReasonModel.findByPk(id)
      if (!row) throw new NotFoundError('That reason no longer exists.', 'saveReason()')
      await row.update({ kind: k, text: t, stage_no: sNo, active: !!active, sort_order: Number(sortOrder) || 0, updated_by: byUser || null })
      return { id: String(row._id), kind: k, text: t, stageNo: sNo, active: !!active }
    }
    const row = await CngReasonModel.create({
      kind: k,
      text: t,
      stage_no: sNo,
      active: !!active,
      sort_order: Number(sortOrder) || 0,
      updated_by: byUser || null,
    })
    return { id: String(row._id), kind: k, text: t, stageNo: sNo, active: !!active }
  }, 'saveReason()')
}

export const deleteReasonService = async (id) => {
  if (!isCngWriteEnabled()) return writeDisabledResult({ id: id || null })
  const n = await guardSetup(() => CngReasonModel.destroy({ where: { _id: String(id || '').trim() } }), 'deleteReason()')
  return { removed: n > 0 }
}