import { CngStageRecordModel } from './models/index.js'

// ============================================================================
// Derived per-pipe metrics + operator alerts, computed from the live machine
// telemetry WHILE an operator is working a pipe at a machine stage
// (Bottom Spinning = 2, Neck Spinning = 5).
//
// Storage split (as specified):
//   • RAW readings stay in machine history (cng_machine_reading).
//   • These DERIVED values are stored ON THE PIPE — in its stage record, which
//     is the pipe's per-stage history (surfaced in the cylinder trace).
//
// Per-reading rules (key is matched case-insensitively):
//   IHF   (key contains "ihf")  → store the PEAK (max) reading.
//                                 Alert if a reading is < 1000 or > 1200.
//   SPG   (key contains "spg")  → store the FIRST reading once it climbs > 900.
//                                 Alert if a reading is < 900 or > 1000.
//   other (gas, pressure, O2…)  → store the AVERAGE over the work window.
// ============================================================================

// 1-based stage numbers that run a machine + these metrics.
const METRIC_STAGES = new Set([2, 5])
export const isMetricStage = (stageNo) => METRIC_STAGES.has(Number(stageNo))

// thresholds
const IHF_MIN = 1000
const IHF_MAX = 1200
const SPG_ENTRY = 900 // the value SPG Chuck must climb above to be "captured"
const SPG_MIN = 900
const SPG_MAX = 1000

const toNum = (v) => {
  const n = parseFloat(Array.isArray(v) ? v[0] : v && typeof v === 'object' ? v.value : v)
  return Number.isFinite(n) ? n : null
}
const classify = (key) => {
  const k = String(key).toLowerCase()
  if (k.includes('ihf')) return 'ihf'
  if (k.includes('spg')) return 'spg'
  return 'avg'
}
const round2 = (n) => Math.round(n * 100) / 100
const mkAlert = (reading, value, level, message, at) => ({ reading, value, level, message, at })

// Pure per-reading alert check (IHF + SPG Chuck bands only). Independent of any
// pipe/processing state — every reading is evaluated, so idle out-of-band values
// (e.g. IHF below 1000) flag too. Returns the list of violations in this batch.
export function evaluateAlerts(data = {}, at = null) {
  const atISO = at instanceof Date ? at.toISOString() : at || null
  const alerts = []
  for (const [key, raw] of Object.entries(data)) {
    if (String(key).startsWith('__')) continue
    const v = toNum(raw)
    if (v == null) continue
    switch (classify(key)) {
      case 'ihf':
        if (v < IHF_MIN) alerts.push(mkAlert(key, v, 'low', `IHF ${v} is below ${IHF_MIN}`, atISO))
        else if (v > IHF_MAX) alerts.push(mkAlert(key, v, 'high', `IHF ${v} is above ${IHF_MAX}`, atISO))
        break
      case 'spg':
        if (v < SPG_MIN) alerts.push(mkAlert(key, v, 'low', `SPG Chuck ${v} is below ${SPG_MIN}`, atISO))
        else if (v > SPG_MAX) alerts.push(mkAlert(key, v, 'high', `SPG Chuck ${v} is above ${SPG_MAX}`, atISO))
        break
      default:
        break
    }
  }
  return alerts
}

// Fold one telemetry batch into the running accumulator.
//   prevAcc: { ihf:{key,peak}, spg:{key,first,at}, avg:{ key:{sum,count} } }
// Returns { acc, display, alerts } where `display` is the clean labelled values
// written onto the pipe and `alerts` are the NEW violations from this batch.
export function foldMetrics(prevAcc = {}, data = {}, at = null) {
  const acc = {
    ihf: prevAcc.ihf ? { ...prevAcc.ihf } : null,
    spg: prevAcc.spg ? { ...prevAcc.spg } : null,
    avg: { ...(prevAcc.avg || {}) },
  }
  const atISO = at instanceof Date ? at.toISOString() : at || null
  // band violations for this batch — same rule used for the machine-history flag
  const alerts = evaluateAlerts(data, at)

  for (const [key, raw] of Object.entries(data)) {
    if (String(key).startsWith('__')) continue
    const v = toNum(raw)
    if (v == null) continue

    switch (classify(key)) {
      case 'ihf':
        acc.ihf = { key, peak: acc.ihf ? Math.max(acc.ihf.peak, v) : v }
        break
      case 'spg':
        if (!acc.spg) acc.spg = { key, first: null, at: null }
        if (acc.spg.first == null && v > SPG_ENTRY) {
          acc.spg.first = v
          acc.spg.at = atISO
        }
        break
      default: {
        const cur = acc.avg[key] || { sum: 0, count: 0 }
        acc.avg[key] = { sum: cur.sum + v, count: cur.count + 1 }
      }
    }
  }

  // clean, labelled values written onto the pipe's stage record
  const display = {}
  if (acc.ihf) display['IHF Peak'] = [acc.ihf.peak, '']
  if (acc.spg) display['SPG Chuck'] = [acc.spg.first == null ? '—' : acc.spg.first, '']
  for (const [key, { sum, count }] of Object.entries(acc.avg))
    if (count > 0) display[`${key} (avg)`] = [round2(sum / count), '']

  return { acc, display, alerts }
}

// Fold a live reading into the pipe currently being worked at this stage (its
// in-progress stage record). Returns { pipeId, alerts } or null when no pipe is
// being worked here. Best-effort — telemetry ingestion never fails on this.
// When a machineId is given (the machine that posted the reading), attribute to
// the pipe running ON THAT machine, so two machines sharing a stage (after a
// conversion) don't cross-fold each other's telemetry. Falls back to a
// machine-agnostic (legacy, null machine_id) in-progress record.
export async function applyPipeMetrics(stageNo, data, at, machineId = null) {
  const base = { stage_no: Number(stageNo), status: 'in-progress' }
  let rec = null
  if (machineId) {
    rec =
      (await CngStageRecordModel.findOne({ where: { ...base, machine_id: machineId } })) ||
      (await CngStageRecordModel.findOne({ where: { ...base, machine_id: null } }))
  } else {
    rec = await CngStageRecordModel.findOne({ where: base })
  }
  if (!rec) return null

  const values = rec.values || {}
  const { acc, display, alerts } = foldMetrics(values.__metrics, data, at)
  const log = [...(values.__alertLog || []), ...alerts].slice(-30)
  // __metrics = accumulator · __alertState = current batch's violations
  // (self-clearing) · __alertLog = recent violation history (capped)
  rec.values = { ...values, ...display, __metrics: acc, __alertState: alerts, __alertLog: log }
  await rec.save()
  return { pipeId: rec.pipe_id, alerts }
}
