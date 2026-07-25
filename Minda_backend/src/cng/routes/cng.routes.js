// Minda_backend/src/cng/routes/cng.routes.js
import { Router } from 'express'
import {
  getDashboard,
  getCylinders,
  getCylinderTrace,
  getMachines,
  saveMachine,
  reassignMachine,
  switchOperation,
  getOperatorAssignments,
  saveOperatorAssignment,
  deleteOperatorAssignment,
  getOperators,
  getMyAssignment,
  deleteMachine,
  getDefects,
  cuttingEntry,
  getNextSerial,
  getSerialConfig,
  setSerialConfig,
  deleteSerialModel,
  getLines,
  setLine,
  deleteLine,
  startStage,
  completeStage,
  rejectStage,
  getStageQueue,
  getStageHistory,
  getMachineReadings,
  getStages,
  addStage,
  updateStage,
  deleteStage,
  claimQueue,
  releaseQueue,
  pauseStage,
  resumeStage,
  getBladeStatus,
  logBladeChange,
  exportBladeChecksheet,
  getCurrentShift,
  setShiftConfig,
  setCngPlant,
  getReasons,
  getAllReasons,
  setReason,
  deleteReason,
  getOperatorLines,
  setOperatorLine,
  deleteOperatorLine,
} from '../controllers/cng.controller.js'
import { getHistoryReport } from '../controllers/history.controller.js'
import {
  getChecklistStatus,
  submitChecklist,
  exportChecklists,
  getChecklists,
  getChecklistTemplates,
  setChecklistTemplate,
  resetChecklistTemplate,
  assignChecklistForm,
} from '../controllers/checklist.controller.js'

// Authenticated CNG read routes. Mounted in src/routes.js under
// `routes.use('/cng', Authorization, cngRoutes)` so they reuse the existing
// auth middleware. (The unauthenticated /cng/ingest is mounted separately.)
const router = Router()

router.get('/dashboard', getDashboard)
// The line itself. Readable by everyone (the operator UI needs stage names);
// writes are admin-gated in the controller. Stages can only be APPENDED —
// stage_no is baked into pipe history, so renumbering is refused server-side.
router.get('/stages', getStages)
router.post('/stages', addStage) // append to the end (admin only)
router.put('/stages/:stageNo', updateStage) // name / type / form / animation (admin only)
router.delete('/stages/:stageNo', deleteStage) // last + untouched only (admin only)
router.get('/next-serial', getNextSerial) // next per-model serial to preview in the cut form
router.get('/serial-config', getSerialConfig) // model registry (prefix + next serials)
router.put('/serial-config', setSerialConfig) // add/edit a model (admin only)
router.delete('/serial-config/:model', deleteSerialModel) // remove a model (admin only)
router.get('/lines', getLines) // production-line registry (Suzuki, Tata, …)
router.put('/lines', setLine) // add/edit a line (admin only)
router.delete('/lines/:name', deleteLine) // remove a line (admin only)
router.get('/cylinders', getCylinders)
router.post('/cylinders', cuttingEntry) // Pipe Cutting entry (composes the Pipe ID)
// Pipe Cutting blade change: running status per line, operator confirmation
// (name stamped from the session), and the .xlsx checksheet export.
router.get('/blade/status', getBladeStatus)
router.post('/blade/change', logBladeChange)
router.get('/blade/checksheet', exportBladeChecksheet)
// Which of the plant's configured shifts is live now — auto-selects the shift in
// the cutting form (rolls over at shift boundaries).
// Admin-editable shift-start validation forms (the operator modal renders these).
router.get('/checklist-template', getChecklistTemplates)
router.put('/checklist-template', setChecklistTemplate)
router.put('/checklist-template/assign', assignChecklistForm)
router.delete('/checklist-template/:stageNo', resetChecklistTemplate)
router.get('/shift/current', getCurrentShift)
// Set the plant's shift timings from inside CNG (admin only) — writes the same
// plant.shifts that Company settings edits.
router.put('/shift/config', setShiftConfig)
// Which plant the CNG floor runs on — the deterministic answer to "whose shifts?"
router.put('/plant', setCngPlant)
// Pause / reject reasons — the operator reads, the admin manages.
// Traceability exports — ?kind=pipe|machine & ?format=json|xlsx|pdf
router.get('/reports/history', getHistoryReport)
router.get('/reasons', getReasons)
router.get('/reasons/all', getAllReasons)
router.put('/reasons', setReason)
router.delete('/reasons/:id', deleteReason)
// CNG operator -> line scoping (admin). The Employee module owns the account and
// its role; this owns which LINE the operator works, and every CNG list/write is
// filtered by it (see lineScope.js).
router.get('/operator-lines', getOperatorLines)
router.put('/operator-lines', setOperatorLine)
router.delete('/operator-lines', deleteOperatorLine)
router.get('/cylinders/:pipeId/trace', getCylinderTrace)
router.post('/cylinders/:pipeId/start', startStage) // operator starts work at a stage
router.post('/cylinders/:pipeId/complete', completeStage) // complete -> next stage
router.post('/cylinders/:pipeId/reject', rejectStage) // reject with reason
router.get('/stages/:stageNo/queue', getStageQueue) // pipes waiting at a station
router.get('/stages/:stageNo/history', getStageHistory) // pipes that passed this station (+recorded values)
// Queue splitting between two machines at one station (e.g. a spinning machine
// converted in to help clear a backlog). Operator-facing.
router.post('/stages/:stageNo/claim', claimQueue) // take the queue from a pipe onward
router.post('/stages/:stageNo/release', releaseQueue) // hand back what isn't started
// Park a pipe mid-operation without blocking the station, and pick it up later.
// A paused pipe stays at its stage — pause is a status, not a place.
router.post('/stages/:stageNo/pause', pauseStage)
router.post('/stages/:stageNo/resume', resumeStage)
router.get('/machines', getMachines)
// NOTE: POST /cng/machines is the device (API-key) registration route in
// routes.js, so the admin editor uses PUT to avoid shadowing it.
router.put('/machines', saveMachine) // add/edit a machine's name/stage/line (admin only)
router.post('/machines/:machineId/reassign', reassignMachine) // convert to another stage (admin only)
router.post('/machines/:machineId/operation', switchOperation) // operator: switch spinning operation (Bottom↔Neck)

// Operator <-> machine assignment. Planning data, not a lock: the console uses
// it to route people to their station; records are stamped from the session
// either way. GET/POST/DELETE are admin-gated in the controller; /my-assignment
// is for whoever is logged in.
router.get('/operator-assignments', getOperatorAssignments)
router.post('/operator-assignments', saveOperatorAssignment)
router.delete('/operator-assignments/:id', deleteOperatorAssignment)
router.get('/operators', getOperators) // employee dropdown (admin)
router.get('/my-assignment', getMyAssignment)
router.delete('/machines/:machineId', deleteMachine) // remove a machine (admin only)
router.get('/machines/:machineId/readings', getMachineReadings)
router.get('/defects', getDefects)

// Shift-start machine-validation checklist (operator gate + admin export).
router.get('/checklist/status', getChecklistStatus)
router.post('/checklist/submit', submitChecklist)
router.get('/checklist/list', getChecklists) // same rows as the sheet, for the browser (admin)
router.get('/checklist/export', exportChecklists) // admin only (enforced in controller)

export default router