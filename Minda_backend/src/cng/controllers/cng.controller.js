// Minda_backend/src/cng/controllers/cng.controller.js
import ExcelJS from "exceljs";
import { AsyncHandler } from "../../utils/asyncHandler.js";
import * as svc from "../services/cng.service.js";
import { userScope } from "../../utils/plantScope.js";

// The session identity we stamp into records. Taken from req.currentUser (set
// by the Authorization middleware) — NEVER from the request body, where any
// client could claim to be anyone.
const sessionOperatorId = (req) => req.currentUser?.user_id || req.currentUser?.email || "";
const sessionOperatorName = (req) => req.currentUser?.full_name || req.currentUser?.user_id || "";

// SERVER-SIDE station lock. The console greys out foreign stages, but a
// browser is not an integrity boundary — a direct POST reached these handlers
// with no stage check at all, so "locked" stages were only decoratively
// locked. Operable = role grants ∪ assigned machines (svc.userOperableStages);
// admins and /cng/live holders pass as 'all'.
const assertStageOperable = async (req, stageNo) => {
  const ok = await svc.canOperateStage(req.currentUser, stageNo);
  if (!ok) {
    const e = new Error(
      `Stage ${stageNo} is not your station — your role/assignment covers other stages. Ask the admin for access or an assignment here.`,
    );
    e.statusCode = 403;
    throw e;
  }
};

// Returns the exact shapes the frontend useCng hooks consume (top-level
// data / pagination / summary), plus a harmless `message` per house style.

export const getDashboard = AsyncHandler(async (req, res) => {
  const result = await svc.getDashboard(req.currentUser);
  res.status(200).json({ message: "ok", ...result });
});

export const getCylinders = AsyncHandler(async (req, res) => {
  const { search = "", status = "", page = 1, limit = 8, from = "", to = "", alertsOnly = "" } = req.query;
  const result = await svc.listCylinders({ search, status, page, limit, from, to, alertsOnly }, req.currentUser);
  res.status(200).json({ message: "ok", ...result });
});

export const getCylinderTrace = AsyncHandler(async (req, res) => {
  const result = await svc.getCylinderTrace(req.params.pipeId);
  if (!result) {
    res.status(404).json({ message: "Cylinder not found" });
    return;
  }
  res.status(200).json({ message: "ok", ...result });
});

export const getMachines = AsyncHandler(async (req, res) => {
  const result = await svc.listMachines(req.currentUser);
  res.status(200).json({ message: "ok", ...result });
});

// Device-facing (API-key auth, mounted at POST /cng/machines in routes.js):
// register/update one or many machines from a PLC/SAP push. No user session.
export const registerMachines = AsyncHandler(async (req, res) => {
  const result = await svc.registerMachines(req.body);
  res.status(201).json({ message: `${result.created} created, ${result.updated} updated`, ...result });
});

// Create or edit a machine's registry fields (name / stage / line). Super admin
// or plant admin only. Body: { machineId, name?, stageNo?, line? }. Does not
// disturb live telemetry state — safe to edit a running machine.
export const saveMachine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage machines" });
    return;
  }
  const result = await svc.saveMachineService(req.body || {});
  res.status(result.created ? 201 : 200).json({ message: result.created ? "Machine added" : "Machine saved", ...result });
});

// POST /cng/machines/:machineId/reassign — convert/re-task a machine to another
// stage (or revert it home). Super admin or plant admin only. Body: { toStageNo, reason }.
export const reassignMachine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to convert machines" });
    return;
  }
  const { toStageNo, reason } = req.body || {};
  const by = req.currentUser?.name || req.currentUser?.email || req.currentUser?.user_id || "";
  const result = await svc.reassignMachineService({ machineId: req.params.machineId, toStageNo, reason, by });
  res.status(200).json({ message: "Machine converted", ...result });
});

// POST /cng/machines/:machineId/operation — operator-facing switch of a SPINNING
// machine between the two spinning operations (Bottom ↔ Neck). Any logged-in
// operator may do it; the service restricts it to spinning stages. Body: { toStageNo }.
export const switchOperation = AsyncHandler(async (req, res) => {
  const { toStageNo } = req.body || {};
  const by = req.currentUser?.name || req.currentUser?.email || req.currentUser?.user_id || "";
  const result = await svc.reassignMachineService({
    machineId: req.params.machineId,
    toStageNo,
    reason: "operator switch",
    by,
    spinningOnly: true,
  });
  res.status(200).json({ message: "Operation switched", ...result });
});

// DELETE /cng/machines/:machineId — remove a machine from the registry.
export const deleteMachine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage machines" });
    return;
  }
  const ok = await svc.deleteMachineService(req.params.machineId);
  res.status(200).json({ message: ok ? "Machine removed" : "Machine not found" });
});

export const getDefects = AsyncHandler(async (_req, res) => {
  const data = await svc.listDefects();
  res.status(200).json({ message: "ok", data });
});

// ---- operator flow (session-auth): start a pipe, advance it, read machine history ----

// POST /cng/cylinders — Pipe Cutting entry: compose the Pipe ID + cut the pipe.
export const cuttingEntry = AsyncHandler(async (req, res) => {
  await assertStageOperable(req, 1); // cutting is stage 1 by definition
  const body = { ...(req.body || {}) };
  // Free-text display name defaults to the logged-in person; the durable
  // identity (operator_id) is stamped separately from the session below.
  if (body.assignedOperator == null || String(body.assignedOperator).trim() === "")
    body.assignedOperator = sessionOperatorName(req);
  const result = await svc.cuttingEntry(body, sessionOperatorId(req), req.currentUser);
  res.status(201).json({ message: `Pipe ${result.pipeId} cut`, ...result });
});

// GET /cng/next-serial?model=60 — the next serial to preview in the cut form
// (the prefix follows the model: 60→V, 55→TK, 65→C).
export const getNextSerial = AsyncHandler(async (req, res) => {
  const result = await svc.getNextSerial(req.query.model);
  res.status(200).json({ message: "ok", ...result });
});

// GET /cng/serial-config — per-model current next serial (for the admin panel).
export const getSerialConfig = AsyncHandler(async (_req, res) => {
  const data = await svc.getSerialConfigService();
  res.status(200).json({ message: "ok", data });
});

// PUT /cng/serial-config — add or edit a model (litre + prefix + next serial).
// Super admin or a plant admin only. Body: { model, prefix, nextNumber }.
export const setSerialConfig = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to change models / serials" });
    return;
  }
  // limits: per-model accept/reject ranges for the cut measurements.
  // { length: {min,max}, thickness: {min,max}, taper: {min,max}, diameter: {min,max} }
  // Undefined = don't touch (so a caller that doesn't know about limits can't wipe them).
  // materialSizes: the raw pipe stock this model may be cut from. Undefined =
  // don't touch, same contract as limits — an older client cannot wipe the list.
  const { model, prefix, nextNumber, line, limits, materialSizes } = req.body || {};
  const data = await svc.upsertModelService(model, prefix, nextNumber, line, limits, materialSizes);
  res.status(200).json({ message: "Model saved", ...data });
});

// DELETE /cng/serial-config/:model — remove a model from the registry.
export const deleteSerialModel = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to change models" });
    return;
  }
  const ok = await svc.deleteModelService(req.params.model);
  res.status(200).json({ message: ok ? "Model removed" : "Model not found" });
});

// ---- production-line registry (Suzuki, Tata, …) ----

// GET /cng/lines — every line (for the admin panel + the operator "Select line").
export const getLines = AsyncHandler(async (req, res) => {
  const data = await svc.listLinesService(req.currentUser);
  res.status(200).json({ message: "ok", data });
});

// PUT /cng/lines — add or update a line. Super admin or plant admin only.
// Body: { name, code?, active? }.
export const setLine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage lines" });
    return;
  }
  const { name, code, active } = req.body || {};
  const data = await svc.upsertLineService(name, code, active);
  res.status(200).json({ message: "Line saved", ...data });
});

// DELETE /cng/lines/:name — remove a line (does not touch historical pipes).
export const deleteLine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage lines" });
    return;
  }
  const ok = await svc.deleteLineService(req.params.name);
  res.status(200).json({ message: ok ? "Line removed" : "Line not found" });
});

// POST /cng/cylinders/:pipeId/start — operator starts work at a stage.
export const startStage = AsyncHandler(async (req, res) => {
  await assertStageOperable(req, Number(req.body?.stageNo));
  const cylinder = await svc.startStage({ pipeId: req.params.pipeId, ...(req.body || {}), operatorId: sessionOperatorId(req) }, req.currentUser);
  res.status(200).json({ message: "stage started", cylinder });
});

// POST /cng/cylinders/:pipeId/complete — operator completes a stage -> next stage.
export const completeStage = AsyncHandler(async (req, res) => {
  await assertStageOperable(req, Number(req.body?.stageNo));
  const cylinder = await svc.completeStage({ pipeId: req.params.pipeId, ...(req.body || {}), operatorId: sessionOperatorId(req) }, req.currentUser);
  res.status(200).json({ message: "stage completed", cylinder });
});

// POST /cng/cylinders/:pipeId/reject — operator rejects a stage with a reason.
export const rejectStage = AsyncHandler(async (req, res) => {
  const cylinder = await svc.rejectStage({ pipeId: req.params.pipeId, ...(req.body || {}) });
  res.status(200).json({ message: "pipe rejected", cylinder });
});

// GET /cng/stages/:stageNo/queue — the pipes waiting at a station. Optional
// ?line= & ?model= filters narrow the queue to a (line, model) lane.
// GET /cng/stages/:stageNo/history — pipes that passed this stage (newest first),
// each with the values it recorded here. For the station's own recently-cleared list.
export const getStageHistory = AsyncHandler(async (req, res) => {
  const data = await svc.getStageHistory(req.params.stageNo, { limit: req.query.limit });
  res.status(200).json(data);
});

export const getStageQueue = AsyncHandler(async (req, res) => {
  const { line = "", model = "" } = req.query;
  const data = await svc.getStageQueue(req.params.stageNo, { line, model }, req.currentUser);
  res.status(200).json({ message: "ok", data });
});

// GET /cng/machines/:machineId/readings — paginated time-series for one machine.
export const getMachineReadings = AsyncHandler(async (req, res) => {
  const { limit, page, alertsOnly } = req.query;
  const result = await svc.listMachineReadings(req.params.machineId, { limit, page, alertsOnly }, req.currentUser);
  res.status(200).json({ message: "ok", ...result });
});

/* ---------------------------- stages ------------------------------- */
// GET /cng/stages — the line (for the pipeline, dropdowns and the admin panel).
// Readable by any authenticated user: the operator UI needs the stage names.
export const getStages = AsyncHandler(async (_req, res) => {
  const data = await svc.listStagesService();
  res.status(200).json({ message: "ok", data });
});

// POST /cng/stages — append a stage to the END of the line. Super admin or plant
// admin only. Body: { name, type, gate?, formFields?, animationKey?, iconKey? }
// stageNo is assigned by the server — see addStageService for why.
export const addStage = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage stages" });
    return;
  }
  const result = await svc.addStageService(req.body || {});
  res.status(201).json({ message: "Stage added", ...result });
});

// PUT /cng/stages/:stageNo — edit a stage's descriptive fields (never its number).
export const updateStage = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage stages" });
    return;
  }
  const result = await svc.updateStageService(req.params.stageNo, req.body || {});
  res.status(200).json({ message: "Stage saved", ...result });
});

// DELETE /cng/stages/:stageNo — only the last, only when untouched.
export const deleteStage = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage stages" });
    return;
  }
  const result = await svc.deleteStageService(req.params.stageNo);
  res.status(200).json({ message: result.removed ? "Stage removed" : "Stage not found", ...result });
});

/* ------------------------ queue claiming --------------------------- */
// POST /cng/stages/:stageNo/claim — an operator takes this station's queue from a
// chosen pipe onward for their machine. Operator-facing (no admin gate): dividing
// the backlog between two machines is shop-floor work, and the service already
// refuses a machine that isn't at the stage. Body: { machineId, fromPipeId, line?, model? }
export const claimQueue = AsyncHandler(async (req, res) => {
  const { machineId, fromPipeId, line = "", model = "" } = req.body || {};
  const result = await svc.claimStageQueue({
    stageNo: req.params.stageNo,
    machineId,
    fromPipeId,
    line,
    model,
  }, req.currentUser);
  res.status(200).json({ message: `${result.claimed} pipe(s) claimed`, ...result });
});

// POST /cng/stages/:stageNo/release — hand back whatever this machine claimed but
// hasn't started. Body: { machineId }
export const releaseQueue = AsyncHandler(async (req, res) => {
  const { machineId } = req.body || {};
  const result = await svc.releaseStageQueue({ stageNo: req.params.stageNo, machineId });
  res.status(200).json({ message: `${result.released} pipe(s) released`, ...result });
});

/* --------------------------- pause / resume ------------------------ */
// POST /cng/stages/:stageNo/pause — park a pipe mid-operation so the machine can
// move on. Operator-facing. Body: { pipeId, note?, operator? }
export const pauseStage = AsyncHandler(async (req, res) => {
  await assertStageOperable(req, Number(req.params.stageNo));
  const { pipeId, note = "" } = req.body || {};
  const result = await svc.pauseStageService({
    pipeId,
    stageNo: req.params.stageNo,
    note,
    operator: sessionOperatorId(req),
  });
  res.status(200).json({ message: "Pipe paused", ...result });
});

// POST /cng/stages/:stageNo/resume — pick a paused pipe back up.
// Body: { pipeId, operator? }
export const resumeStage = AsyncHandler(async (req, res) => {
  await assertStageOperable(req, Number(req.params.stageNo));
  const { pipeId } = req.body || {};
  const result = await svc.resumeStageService({
    pipeId,
    stageNo: req.params.stageNo,
    operator: sessionOperatorId(req),
  });
  res.status(200).json({ message: "Pipe resumed", ...result });
});

/* --------------------- operator <-> machine assignment ------------------- */

// Admin view: the whole matrix. Same gate as models/serials — plant admins run
// their floor, operators don't reassign each other.
export const getOperatorAssignments = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to view assignments" });
    return;
  }
  const data = await svc.listOperatorAssignmentsService();
  res.status(200).json({ data });
});

export const saveOperatorAssignment = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to assign operators" });
    return;
  }
  const { machineId, userId } = req.body || {};
  const data = await svc.saveOperatorAssignmentService({
    machineId,
    userId,
    byUser: sessionOperatorId(req),
  });
  res.status(200).json({ message: "Operator assigned", ...data });
});

export const deleteOperatorAssignment = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to remove assignments" });
    return;
  }
  const data = await svc.deleteOperatorAssignmentService(req.params.id);
  res.status(200).json({ message: "Assignment removed", ...data });
});

// The employee dropdown for the assignment modal. Admin-gated: it's a directory.
export const getOperators = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to list operators" });
    return;
  }
  const data = await svc.listOperatorsService(req.currentUser);
  res.status(200).json({ data });
});

// Any logged-in user: where am I planned, and who am I. Powers the console's
// "your station" shortcut and identity pre-fill — no admin gate.
export const getMyAssignment = AsyncHandler(async (req, res) => {
  const data = await svc.myAssignmentService(req.currentUser);
  res.status(200).json(data);
});

// ---- Pipe Cutting: blade change ----

// GET /cng/blade/status?line= — running blade status for one line, or every
// tracked line. Read-only; used to raise the "change the blade" prompt.
export const getBladeStatus = AsyncHandler(async (req, res) => {
  const result = await svc.getBladeStatus({ line: req.query.line || "" }, req.currentUser);
  res.status(200).json({ message: "ok", ...result });
});

// POST /cng/blade/change — operator confirms they changed the blade on a line.
// The name saved is the SESSION user's, never the body. Body: { line, note? }.
export const logBladeChange = AsyncHandler(async (req, res) => {
  const { line = "", note = "" } = req.body || {};
  const status = await svc.logBladeChange({
    line,
    note,
    operatorId: sessionOperatorId(req),
    operatorName: sessionOperatorName(req),
  });
  res.status(200).json({ message: "blade change recorded", status });
});

// GET /cng/blade/checksheet?line= — download the blade-change log as a styled
// .xlsx checksheet (all lines, or one line).
export const exportBladeChecksheet = AsyncHandler(async (req, res) => {
  const { data, bladeLife } = await svc.listBladeChanges({ line: req.query.line || "" }, req.currentUser);

  const wb = new ExcelJS.Workbook();
  wb.creator = "ITSYBIZZ AI — JP Minda CNG";
  wb.created = new Date();
  const ws = wb.addWorksheet("Blade Change Checksheet", {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  ws.mergeCells("A1:G1");
  ws.getCell("A1").value = "JP MINDA GROUP — Pipe Cutting Blade Change Checksheet";
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.mergeCells("A2:G2");
  ws.getCell("A2").value = `Blade life: ${bladeLife} pipes per line   •   Generated: ${new Date().toLocaleString()}`;
  ws.getCell("A2").font = { italic: true, size: 10, color: { argb: "FF666666" } };
  ws.addRow([]);

  const header = [
    "Date & Time",
    "Line",
    "Blade Change #",
    "Pipes Cut on Blade",
    "Cumulative Cuts",
    "Changed By",
    "Remark",
  ];
  const headerRow = ws.addRow(header);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3A8A" } };
    cell.border = {
      top: { style: "thin" },
      bottom: { style: "thin" },
      left: { style: "thin" },
      right: { style: "thin" },
    };
  });

  for (const r of data) {
    const row = ws.addRow([
      r.changedAt ? new Date(r.changedAt).toLocaleString() : "",
      r.line || "",
      r.changeNo ?? "",
      r.cutsOnBlade ?? "",
      r.totalCuts ?? "",
      r.changedBy || "",
      r.note || "",
    ]);
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "hair" },
        bottom: { style: "hair" },
        left: { style: "hair" },
        right: { style: "hair" },
      };
    });
    // A blade run past its rated life before being changed — flag it red.
    if (typeof r.cutsOnBlade === "number" && r.cutsOnBlade > bladeLife) {
      row.getCell(4).font = { color: { argb: "FFB91C1C" }, bold: true };
    }
  }

  ws.columns = [
    { width: 22 },
    { width: 12 },
    { width: 15 },
    { width: 18 },
    { width: 16 },
    { width: 22 },
    { width: 30 },
  ];

  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="blade-change-checksheet-${stamp}.xlsx"`,
  );
  await wb.xlsx.write(res);
  res.end();
});


// GET /cng/shift/current — the operator's plant shifts + which one is active now
// (by the company's configured shift timings). Drives the cutting form's
// auto-selected shift.
export const getCurrentShift = AsyncHandler(async (req, res) => {
  const result = await svc.getCurrentShift(req.currentUser, { plantId: req.query.plantId || "" });
  res.status(200).json({ message: "ok", ...result });
});

// PUT /cng/shift/config — set the plant's shift timings from inside the CNG
// module. Super admin or plant admin only. Body: { shifts: [{name, start, end}] }.
// Writes the same plant.shifts the Company settings screen edits.
export const setShiftConfig = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to change shift timings" });
    return;
  }
  const result = await svc.setPlantShifts(req.currentUser, req.body?.shifts, req.body?.plantId || "");
  res.status(200).json({ message: "Shift timings saved", ...result });
});


// ---- CNG operator ↔ line assignment (admin) ----

// GET /cng/operator-lines — the admin matrix of which operator works which line.
export const getOperatorLines = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to view line assignments" });
    return;
  }
  const data = await svc.listOperatorLinesService();
  res.status(200).json({ message: "ok", data });
});

// PUT /cng/operator-lines — assign a line to an operator. Body: { userId, line }.
export const setOperatorLine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to assign lines" });
    return;
  }
  const { userId, line } = req.body || {};
  const result = await svc.saveOperatorLineService({
    userId,
    line,
    byUser: sessionOperatorId(req) || sessionOperatorName(req),
  });
  res.status(200).json({ message: "Line assigned", ...result });
});

// DELETE /cng/operator-lines — remove one assignment. Body: { userId, line }.
export const deleteOperatorLine = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to change line assignments" });
    return;
  }
  const { userId, line } = req.body || {};
  const result = await svc.deleteOperatorLineService({ userId, line });
  res.status(200).json({ message: "Line assignment removed", ...result });
});


// PUT /cng/plant — pin which plant the CNG floor runs on. Body: { plantId }
// (blank clears it). Super admin / plant admin only.
export const setCngPlant = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to set the CNG plant" });
    return;
  }
  const result = await svc.setCngPlantId(req.currentUser, req.body?.plantId || "");
  res.status(200).json({ message: "CNG plant saved", ...result });
});

// ---- pause / reject reasons ----

// GET /cng/reasons?kind=reject&stageNo=1 — the operator's dropdown.
export const getReasons = AsyncHandler(async (req, res) => {
  const data = await svc.listReasonsService({
    kind: req.query.kind,
    stageNo: req.query.stageNo,
  });
  res.status(200).json({ message: "ok", ...data });
});

// GET /cng/reasons/all — the admin panel (includes retired reasons).
export const getAllReasons = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage reasons" });
    return;
  }
  const data = await svc.listAllReasonsService();
  res.status(200).json({ message: "ok", ...data });
});

// PUT /cng/reasons — create or update. Body: { id?, kind, text, stageNo?, active?, sortOrder? }
export const setReason = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage reasons" });
    return;
  }
  const result = await svc.saveReasonService({
    ...(req.body || {}),
    byUser: req.currentUser?.user_id || req.currentUser?.full_name || "",
  });
  res.status(200).json({ message: "Reason saved", ...result });
});

// DELETE /cng/reasons/:id
export const deleteReason = AsyncHandler(async (req, res) => {
  const scope = userScope(req.currentUser);
  if (scope.level === "none") {
    res.status(403).json({ message: "You are not allowed to manage reasons" });
    return;
  }
  const result = await svc.deleteReasonService(req.params.id);
  res.status(200).json({ message: "Reason removed", ...result });
});