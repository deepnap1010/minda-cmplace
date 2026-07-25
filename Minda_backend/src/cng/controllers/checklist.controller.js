// Minda_backend/src/cng/controllers/checklist.controller.js
import { AsyncHandler } from '../../utils/asyncHandler.js'
import {
  checklistStatusService,
  submitChecklistService,
  exportChecklistsService,
  listChecklistsService,
  listChecklistTemplates,
  saveChecklistTemplate,
  resetChecklistTemplate as resetChecklistTemplateService,
  assignChecklistTemplate,
} from '../services/checklist.service.js'
import { userScope } from '../../utils/plantScope.js'

// GET /cng/checklist/status — does the logged-in operator need to validate now?
export const getChecklistStatus = AsyncHandler(async (req, res) => {
  const result = await checklistStatusService(req.currentUser)
  res.status(200).json({ message: 'ok', ...result })
})

// POST /cng/checklist/submit — store the operator's shift-start validation.
export const submitChecklist = AsyncHandler(async (req, res) => {
  const result = await submitChecklistService(req.currentUser, req.body || {})
  res.status(201).json({ message: 'checklist submitted', ...result })
})

// GET /cng/checklist/list — the SAME submissions as the .xlsx, as JSON for the
// in-browser viewer. Same gate and the same plant scoping as the export: a
// plant admin sees only their plant either way.
export const getChecklists = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser)
  if (scope.level === 'none') {
    res.status(403).json({ message: 'You are not allowed to view checklist submissions' })
    return
  }
  const plantId = scope.level === 'plant' ? scope.plantId : null
  const data = await listChecklistsService(plantId, req.query.limit)
  res.status(200).json({ data })
})

// GET /cng/checklist/export — .xlsx of submissions.
//   super admin -> every plant's submissions; plant admin -> only their plant's.
export const exportChecklists = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser)
  if (scope.level === 'none') {
    res.status(403).json({ message: 'You are not allowed to download the checklist sheet' })
    return
  }
  const plantId = scope.level === 'plant' ? scope.plantId : null
  const { buffer, filename } = await exportChecklistsService(plantId)
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.status(200).send(Buffer.from(buffer))
})

// ---- checklist form builder (admin) ----

// GET /cng/checklist-template — every stage's form (admin builder + operator modal).
export const getChecklistTemplates = AsyncHandler(async (req, res) => {
  const stageNo = req.query.stageNo ? [Number(req.query.stageNo)] : [];
  const data = await listChecklistTemplates(stageNo);
  res.status(200).json({ message: "ok", data });
});

// PUT /cng/checklist-template — save one stage's form.
// Body: { stageNo, items: [{ label, type:'bool'|'number', unit?, min?, max? }] }
export const setChecklistTemplate = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to edit checklist forms" });
    return;
  }
  const { id, name, items } = req.body || {};
  const data = await saveChecklistTemplate({
    id,
    name,
    items,
    byUser: req.currentUser?.user_id || req.currentUser?.full_name || "",
  });
  res.status(200).json({ message: "Checklist form saved", ...data });
});

// DELETE /cng/checklist-template/:stageNo — back to the built-in form.
export const resetChecklistTemplate = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to edit checklist forms" });
    return;
  }
  const data = await resetChecklistTemplateService(req.params.stageNo);
  res.status(200).json({ message: "Checklist form reset", ...data });
});


// PUT /cng/checklist-template/assign — point a stage at a form (blank templateId
// unassigns, putting the stage back on its built-in form). Several stages may
// share one form. Body: { stageNo, templateId }
export const assignChecklistForm = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to edit checklist forms" });
    return;
  }
  const { stageNo, templateId } = req.body || {};
  const data = await assignChecklistTemplate({
    stageNo,
    templateId,
    byUser: req.currentUser?.user_id || req.currentUser?.full_name || "",
  });
  res.status(200).json({ message: "Form assigned", ...data });
});