// Minda_backend/src/cng/services/checklist.service.js
import ExcelJS from 'exceljs'
import { CngChecklistTemplateModel, CngChecklistModel } from '../models/index.js'
import { UserModel } from '../../models/user.modal.js'
import { stageName } from '../cng.constants.js'
import { hasCheckedThisShift } from '../shiftWindow.js'
import { operatorStages } from '../operatorScope.js'
import { BadRequestError, NotFoundError } from '../../utils/errorHandler.js'
import { isSetupError, setupMessage } from '../setupErrors.js'

// Does this operator need to run the shift-start machine validation right now?
// Only single-stage operators are gated; admins/supervisors are not.
export const checklistStatusService = (currentUser) => {
  const stages = operatorStages(currentUser)
  if (stages === 'all' || !Array.isArray(stages) || stages.length === 0) {
    return { required: false, stageNo: null, shift: currentUser?.shift || null }
  }
  const stageNo = stages[0]
  const required = !hasCheckedThisShift(currentUser?.cng_last_check_at, currentUser?.shift)
  return {
    required,
    stageNo,
    stageName: stageName(stageNo - 1),
    shift: currentUser?.shift || null,
  }
}

// Store one submission and mark the operator as validated for this shift.
export const submitChecklistService = async (currentUser, body = {}) => {
  const stageNo = Number(body.stageNo)
  if (!stageNo) throw new BadRequestError('stageNo is required', 'submitChecklist()')
  const submitted = Array.isArray(body.items) ? body.items : []
  if (!submitted.length) throw new BadRequestError('checklist items are required', 'submitChecklist()')

  // Re-derive the form from the TEMPLATE and score against that, not against the
  // limits (or the `ok` flag) the client sent. Otherwise a caller could post
  // min/max of its own — or ok:true outright — and a failing machine would sign
  // in clean. The client is trusted for the ANSWERS only; the questions and the
  // spec are ours. Matched by label, which is what the operator actually saw.
  const { items: spec } = await templateForStage(stageNo)
  const answerFor = new Map(submitted.map((it) => [String(it?.label ?? '').trim(), it]))
  const items = spec.map((f) => {
    const got = answerFor.get(f.label)
    if (f.type === 'number') {
      const v = got?.value == null || String(got.value).trim() === '' ? null : Number(got.value)
      const val = Number.isFinite(v) ? v : null
      const ok =
        val != null &&
        (f.min == null || val >= f.min) &&
        (f.max == null || val <= f.max)
      return { label: f.label, type: 'number', unit: f.unit, min: f.min, max: f.max, value: val, ok }
    }
    const answer = got?.answer === true
    return { label: f.label, type: 'bool', answer, ok: answer }
  })

  // pass = every bool answered true + every numeric reading in range
  const passed = items.every((it) => it.ok === true)
  const now = new Date()

  const rec = await CngChecklistModel.create({
    user_id: currentUser?._id || null,
    user_name: currentUser?.full_name || null,
    user_code: currentUser?.user_id || null,
    stage_no: stageNo,
    stage_name: stageName(stageNo - 1),
    shift: currentUser?.shift || null,
    plant_id: currentUser?.employee_plant || null,
    passed,
    items,
    submitted_at: now,
  })

  if (currentUser?._id) {
    await UserModel.update({ cng_last_check_at: now }, { where: { _id: currentUser._id } })
  }
  return { id: String(rec._id), stageNo, shift: currentUser?.shift || null, passed, submittedAt: now }
}

// Build an .xlsx of submissions (newest first). Pass a plantId to restrict to a
// single plant (plant admin); null returns every plant (super admin).
// One row-builder for BOTH the .xlsx export and the in-browser viewer — if the
// sheet and the screen fetched separately they would eventually disagree, and a
// disagreement in an audit artefact is worse than either being wrong alone.
export const listChecklistsService = async (plantId = null, limit = 500) => {
  const where = plantId ? { plant_id: plantId } : {}
  const rows = await CngChecklistModel.findAll({
    where,
    order: [['submitted_at', 'DESC']],
    limit: Math.min(Number(limit) || 500, 5000),
  })
  return rows.map((r) => ({
    id: r._id,
    submittedAt: r.submitted_at || null,
    operator: r.user_name || '',
    empCode: r.user_code || '',
    stageNo: r.stage_no ?? null,
    stageName: r.stage_name || '',
    shift: r.shift || '',
    passed: Boolean(r.passed),
    machineId: r.machine_id || null,
    // raw items — the viewer renders answers itself (number vs yes/no, OUT OF SPEC)
    items: r.items || [],
  }))
}

export const exportChecklistsService = async (plantId = null) => {
  const where = plantId ? { plant_id: plantId } : {}
  const rows = await CngChecklistModel.findAll({ where, order: [['submitted_at', 'DESC']], limit: 5000 })

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('CNG Machine Checklists')
  ws.columns = [
    { header: 'Submitted At', key: 'at', width: 22 },
    { header: 'Operator', key: 'op', width: 26 },
    { header: 'Emp Code', key: 'code', width: 14 },
    { header: 'Stage', key: 'stage', width: 24 },
    { header: 'Shift', key: 'shift', width: 8 },
    { header: 'Result', key: 'result', width: 10 },
    { header: 'Checklist (item = answer)', key: 'details', width: 140 },
  ]
  ws.getRow(1).font = { bold: true }

  for (const r of rows) {
    const details = (r.items || [])
      .map((it) => {
        const ans =
          it.type === 'number'
            ? `${it.value ?? '—'}${it.unit ? ' ' + it.unit : ''}`
            : it.answer
              ? 'True'
              : 'False'
        return `${it.label} = ${ans}${it.ok === false ? ' (OUT OF SPEC)' : ''}`
      })
      .join('  |  ')
    ws.addRow({
      at: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-IN') : '',
      op: r.user_name || '',
      code: r.user_code || '',
      stage: r.stage_no ? `S${r.stage_no} · ${r.stage_name || ''}` : '',
      shift: r.shift || '',
      result: r.passed ? 'PASS' : 'FAIL',
      details,
    })
  }

  const buffer = await wb.xlsx.writeBuffer()
  return { buffer, filename: 'cng-machine-checklists.xlsx' }
}

/* ---------------- checklist TEMPLATES (admin-editable form builder) ---------------- */
// The definition of each stage's shift-start form. Submissions (above) keep their
// own copy of what was filled, so editing a template never rewrites history.

const B = (label) => ({ label, type: 'bool' })

// The forms the app shipped with. A stage with no admin-saved template falls back
// to these, so this feature changes nothing until someone edits a form.
const DEFAULT_TEMPLATES = {
  1: [
    B('Blade changing frequency counter with alarm'),
    B('Stopper implemented for pipe cutting length control'),
    B('Ensure sensor working condition after butting with stopper only'),
    B('Cutting torch centring'),
    { label: 'Cutting torch distance', type: 'number', unit: 'mm', min: 0, max: 50 },
    B('Torch nozzle cleaning'),
  ],
  2: [
    B('Air, PNG, Oxygen & DA pressure down alarm if down'),
    B('Machine will not run if job temperature is below specification (Keyence interlocking)'),
    B('Roller operation counter with alarm'),
    B('Insert operation counter with alarm'),
    B('Vibration sensor for cutting torch working'),
    B('Reheating prevention (part ejection confirmation sensor)'),
    { label: 'Job temperature when leaving IHF (pyrometer & Keyence)', type: 'number', unit: '°C', min: 1000, max: 1200 },
    { label: 'Job temperature when entering chuck (pyrometer & Keyence)', type: 'number', unit: '°C', min: 900, max: 1000 },
    B('Magnetic reed switch for C.T. FRW/REV working'),
    B('Proximity sensor for job clamp/declamp working'),
  ],
  3: [
    B('Machine guards in place and undamaged'),
    B('Fixture / clamp holding condition OK'),
    B('Tooling condition checked (wear / damage)'),
    B('Work area clean, no obstruction'),
  ],
}
DEFAULT_TEMPLATES[4] = DEFAULT_TEMPLATES[3]
DEFAULT_TEMPLATES[5] = DEFAULT_TEMPLATES[2]

const num = (x) => {
  if (x == null || String(x).trim() === '') return null
  const n = Number(x)
  return Number.isFinite(n) ? n : null
}

// Normalise an admin-submitted field list. Anything unusable is REFUSED rather
// than silently dropped: a checkpoint the operator can't answer, or a range that
// can never pass, looks like a working check while catching nothing.
export const cleanTemplateItems = (list) => {
  if (!Array.isArray(list)) throw new BadRequestError('items must be a list', 'saveChecklistTemplate()')
  const out = []
  for (const raw of list) {
    const label = String(raw?.label ?? '').trim()
    if (!label) throw new BadRequestError('Every checkpoint needs a label.', 'saveChecklistTemplate()')
    if (label.length > 255)
      throw new BadRequestError(`Checkpoint "${label.slice(0, 40)}…" is too long (255 characters max).`, 'saveChecklistTemplate()')
    const type = raw?.type === 'number' ? 'number' : 'bool'
    if (type === 'bool') {
      out.push({ label, type })
      continue
    }
    const min = num(raw?.min)
    const max = num(raw?.max)
    if (min != null && max != null && min > max)
      throw new BadRequestError(`"${label}": minimum ${min} is above maximum ${max}.`, 'saveChecklistTemplate()')
    const item = { label, type, unit: String(raw?.unit ?? '').trim().slice(0, 20) || undefined }
    if (min != null) item.min = min
    if (max != null) item.max = max
    out.push(item)
  }
  if (!out.length) throw new BadRequestError('A form needs at least one checkpoint.', 'saveChecklistTemplate()')
  return out
}

// The form for one stage: admin template if saved, else the built-in default.
export const templateForStage = async (stageNo) => {
  const n = Number(stageNo)
  const row = await CngChecklistTemplateModel.findOne({ where: { stage_no: n } })
  const items = Array.isArray(row?.items) ? row.items : []
  return {
    stageNo: n,
    items: items.length ? items : DEFAULT_TEMPLATES[n] || [],
    isCustom: items.length > 0,
  }
}

// Every stage's form, for the admin builder.
export const listChecklistTemplates = async (stageNos = []) => {
  const rows = await CngChecklistTemplateModel.findAll()
  const byStage = new Map(rows.map((r) => [Number(r.stage_no), r.items || []]))
  const stages = stageNos.length ? stageNos : Object.keys(DEFAULT_TEMPLATES).map(Number)
  return stages.map((n) => {
    const own = byStage.get(n) || []
    return { stageNo: n, items: own.length ? own : DEFAULT_TEMPLATES[n] || [], isCustom: own.length > 0 }
  })

  return {
    forms: forms.map((f) => ({
      id: String(f._id),
      name: f.name,
      items: f.items || [],
      stages: stagesFor(f._id),
    })),
    stages,
    // True when the tables EXIST — not when they happen to hold rows. A fresh
    // install with no forms yet is ready; a missing table is not.
    ready: f.ok && a.ok,
  }
}

// ---- writes are NOT fail-soft ----
// Silently "succeeding" on a save that stored nothing is worse than an error:
// the admin walks away believing the floor is configured. A missing table is
// reported plainly, with the command that fixes it.
  'The checklist form tables are from an older version. Drop them and re-run the setup: ' +
  'DROP TABLE cng_checklist_stage_form; DROP TABLE cng_checklist_template; ' +
  'then npm run cng:checklist-template-setup'

// Create or update a named form. body: { id?, name, items }
export const saveChecklistTemplate = async ({ id = '', name = '', items, byUser = '' } = {}) => {
  const label = String(name || '').trim()
  if (!label) throw new BadRequestError('The form needs a name.', 'saveChecklistTemplate()')
  if (label.length > 120)
    throw new BadRequestError('Form name is too long (120 characters max).', 'saveChecklistTemplate()')
  const clean = cleanTemplateItems(items)
  try {
    if (id) {
      const row = await CngChecklistTemplateModel.findByPk(id)
      if (!row) throw new NotFoundError('That form no longer exists.', 'saveChecklistTemplate()')
      row.name = label
      row.items = clean
      row.updated_by = byUser || null
      await row.save()
      return { id: String(row._id), name: label, items: clean }
    }
    const row = await CngChecklistTemplateModel.create({
      name: label,
      items: clean,
      updated_by: byUser || null,
    })
    return { id: String(row._id), name: label, items: clean }
  } catch (e) {
    if (isSetupError(e)) throw new BadRequestError(setupMessage(e), 'saveChecklistTemplate()')
    throw e
  }
}

// Reset a stage back to the built-in form.
export const resetChecklistTemplate = async (stageNo) => {
  const n = Number(stageNo)
  if (!Number.isFinite(n) || n < 1)
    throw new BadRequestError('A valid stageNo is required', 'assignChecklistTemplate()')
  const tid = String(templateId || '').trim()
  try {
    if (!tid) {
      await CngChecklistStageFormModel.destroy({ where: { stage_no: n } })
      return { stageNo: n, formId: null }
    }
    const form = await CngChecklistTemplateModel.findByPk(tid)
    if (!form) throw new NotFoundError('That form no longer exists.', 'assignChecklistTemplate()')
    const [row, created] = await CngChecklistStageFormModel.findOrCreate({
      where: { stage_no: n },
      defaults: { stage_no: n, template_id: tid, updated_by: byUser || null },
    })
    if (!created) {
      row.template_id = tid
      row.updated_by = byUser || null
      await row.save()
    }
    return { stageNo: n, formId: tid, formName: form.name }
  } catch (e) {
    if (isSetupError(e)) throw new BadRequestError(setupMessage(e), 'assignChecklistTemplate()')
    throw e
  }
}

// Delete a form. Any stage holding it falls back to its built-in form, so the
// assignment rows go too — a dangling pointer would look assigned and behave
// unassigned.
export const resetChecklistTemplate = async (id) => {
  const tid = String(id || '').trim()
  if (!tid) throw new BadRequestError('A form id is required', 'deleteChecklistTemplate()')
  try {
    await CngChecklistStageFormModel.destroy({ where: { template_id: tid } })
    const n = await CngChecklistTemplateModel.destroy({ where: { _id: tid } })
    return { removed: n > 0 }
  } catch (e) {
    if (isSetupError(e)) throw new BadRequestError(setupMessage(e), 'deleteChecklistTemplate()')
    throw e
  }
}