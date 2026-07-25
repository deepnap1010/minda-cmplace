// Minda_frontend/src/cng/hooks/useCng.js
import { useEffect } from 'react'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import axiosHandler from '../../config/axiosconfig'
import { setStages, toStageShape } from '../data/stages'

// ============================================================
// CNG data hooks — hit the CNG backend (/api/v1/cng/*) via the
// app's shared axios instance. Same React Query conventions as the
// rest of MINDA (staleTime 60s, gcTime 10m, keepPreviousData).
// Response shapes match the backend cng.controller exactly.
// ============================================================

const QUERY_OPTS = {
  staleTime: 60_000,
  gcTime: 10 * 60_000,
  refetchOnWindowFocus: false,
}

// Paginated + filterable cylinder list (History). Backend returns
// { data, pagination, summary }.
export function useCngCylinders({ search = '', status = '', page = 1, limit = 8, from = '', to = '', alertsOnly = false } = {}) {
  return useQuery({
    queryKey: ['cng-cylinders', { search, status, page, limit, from, to, alertsOnly }],
    queryFn: async () => {
      const res = await axiosHandler.get('/cng/cylinders', { params: { search, status, page, limit, from, to, alertsOnly } })
      return res.data
    },
    ...QUERY_OPTS,
    placeholderData: keepPreviousData, // smooth paging — no empty flash
  })
}

// Dashboard KPIs + occupancy + feed. Backend returns { kpis, occupancy, feed }.
export function useCngDashboard() {
  return useQuery({
    queryKey: ['cng-dashboard'],
    queryFn: async () => (await axiosHandler.get('/cng/dashboard')).data,
    ...QUERY_OPTS,
  })
}

// CNG machines + status roll-up (each machine carries `current` = the Pipe ID
// it is processing now, computed server-side). Returns { data, summary }.
export function useCngMachines({ refetchInterval } = {}) {
  return useQuery({
    queryKey: ['cng-machines'],
    queryFn: async () => (await axiosHandler.get('/cng/machines')).data,
    ...QUERY_OPTS,
    refetchInterval, // pass e.g. 6000 to keep live-reading tiles fresh
  })
}

// One cylinder + its captured per-stage values. Returns { cylinder, stageData }
// where stageData is keyed by 1-based stage number.
export function useCngTrace(pipeId) {
  return useQuery({
    queryKey: ['cng-trace', pipeId],
    enabled: !!pipeId,
    queryFn: async () => (await axiosHandler.get(`/cng/cylinders/${encodeURIComponent(pipeId)}/trace`)).data,
    ...QUERY_OPTS,
  })
}

// Time-series readings for one machine (History · machine view = paginated, and
// the Live Processing trend sparklines = just `data`). Returns { data, pagination }.
// Pass refetchInterval (e.g. 5000) to keep the trend live while streaming.
export function useCngMachineReadings(machineId, { limit = 20, page = 1, alertsOnly = false, refetchInterval } = {}) {
  return useQuery({
    queryKey: ['cng-machine-readings', machineId, limit, page, alertsOnly],
    enabled: !!machineId,
    queryFn: async () =>
      (await axiosHandler.get(`/cng/machines/${encodeURIComponent(machineId)}/readings`, { params: { limit, page, alertsOnly } })).data,
    ...QUERY_OPTS,
    placeholderData: keepPreviousData,
    refetchInterval,
  })
}

// The next serial to preview in the Pipe Cutting form, for a specific model
// (each model has its own sequence). Returns { number, serialNumber }.
export function useCngNextSerial(model, enabled = true) {
  return useQuery({
    queryKey: ['cng-next-serial', model],
    enabled,
    queryFn: async () => (await axiosHandler.get('/cng/next-serial', { params: { model } })).data,
    staleTime: 0, // always want the freshest next serial when the form opens
    gcTime: 60_000,
    refetchOnWindowFocus: false,
  })
}

// Per-model serial config (current next serial per model) for the admin panel.
export function useCngSerialConfig(enabled = true) {
  return useQuery({
    queryKey: ['cng-serial-config'],
    enabled,
    queryFn: async () => (await axiosHandler.get('/cng/serial-config')).data,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })
}

// Add or edit a model (litre + prefix + next serial). body: { model, prefix, nextNumber }.
export function useUpsertCngModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/serial-config', body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-serial-config'] })
      qc.invalidateQueries({ queryKey: ['cng-next-serial'] }) // refresh the cut-form preview
    },
  })
}

// Remove a model from the registry.
export function useDeleteCngModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (model) => (await axiosHandler.delete(`/cng/serial-config/${encodeURIComponent(model)}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-serial-config'] })
      qc.invalidateQueries({ queryKey: ['cng-next-serial'] })
    },
  })
}

// ---- production-line registry (Suzuki, Tata, …) ----
// The lines an admin has defined; also feeds the operator "Select line" dropdown.
// Returns { data: [{ name, code, active }] }.
export function useCngLines(enabled = true) {
  return useQuery({
    queryKey: ['cng-lines'],
    enabled,
    queryFn: async () => (await axiosHandler.get('/cng/lines')).data,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  })
}

// Add or edit a line. body: { name, code?, active? }.
export function useUpsertCngLine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/lines', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-lines'] }),
  })
}

// Remove a line from the registry.
export function useDeleteCngLine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (name) => (await axiosHandler.delete(`/cng/lines/${encodeURIComponent(name)}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-lines'] }),
  })
}

// ---- machine registry admin (add / edit / retire the "Select machine" list) ----
// Create or edit a machine's registry fields (name / stage / line). Uses PUT
// (POST /cng/machines is the device API-key registration route). body:
// { machineId, name?, stageNo?, line? }.
/* --------------------- operator <-> machine assignment ------------------- */

// The whole matrix, for the admin modal.
export function useCngOperatorAssignments(enabled = true) {
  return useQuery({
    queryKey: ['cng-operator-assignments'],
    queryFn: async () => (await axiosHandler.get('/cng/operator-assignments')).data,
    ...QUERY_OPTS,
    enabled,
  })
}

// Employee dropdown (admin-gated on the server).
export function useCngOperators(enabled = true) {
  return useQuery({
    queryKey: ['cng-operators'],
    queryFn: async () => (await axiosHandler.get('/cng/operators')).data,
    ...QUERY_OPTS,
    enabled,
  })
}

// Where the LOGGED-IN person is planned + who they are (for identity pre-fill).
export function useMyAssignment() {
  return useQuery({
    queryKey: ['cng-my-assignment'],
    queryFn: async () => (await axiosHandler.get('/cng/my-assignment')).data,
    ...QUERY_OPTS,
  })
}

export function useSaveOperatorAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.post('/cng/operator-assignments', body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-operator-assignments'] })
      qc.invalidateQueries({ queryKey: ['cng-my-assignment'] })
    },
  })
}

export function useDeleteOperatorAssignment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id) => (await axiosHandler.delete(`/cng/operator-assignments/${encodeURIComponent(id)}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-operator-assignments'] })
      qc.invalidateQueries({ queryKey: ['cng-my-assignment'] })
    },
  })
}

export function useSaveCngMachine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/machines', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-machines'] }),
  })
}

// Remove a machine from the registry.
export function useDeleteCngMachine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (machineId) => (await axiosHandler.delete(`/cng/machines/${encodeURIComponent(machineId)}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-machines'] }),
  })
}

// Convert / re-task a machine to another stage (or revert it home). Admin only.
// args: { machineId, toStageNo, reason? }.
export function useReassignCngMachine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ machineId, ...body }) =>
      (await axiosHandler.post(`/cng/machines/${encodeURIComponent(machineId)}/reassign`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-machines'] })
      qc.invalidateQueries({ queryKey: ['cng-stage-queue'] })
    },
  })
}

// Operator-facing: switch a spinning machine between the two spinning operations
// (Bottom ↔ Neck), so it can help clear the other operation's queue. Any operator
// may do it (server restricts to spinning stages). args: { machineId, toStageNo }.
export function useSwitchCngOperation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ machineId, ...body }) =>
      (await axiosHandler.post(`/cng/machines/${encodeURIComponent(machineId)}/operation`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-machines'] })
      qc.invalidateQueries({ queryKey: ['cng-stage-queue'] })
    },
  })
}

// The pipes waiting at a station (its work queue), incl. the in-progress pipe's
// derived metrics + live operator alerts. Returns { data: [...] }. Polls so the
// alerts/metrics on the in-progress card refresh as telemetry arrives.
export function useCngStageHistory(stageNo, { limit = 5 } = {}) {
  return useQuery({
    queryKey: ['cng-stage-history', stageNo, limit],
    enabled: stageNo != null,
    queryFn: async () =>
      (await axiosHandler.get(`/cng/stages/${stageNo}/history`, { params: { limit } })).data,
    staleTime: 3_000,
    gcTime: 5 * 60_000,
    refetchInterval: 5000,
  });
}

export function useCngStageQueue(stageNo, { line = '', model = '' } = {}) {
  return useQuery({
    queryKey: ['cng-stage-queue', stageNo, line, model],
    enabled: stageNo != null,
    queryFn: async () =>
      (await axiosHandler.get(`/cng/stages/${stageNo}/queue`, { params: { line, model } })).data,
    staleTime: 3_000,
    gcTime: 5 * 60_000,
    refetchInterval: 4000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData, // smooth when changing the line/model filter
  })
}

// ---- shift-start machine-validation checklist ----
// Whether the logged-in operator must run the checklist now. Returns
// { required, stageNo, stageName, shift }. Polls occasionally so a shift
// rollover (or an admin viewing) reflects without a manual refresh.
export function useCngChecklistStatus() {
  return useQuery({
    queryKey: ['cng-checklist-status'],
    queryFn: async () => (await axiosHandler.get('/cng/checklist/status')).data,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  })
}

// Submit the operator's shift-start validation. body: { stageNo, items }.
// On success the status flips to required:false for this shift.
export function useSubmitCngChecklist() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.post('/cng/checklist/submit', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-checklist-status'] }),
  })
}

// Admin-only: download the .xlsx of all submissions. Streams a blob and
// triggers a browser download. Throws (with the server message) on 403.
// The same rows the .xlsx export contains — one server-side row builder feeds
// both, so the screen can never disagree with the sheet.
export function useCngChecklists(enabled = true) {
  return useQuery({
    queryKey: ['cng-checklists'],
    queryFn: async () => (await axiosHandler.get('/cng/checklist/list')).data,
    ...QUERY_OPTS,
    enabled,
  })
}

export async function downloadChecklistSheet() {
  const res = await axiosHandler.get('/cng/checklist/export', { responseType: 'blob' })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = 'cng-machine-checklists.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// ---- operator flow mutations ----
// Every action invalidates the affected caches so all stations + the pipeline refresh.
function invalidateFlow(qc, pipeId) {
  qc.invalidateQueries({ queryKey: ['cng-cylinders'] })
  qc.invalidateQueries({ queryKey: ['cng-machines'] })
  qc.invalidateQueries({ queryKey: ['cng-stage-queue'] })
  qc.invalidateQueries({ queryKey: ['cng-dashboard'] })
  if (pipeId) qc.invalidateQueries({ queryKey: ['cng-trace', pipeId] })
}

// Pipe Cutting entry — submit the cut form; the backend composes the Pipe ID.
// body: { heat, model, machine, lengthA..C, thicknessA..C, taper, diameter, materialSize, line, shift, assignedOperator }.
export function useStartPipe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.post('/cng/cylinders', body)).data,
    onSuccess: (data) => {
      invalidateFlow(qc, data?.pipeId)
      qc.invalidateQueries({ queryKey: ['cng-next-serial'] }) // advance the previewed serial
      qc.invalidateQueries({ queryKey: ['cng-blade-status'] }) // a fresh cut moves the blade counter
    },
  })
}

// Operator starts work at a stage. args: { pipeId, stageNo }.
export function useStartStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ pipeId, ...body }) => (await axiosHandler.post(`/cng/cylinders/${encodeURIComponent(pipeId)}/start`, body)).data,
    onSuccess: (_d, vars) => invalidateFlow(qc, vars?.pipeId),
  })
}

// Operator completes a stage -> next stage. args: { pipeId, stageNo, values }.
export function useCompleteStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ pipeId, ...body }) => (await axiosHandler.post(`/cng/cylinders/${encodeURIComponent(pipeId)}/complete`, body)).data,
    onSuccess: (_d, vars) => invalidateFlow(qc, vars?.pipeId),
  })
}

// Operator rejects a pipe at a stage. args: { pipeId, stageNo, reason }.
export function useRejectStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ pipeId, ...body }) => (await axiosHandler.post(`/cng/cylinders/${encodeURIComponent(pipeId)}/reject`, body)).data,
    onSuccess: (_d, vars) => invalidateFlow(qc, vars?.pipeId),
  })
}

/* ----------------------------- stages ------------------------------ */
// The line itself (cng_stage). Replaces the old hardcoded STAGES array in
// data/stages.js: the admin can append stations as the real line grows.
// Readable by any authenticated user — the operator UI needs the stage names.
// Long staleTime: the line changes about once a year, not once a shift.
export function useCngStages() {
  const q = useQuery({
    queryKey: ['cng-stages'],
    queryFn: async () => (await axiosHandler.get('/cng/stages')).data,
    ...QUERY_OPTS,
    staleTime: 5 * 60_000,
  })
  // Mirror the line into the module cache in data/stages.js, so the plain helpers
  // that can't be hooks (lib/status.js: progressPct, currentStageLabel…) keep
  // reading STAGES synchronously. The hook is what re-renders you; the cache just
  // carries the data to code that has no hook to call.
  useEffect(() => {
    const rows = q.data?.data
    if (Array.isArray(rows) && rows.length) setStages(rows.map(toStageShape))
  }, [q.data])
  return q
}

// Everything that renders the line must re-read after a stage write.
const invalidateStages = (qc) => {
  qc.invalidateQueries({ queryKey: ['cng-stages'] })
  qc.invalidateQueries({ queryKey: ['cng-machines'] }) // machines inherit stage type/name
  qc.invalidateQueries({ queryKey: ['cng-dashboard'] })
}

// Append a stage to the END of the line. body: { name, type, gate?, formFields?,
// animationKey?, iconKey? }. stageNo is assigned server-side — it is never sent:
// stage_no is baked into pipe history, so the server refuses renumbering.
export function useAddCngStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.post('/cng/stages', body)).data,
    onSuccess: () => invalidateStages(qc),
  })
}

// Edit a stage's descriptive fields (never its number).
// args: { stageNo, ...fields }
export function useUpdateCngStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stageNo, ...body }) => (await axiosHandler.put(`/cng/stages/${stageNo}`, body)).data,
    onSuccess: () => invalidateStages(qc),
  })
}

// Remove a stage — the server allows only the last one, and only while it has no
// machines, no pipe records, and no live pipes in the line.
export function useDeleteCngStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (stageNo) => (await axiosHandler.delete(`/cng/stages/${stageNo}`)).data,
    onSuccess: () => invalidateStages(qc),
  })
}

/* ------------------------ queue claiming --------------------------- */
// An operator takes this station's queue from a chosen pipe onward for their
// machine — how a converted spinning machine picks up a slice of the backlog.
// args: { stageNo, machineId, fromPipeId, line?, model? }
export function useClaimQueue() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stageNo, ...body }) =>
      (await axiosHandler.post(`/cng/stages/${stageNo}/claim`, body)).data,
    onSuccess: () => {
      // Prefix match — the queue key is ['cng-stage-queue', stageNo, line, model],
      // and a claim changes what every lane at the station shows.
      qc.invalidateQueries({ queryKey: ['cng-stage-queue'] })
      qc.invalidateQueries({ queryKey: ['cng-machines'] })
    },
  })
}

// Hand back everything this machine claimed but hasn't started.
// args: { stageNo, machineId }
export function useReleaseQueue() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stageNo, ...body }) =>
      (await axiosHandler.post(`/cng/stages/${stageNo}/release`, body)).data,
    onSuccess: () => {
      // Prefix match — the queue key is ['cng-stage-queue', stageNo, line, model],
      // and a claim changes what every lane at the station shows.
      qc.invalidateQueries({ queryKey: ['cng-stage-queue'] })
      qc.invalidateQueries({ queryKey: ['cng-machines'] })
    },
  })
}

/* --------------------------- pause / resume ------------------------ */
// Park a pipe mid-operation so the machine can move on to the next one. The pipe
// stays in this station's queue — pause is a status, not a place.
// args: { stageNo, pipeId, note?, operator? }
export function usePauseStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stageNo, ...body }) =>
      (await axiosHandler.post(`/cng/stages/${stageNo}/pause`, body)).data,
    onSuccess: () => invalidateFlow(qc),
  })
}

// Pick a paused pipe back up. args: { stageNo, pipeId, operator? }
export function useResumeStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ stageNo, ...body }) =>
      (await axiosHandler.post(`/cng/stages/${stageNo}/resume`, body)).data,
    onSuccess: () => invalidateFlow(qc),
  })
}

// ---- Pipe Cutting: blade change ----

// Running blade status for a line (or all lines when `line` is empty). Polled so
// the "change the blade" prompt appears as soon as the count crosses the limit.
export function useCngBladeStatus(line = '') {
  return useQuery({
    queryKey: ['cng-blade-status', { line }],
    queryFn: async () =>
      (await axiosHandler.get('/cng/blade/status', { params: line ? { line } : {} })).data,
    ...QUERY_OPTS,
    refetchInterval: 20_000,
  })
}

// Operator confirms a blade change on a line. args: { line, note? }. The name is
// stamped server-side from the session — we never send it from the client.
export function useLogBladeChange() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.post('/cng/blade/change', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-blade-status'] }),
  })
}

// Download the blade-change log as an .xlsx checksheet (all lines, or one line).
export async function downloadBladeChecksheet(line = '') {
  const res = await axiosHandler.get('/cng/blade/checksheet', {
    params: line ? { line } : {},
    responseType: 'blob',
  })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = line ? `blade-change-checksheet-${line}.xlsx` : 'blade-change-checksheet.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}


// ---- shift timing ----

// The plant's configured shifts + the shift active right now (by the company's
// shift timings). Polled so the cutting form's auto-selected shift rolls over at
// shift boundaries without a reload.
// `plantId` is only used by the admin modal, where a super admin (who owns no
// single plant) picks which plant to configure. The operator's cut form calls it
// with no argument and gets their own plant.
export function useCngCurrentShift(plantId = '') {
  return useQuery({
    queryKey: ['cng-current-shift', { plantId }],
    queryFn: async () =>
      (await axiosHandler.get('/cng/shift/current', { params: plantId ? { plantId } : {} })).data,
    ...QUERY_OPTS,
    refetchInterval: 60_000,
  })
}

// Set the plant's shift timings from the CNG module (admin only).
// body: { shifts: [{ name, start, end }] }.
export function useSetCngShifts() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/shift/config', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-current-shift'] }),
  })
}


// ---- CNG operator ↔ line assignment (admin) ----

// The admin matrix: which operator is scoped to which line.
export function useCngOperatorLines() {
  return useQuery({
    queryKey: ['cng-operator-lines'],
    queryFn: async () => (await axiosHandler.get('/cng/operator-lines')).data,
    ...QUERY_OPTS,
  })
}

// Assign a line to an operator. body: { userId, line }.
export function useSetOperatorLine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/operator-lines', body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-operator-lines'] })
      // The operator's own scope changes what every scoped list returns.
      qc.invalidateQueries({ queryKey: ['cng-my-assignment'] })
      qc.invalidateQueries({ queryKey: ['cng-lines'] })
    },
  })
}

// Remove one operator↔line assignment. body: { userId, line }.
export function useDeleteOperatorLine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) =>
      (await axiosHandler.delete('/cng/operator-lines', { data: body })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cng-operator-lines'] })
      qc.invalidateQueries({ queryKey: ['cng-my-assignment'] })
      qc.invalidateQueries({ queryKey: ['cng-lines'] })
    },
  })
}


// ---- shift-start checklist FORMS (admin-editable definitions) ----

// The form definition per stage. Used by the operator modal (so it renders what
// the admin configured) and by the builder. Long staleTime: a form changes about
// as often as the process does, not once a shift.
export function useCngChecklistTemplates(stageNo = '') {
  return useQuery({
    queryKey: ['cng-checklist-template', { stageNo }],
    queryFn: async () =>
      (await axiosHandler.get('/cng/checklist-template', { params: stageNo ? { stageNo } : {} })).data,
    ...QUERY_OPTS,
    staleTime: 5 * 60_000,
  })
}

// Create or update a named form. body: { id?, name, items }.
export function useSetChecklistTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/checklist-template', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-checklist-template'] }),
  })
}

// Delete a form. Any stage holding it falls back to its built-in form.
export function useResetChecklistTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (formId) =>
      (await axiosHandler.delete(`/cng/checklist-template/${formId}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-checklist-template'] }),
  })
}

// Point a stage at a form — or unassign it with a blank templateId, which puts
// the stage back on its built-in form. Several stages may share one form.
// body: { stageNo, templateId }.
export function useAssignChecklistForm() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) =>
      (await axiosHandler.put('/cng/checklist-template/assign', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-checklist-template'] }),
  })
}


// Pin which plant the CNG floor runs on. body: { plantId } ('' clears it).
// This is what lets a super admin — who owns no plant — get a shift resolved at
// all, so it invalidates the shift query too.
export function useSetCngPlant() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/plant', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cng-current-shift'] }),
  })
}


// ---- pause / reject reasons ----

// The operator's dropdown for one kind at one stage.
export function useCngReasons(kind = 'reject', stageNo = null) {
  return useQuery({
    queryKey: ['cng-reasons', { kind, stageNo }],
    queryFn: async () =>
      (await axiosHandler.get('/cng/reasons', { params: { kind, ...(stageNo ? { stageNo } : {}) } })).data,
    ...QUERY_OPTS,
    staleTime: 5 * 60_000,
  })
}

// The admin list — includes retired reasons the operator no longer sees.
export function useCngAllReasons() {
  return useQuery({
    queryKey: ['cng-reasons-all'],
    queryFn: async () => (await axiosHandler.get('/cng/reasons/all')).data,
    ...QUERY_OPTS,
  })
}

const invalidateReasons = (qc) => {
  qc.invalidateQueries({ queryKey: ['cng-reasons-all'] })
  qc.invalidateQueries({ queryKey: ['cng-reasons'] })
}

export function useSaveCngReason() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body) => (await axiosHandler.put('/cng/reasons', body)).data,
    onSuccess: () => invalidateReasons(qc),
  })
}

export function useDeleteCngReason() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id) => (await axiosHandler.delete(`/cng/reasons/${id}`)).data,
    onSuccess: () => invalidateReasons(qc),
  })
}


// ---- traceability exports ----

// Download a pipe- or machine-history report.
//   kind: 'pipe' | 'machine' · format: 'xlsx' | 'pdf'
//   filters: { from, to, line, status, machineId }
// The filename comes from the server's Content-Disposition when it sends one, so
// the two sides can't drift apart on naming.
export async function downloadCngHistory(kind = 'pipe', format = 'xlsx', filters = {}) {
  const params = { kind, format }
  Object.entries(filters).forEach(([k, v]) => {
    if (v != null && String(v).trim() !== '') params[k] = v
  })
  const res = await axiosHandler.get('/cng/reports/history', { params, responseType: 'blob' })

  const disp = res.headers?.['content-disposition'] || ''
  const named = /filename="?([^";]+)"?/.exec(disp)?.[1]
  const stamp = new Date().toISOString().slice(0, 10)
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = named || `cng-${kind}-history-${stamp}.${format}`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}