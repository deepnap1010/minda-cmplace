// Minda_frontend/src/cng/components/OperatorAssignModal.jsx
import { useState } from "react";
import {
  X,
  Users,
  Loader2,
  AlertTriangle,
  Trash2,
  Plus,
  HardHat,
  GitBranch,
  Check,
  CornerDownRight,
} from "lucide-react";
import {
  useCngMachines,
  useCngOperators,
  useCngLines,
  useCngStages,
  useCngOperatorAssignments,
  useSaveOperatorAssignment,
  useDeleteOperatorAssignment,
  useCngOperatorLines,
  useSetOperatorLine,
  useDeleteOperatorLine,
} from "../hooks/useCng";

// One screen for everything an admin decides about a CNG operator, read in the
// order the floor works: pick the PERSON, give them their LINE, then stand them
// at a MACHINE on that line. The machine list is filtered by the chosen line, so
// it is no longer possible to plan someone onto a station they cannot even see —
// exactly the mistake two separate screens invited.
//
// The two facts stay separate underneath, because they answer different
// questions and are enforced in different places:
//   LINE    -> scope. Filters every CNG list the operator sees and is enforced on
//              writes server-side (lineScope.js). No line = sees every line.
//   MACHINE -> planning AND the stage grant. Assigning a machine opens that
//              machine's stage for them (server: userOperableStages); removing it
//              revokes it. Their role is never edited.
// Shift comes from the employee's profile, a machine's stage/line from the
// machine registry — this screen stores neither, so nothing here can go stale.
// Line names are compared case-insensitively and trimmed. The registry has been
// filled by different people over time, so the SAME line exists as "Line 1" on
// the pipes and "LINE 1" on the machines. SQL Server's default collation is
// case-insensitive, so the server matched them and these JS comparisons did not —
// the mismatch showed up as a station with no machines, a blade banner that
// vanished, or a queue that filtered everything out, with nothing explaining why.
const sameLine = (a, b) =>
  String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

export default function OperatorAssignModal({ onClose }) {
  const assignQ = useCngOperatorAssignments();
  const machinesQ = useCngMachines();
  const operatorsQ = useCngOperators();
  const linesQ = useCngLines();
  const stagesQ = useCngStages();
  const opLinesQ = useCngOperatorLines();
  const save = useSaveOperatorAssignment();
  const del = useDeleteOperatorAssignment();
  const addLine = useSetOperatorLine();
  const dropLine = useDeleteOperatorLine();

  const [userId, setUserId] = useState("");
  const [line, setLine] = useState(""); // which line's machines to show
  const [err, setErr] = useState("");

  const assignments = assignQ.data?.data || [];
  const machines = machinesQ.data?.data || [];
  const operators = operatorsQ.data?.data || [];
  const lines = linesQ.data?.data || [];
  const stages = stagesQ.data?.data || [];
  const opLines = opLinesQ.data?.data || [];

  const who = operators.find((o) => o.userId === userId) || null;
  const myLines = opLines.filter((r) => r.userId === userId);
  const myLineNames = myLines.map((r) => r.line);
  const scoped = myLineNames.length > 0;

  // Machines they already stand at, whatever line those are on — the admin needs
  // the whole picture, not just the slice currently in view.
  const myMachines = assignments.filter((a) => a.userId === userId);
  const assignedIds = new Set(myMachines.map((a) => a.machineId));

  // Step 3's list. A machine with no line is shared kit and shows under any line.
  // Unscoped operators can be planned anywhere, so they get every line to choose.
  const lineChoices = scoped ? myLineNames : lines.map((l) => l.name);
  const activeLine = line || lineChoices[0] || "";
  const machinesOnLine = machines.filter((m) => !m.line || sameLine(m.line, activeLine));
  const elsewhere = myMachines.filter((a) => !machinesOnLine.find((m) => m.id === a.machineId));

  // The list stays flat — this panel exists to assign a machine, and a row per
  // stage meant most of it was empty-state text for stations that have nothing
  // to assign. But the gap still matters: an operator's access comes from the
  // machines they hold, so a stage with no machine is a stage nobody can be put
  // on. It is reported as one line under the list instead of three empty boxes
  // inside it — visible, without crowding out the thing you came here to do.
  const stagesWithoutMachine = stages
    .filter((st) => st.active !== false)
    .filter((st) => !machinesOnLine.some((m) => Number(m.stageNo) === Number(st.stageNo)))
    .map((st) => st.stageNo);

  const pickOperator = (id) => {
    setUserId(id);
    setLine(""); // recompute the default line for the new person
    setErr("");
  };

  const giveLine = (ln) => {
    if (!userId || !ln) return;
    setErr("");
    addLine.mutate(
      { userId, line: ln },
      { onError: (e) => setErr(e?.response?.data?.message || "Could not assign the line.") },
    );
  };

  const takeLine = (r) => {
    setErr("");
    const only = myLines.length === 1 ? " That is their only line — they go back to seeing every line." : "";
    if (!window.confirm(`Remove ${r.userName} from ${r.line}?${only}`)) return;
    dropLine.mutate(
      { userId: r.userId, line: r.line },
      { onError: (e) => setErr(e?.response?.data?.message || "Could not remove the line.") },
    );
  };

  const removeMachine = (a) =>
    del.mutate(a.id, { onError: (e) => setErr(e?.response?.data?.message || "Could not remove.") });

  const toggleMachine = (m) => {
    setErr("");
    const existing = myMachines.find((a) => a.machineId === m.id);
    if (existing) return removeMachine(existing);
    save.mutate(
      { machineId: m.id, userId },
      { onError: (e) => setErr(e?.response?.data?.message || "Could not assign.") },
    );
  };

  const loading =
    assignQ.isLoading ||
    machinesQ.isLoading ||
    operatorsQ.isLoading ||
    linesQ.isLoading ||
    stagesQ.isLoading ||
    opLinesQ.isLoading;
  const inp =
    "h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-[13px] text-gray-800 outline-none focus:border-violet-300";
  const stepLbl =
    "mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* header */}
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Users size={17} />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">Operators</h2>
              <p className="text-[11.5px] text-gray-500">
                Pick an employee, give them a line, then stand them at a machine on it
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-gray-500">
              <Loader2 size={15} className="animate-spin" /> Loading…
            </div>
          ) : (
            <>
              {/* ---- step 1: the person ---- */}
              <div className={stepLbl}>
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-violet-100 text-[9px] font-bold text-violet-700">
                  1
                </span>
                Employee
              </div>
              <select
                value={userId}
                onChange={(e) => pickOperator(e.target.value)}
                className={`${inp} w-full`}
              >
                <option value="">Select an employee…</option>
                {operators.map((o) => (
                  <option key={o.userId} value={o.userId}>
                    {o.fullName} ({o.userId}
                    {o.shift ? ` · shift ${o.shift}` : ""})
                  </option>
                ))}
              </select>

              {!userId ? (
                <div className="mt-6 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-10 text-center text-[13px] text-gray-400">
                  <CornerDownRight size={20} className="mx-auto mb-1.5 text-gray-300" />
                  Pick an employee to set their line and machines.
                </div>
              ) : (
                <>
                  {/* ---- step 2: their line(s) ---- */}
                  <div className="mt-5">
                    <div className={stepLbl}>
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-teal-100 text-[9px] font-bold text-teal-700">
                        2
                      </span>
                      Line — what {who?.fullName?.split(" ")[0] || "they"} can see
                    </div>
                    <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {myLines.map((r) => (
                          <span
                            key={r.id}
                            className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 text-[11.5px] font-medium transition ${
                              activeLine === r.line
                                ? "bg-teal-600 text-white"
                                : "bg-teal-100 text-teal-800"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setLine(r.line)}
                              title="Show this line's machines below"
                              className="inline-flex items-center gap-1.5"
                            >
                              <GitBranch size={11} />
                              {r.line}
                            </button>
                            <button
                              type="button"
                              onClick={() => takeLine(r)}
                              disabled={dropLine.isPending}
                              className="rounded-full p-0.5 hover:bg-black/15 disabled:opacity-40"
                              title={`Remove ${r.line}`}
                            >
                              <Trash2 size={11} />
                            </button>
                          </span>
                        ))}
                        {!scoped && (
                          <span className="text-[11.5px] italic text-gray-400">
                            No line set — sees every line
                          </span>
                        )}
                        <select
                          value=""
                          onChange={(e) => giveLine(e.target.value)}
                          disabled={addLine.isPending}
                          className={`${inp} ml-auto min-w-[140px]`}
                        >
                          <option value="">{addLine.isPending ? "Saving…" : "+ Add line…"}</option>
                          {lines
                            .filter((l) => !myLineNames.includes(l.name))
                            .map((l) => (
                              <option key={l.name} value={l.name}>
                                {l.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <p className="mt-2 text-[10.5px] text-gray-500">
                        A line is their <b>scope</b>: machines, queue, pipes and the dashboard are all
                        filtered to it, and the server refuses work on any other line. Leave it empty
                        and they see everything — scoping is opt-in.
                      </p>
                    </div>
                  </div>

                  {/* ---- step 3: machines on that line ---- */}
                  <div className="mt-5">
                    <div className={stepLbl}>
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-violet-100 text-[9px] font-bold text-violet-700">
                        3
                      </span>
                      Machines
                      {lineChoices.length > 1 ? (
                        <select
                          value={activeLine}
                          onChange={(e) => setLine(e.target.value)}
                          className="ml-1 h-6 rounded-md border border-gray-200 bg-white px-1.5 text-[11px] font-semibold normal-case tracking-normal text-gray-700 outline-none"
                        >
                          {lineChoices.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="normal-case tracking-normal text-gray-500">
                          {activeLine ? `on ${activeLine}` : ""}
                        </span>
                      )}
                    </div>

                    {machinesOnLine.length === 0 ? (
                      <p className="rounded-xl border border-gray-100 bg-gray-50/60 py-6 text-center text-[12.5px] text-gray-500">
                        No machines on {activeLine || "this line"} — add or move them in Machines data.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {machinesOnLine.map((m) => {
                          const on = assignedIds.has(m.id);
                          const busy = save.isPending || del.isPending;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleMachine(m)}
                              disabled={busy}
                              className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-50 ${
                                on
                                  ? "border-violet-300 bg-violet-50"
                                  : "border-gray-100 bg-gray-50/60 hover:border-violet-200 hover:bg-violet-50/40"
                              }`}
                            >
                              <HardHat size={14} className={on ? "text-violet-600" : "text-gray-400"} />
                              <span className="text-[13px] font-semibold text-gray-800">
                                {m.name || m.id}
                              </span>
                              <span className="text-[11px] text-gray-500">
                                Stage {m.stageNo ?? "?"}
                                {!m.line ? " · shared" : ""}
                              </span>
                              <span
                                className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  on
                                    ? "bg-violet-600 text-white"
                                    : "bg-white text-gray-500 ring-1 ring-gray-200"
                                }`}
                              >
                                {on ? (
                                  <>
                                    <Check size={11} /> Assigned
                                  </>
                                ) : (
                                  <>
                                    <Plus size={11} /> Assign
                                  </>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* One line, not three empty boxes. Says what cannot be done
                        here and where to fix it, without taking over the panel. */}
                    {stagesWithoutMachine.length > 0 && (
                      <p className="mt-2 text-[10.5px] text-amber-700">
                        Stage {stagesWithoutMachine.join(", ")} {stagesWithoutMachine.length > 1 ? "have" : "has"} no
                        machine on {activeLine || "this line"} — nobody can be assigned there until one is added in{" "}
                        <b>Machines data</b>.
                      </p>
                    )}
                    <p className="mt-2 text-[10.5px] text-gray-500">
                      Assigning a machine also <b>grants</b> that machine&apos;s stage — their console
                      opens up on next refresh, and un-assigning revokes it. Their role is never edited.
                    </p>
                  </div>

                  {/* their machines outside the line in view — nothing stays invisible */}
                  {elsewhere.length > 0 && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                        Also assigned elsewhere
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {elsewhere.map((a) => (
                          <span
                            key={a.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-2.5 pr-1 text-[11.5px] font-medium text-amber-800 ring-1 ring-amber-200"
                          >
                            {a.machineName}
                            {a.line ? <span className="text-[10px] opacity-70">{a.line}</span> : null}
                            <button
                              type="button"
                              onClick={() => removeMachine(a)}
                              disabled={del.isPending}
                              className="rounded-full p-0.5 hover:bg-black/10 disabled:opacity-40"
                              title="Remove assignment"
                            >
                              <Trash2 size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[10.5px] text-amber-700/80">
                        These sit outside {activeLine}. If the operator is scoped they cannot reach
                        them — remove the chip, or add that line above.
                      </p>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Error footer OUTSIDE the scroll — a refusal below the fold looks like
            nothing happened (same lesson as the stage/machine modals). */}
        {err && (
          <div className="flex shrink-0 items-start gap-2 border-t border-rose-100 bg-rose-50 px-5 py-3 text-[12px] font-medium text-rose-700">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> <span>{err}</span>
          </div>
        )}
      </div>
    </div>
  );
}