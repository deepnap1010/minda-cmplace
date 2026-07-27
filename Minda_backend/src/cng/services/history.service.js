// Minda_backend/src/cng/services/history.service.js
import ExcelJS from 'exceljs'
import { Op } from 'sequelize'
import {
  CngCylinderModel,
  CngStageRecordModel,
  CngMachineModel,
  CngDefectModel,
} from '../models/index.js'
import { stageName } from '../cng.constants.js'
import { userLines } from './cng.service.js'
import { LINE_ALL } from '../lineScope.js'

// Traceability reports. A cylinder's history already exists on screen one pipe at
// a time; what the plant needs for an audit or a customer complaint is the whole
// set in a file they can filter and keep.
//
// Both reports are built from cng_stage_record, because that is the table that
// actually records who did what and when. Deriving them from the cylinder row
// would only ever show where a pipe ENDED, which answers none of the questions
// these reports get opened for.

const asDate = (v) => {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

const fmt = (d) => {
  if (!d) return ''
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${p(dt.getDate())}/${p(dt.getMonth() + 1)}/${dt.getFullYear()} ${p(dt.getHours())}:${p(dt.getMinutes())}`
}

// Minutes between start and finish, blank while a stage is still running. Kept
// as a number so a spreadsheet can average it — a "12m" string cannot be summed,
// and this column exists to be summed.
const minutesBetween = (a, b) => {
  const s = asDate(a)
  const e = asDate(b)
  if (!s || !e) return null
  return Math.max(0, Math.round((e - s) / 60000))
}

// Shared filter: a window over the pipes, then the caller's line scope. Scope is
// applied here rather than after the fetch so an operator's export can never
// contain a line they are not allowed to see on screen.
const scopedCylinders = async ({ from, to, line, status, currentUser, limit = 20000 }) => {
  const where = {}
  const f = asDate(from)
  const t = asDate(to)
  if (f || t) {
    where.created_at = {}
    if (f) where.created_at[Op.gte] = f
    if (t) where.created_at[Op.lte] = t
  }
  if (status) where.status = String(status).trim()

  const ln = String(line || '').trim()
  const conds = []
  if (ln) conds.push({ [Op.or]: [{ line: ln }, { line: null }] })

  const scope = await userLines(currentUser)
  if (scope !== LINE_ALL && Array.isArray(scope) && scope.length) {
    conds.push({ [Op.or]: [{ line: { [Op.in]: scope } }, { line: null }] })
  }
  if (conds.length) where[Op.and] = conds

  return CngCylinderModel.findAll({ where, order: [['created_at', 'DESC']], limit })
}

// One row per pipe-per-stage: the pipe's whole journey, flat. Flat rather than
// nested because the file is opened in Excel and pivoted, and a nested shape
// would have to be flattened by hand before anyone could count anything.
export const pipeHistoryRows = async (opts = {}) => {
  const cyls = await scopedCylinders(opts)
  if (!cyls.length) return []

  const ids = cyls.map((c) => c.pipe_id)
  const [records, defects] = await Promise.all([
    CngStageRecordModel.findAll({
      where: { pipe_id: { [Op.in]: ids } },
      order: [['stage_no', 'ASC']],
    }),
    CngDefectModel.findAll({ where: { pipe_id: { [Op.in]: ids } } }),
  ])

  const recsByPipe = new Map()
  records.forEach((r) => {
    if (!recsByPipe.has(r.pipe_id)) recsByPipe.set(r.pipe_id, [])
    recsByPipe.get(r.pipe_id).push(r)
  })
  const defectByPipe = new Map()
  defects.forEach((d) => {
    if (!defectByPipe.has(d.pipe_id)) defectByPipe.set(d.pipe_id, d)
  })

  const rows = []
  for (const c of cyls) {
    const recs = recsByPipe.get(c.pipe_id) || []
    const defect = defectByPipe.get(c.pipe_id) || null
    if (!recs.length) {
      // A pipe that was cut but has not reached a station yet still belongs in a
      // traceability report — omitting it would make "cut today" and "in the
      // report" disagree, and that gap is exactly what an audit asks about.
      rows.push({
        pipeId: c.pipe_id,
        serial: c.serial_no ?? '',
        model: c.model ?? '',
        line: c.line ?? '',
        heat: c.heat_no ?? '',
        pipeStatus: c.status ?? '',
        stageNo: '',
        stage: '(not started)',
        machine: '',
        operator: '',
        startedAt: '',
        completedAt: '',
        minutes: null,
        result: '',
        reason: '',
      })
      continue
    }
    for (const r of recs) {
      rows.push({
        pipeId: c.pipe_id,
        serial: c.serial_no ?? '',
        model: c.model ?? '',
        line: c.line ?? '',
        heat: c.heat_no ?? '',
        pipeStatus: c.status ?? '',
        stageNo: r.stage_no,
        stage: r.stage_name || stageName(r.stage_no - 1) || `Stage ${r.stage_no}`,
        machine: r.machine_id ?? '',
        operator: r.operator_name || r.operator_id || '',
        startedAt: fmt(r.started_at),
        completedAt: fmt(r.completed_at),
        minutes: minutesBetween(r.started_at, r.completed_at),
        result: r.status ?? '',
        // The rejection reason lives on the stage record's values blob; the
        // defect row is the fallback for pipes rejected before that was kept.
        reason:
          (r.status === 'fail' && (r.values?.__reason?.[0] || defect?.reason)) || '',
      })
    }
  }
  return rows
}

// One row per stage record, from the machine's point of view: what each machine
// ran, for how long, and how it ended.
export const machineHistoryRows = async (opts = {}) => {
  const { machineId = '' } = opts
  const cyls = await scopedCylinders(opts)
  if (!cyls.length) return []

  const byPipe = new Map(cyls.map((c) => [c.pipe_id, c]))
  const where = { pipe_id: { [Op.in]: [...byPipe.keys()] } }
  const mId = String(machineId || '').trim()
  if (mId) where.machine_id = mId

  const [records, machines] = await Promise.all([
    CngStageRecordModel.findAll({ where, order: [['started_at', 'DESC']] }),
    CngMachineModel.findAll(),
  ])
  const nameOf = new Map(machines.map((m) => [m.machine_id, m.name || m.machine_id]))

  return records
    // A record with no machine is a manual station's work; it belongs in the pipe
    // report, not in a report about machines.
    .filter((r) => r.machine_id)
    .map((r) => {
      const c = byPipe.get(r.pipe_id)
      return {
        machine: nameOf.get(r.machine_id) || r.machine_id,
        machineId: r.machine_id,
        stageNo: r.stage_no,
        stage: r.stage_name || stageName(r.stage_no - 1) || `Stage ${r.stage_no}`,
        line: c?.line ?? '',
        pipeId: r.pipe_id,
        model: c?.model ?? '',
        operator: r.operator_name || r.operator_id || '',
        startedAt: fmt(r.started_at),
        completedAt: fmt(r.completed_at),
        minutes: minutesBetween(r.started_at, r.completed_at),
        result: r.status ?? '',
        reason: (r.status === 'fail' && r.values?.__reason?.[0]) || '',
      }
    })
}

const PIPE_COLS = [
  { header: 'Pipe ID', key: 'pipeId', width: 22 },
  { header: 'Serial', key: 'serial', width: 12 },
  { header: 'Model', key: 'model', width: 10 },
  { header: 'Line', key: 'line', width: 12 },
  { header: 'Heat No', key: 'heat', width: 12 },
  { header: 'Pipe status', key: 'pipeStatus', width: 12 },
  { header: 'Stage', key: 'stageNo', width: 7 },
  { header: 'Station', key: 'stage', width: 22 },
  { header: 'Machine', key: 'machine', width: 18 },
  { header: 'Operator', key: 'operator', width: 18 },
  { header: 'Started', key: 'startedAt', width: 18 },
  { header: 'Completed', key: 'completedAt', width: 18 },
  { header: 'Minutes', key: 'minutes', width: 9 },
  { header: 'Result', key: 'result', width: 12 },
  { header: 'Reason', key: 'reason', width: 28 },
]

const MACHINE_COLS = [
  { header: 'Machine', key: 'machine', width: 20 },
  { header: 'Stage', key: 'stageNo', width: 7 },
  { header: 'Station', key: 'stage', width: 22 },
  { header: 'Line', key: 'line', width: 12 },
  { header: 'Pipe ID', key: 'pipeId', width: 22 },
  { header: 'Model', key: 'model', width: 10 },
  { header: 'Operator', key: 'operator', width: 18 },
  { header: 'Started', key: 'startedAt', width: 18 },
  { header: 'Completed', key: 'completedAt', width: 18 },
  { header: 'Minutes', key: 'minutes', width: 9 },
  { header: 'Result', key: 'result', width: 12 },
  { header: 'Reason', key: 'reason', width: 28 },
]

export const historyColumns = (kind) => (kind === 'machine' ? MACHINE_COLS : PIPE_COLS)

export const historyRows = async (kind, opts) =>
  kind === 'machine' ? machineHistoryRows(opts) : pipeHistoryRows(opts)

// Excel. Returns a buffer — the controller owns the response headers, so this
// stays usable from a scheduled job or a test without faking a response object.
export const historyWorkbook = async (kind, opts = {}) => {
  const rows = await historyRows(kind, opts)
  const cols = historyColumns(kind)
  const wb = new ExcelJS.Workbook()
  wb.creator = 'JP Minda — CNG'
  wb.created = new Date()
  const ws = wb.addWorksheet(kind === 'machine' ? 'Machine history' : 'Pipe history')
  ws.columns = cols
  ws.getRow(1).font = { bold: true }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  rows.forEach((r) => ws.addRow(r))
  // Freeze the header and turn on filters: this file exists to be sorted and
  // pivoted, and a 20,000-row sheet without either is barely usable.
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  if (rows.length) {
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } }
  }
  return { buffer: await wb.xlsx.writeBuffer(), count: rows.length }
}