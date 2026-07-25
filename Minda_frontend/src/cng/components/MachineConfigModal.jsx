// Minda_frontend/src/cng/components/MachineConfigModal.jsx
import { useState } from "react";
import { X, Cpu, Loader2, Check, AlertTriangle, Trash2, Plus, ArrowLeftRight, Undo2, HardHat, Radio } from "lucide-react";
import {
  useCngMachines,
  useCngLines,
  useCngStages,
  useSaveCngMachine,
  useDeleteCngMachine,
  useReassignCngMachine,
} from "../hooks/useCng";
import { activeLineNames } from "../lib/lines";

// Machine registry manager: the plant admin defines the "Select machine" list —
// each machine's display name, the stage it runs, and its owning line (blank =
// shared across lines). That's ALL a machine has.
//
// There is deliberately NO type picker and NO form builder here. man/auto and the
// operator form belong to the STAGE (Stages → Manage stages); every machine at a
// stage inherits them, so moving a machine to another stage changes how it
// captures values with no extra step. The type below is shown read-only, purely
// so the admin can see what a machine will do once it's placed.
//
// Editing here never disturbs a machine's live telemetry (status / current pipe /
// last readings) — only its registry fields. The bottom bar converts a machine to
// another stage and back.

export default function MachineConfigModal({ onClose }) {
  const machinesQ = useCngMachines();
  const linesQ = useCngLines();
  const stagesQ = useCngStages();
  const save = useSaveCngMachine();
  const del = useDeleteCngMachine();
  const reassign = useReassignCngMachine();
  const lineNames = activeLineNames(linesQ.data?.data);
  const rows = machinesQ.data?.data || [];
  // The line comes from the server now — no hardcoded stage list.
  const stages = stagesQ.data?.data || [];
  const stageOpts = stages.map((s) => ({ value: s.stageNo, label: `${s.stageNo}. ${s.name}` }));
  const stageBy = (no) => stages.find((s) => s.stageNo === Number(no)) || null;
  const stageLabel = (no) => stageBy(no)?.name || `Stage ${no}`;
  const stageTypeOf = (no) => (stageBy(no)?.type === "auto" ? "auto" : "man");

  const [draft, setDraft] = useState({}); // machineId -> { name, stageNo, line }
  const [neu, setNeu] = useState({ machineId: "", name: "", stageNo: "", line: "" });
  const [saved, setSaved] = useState(null);

  const dv = (id, field, fallback) => {
    const v = draft[id]?.[field];
    return v == null ? fallback : v;
  };
  const setD = (id, field, val) => setDraft((s) => ({ ...s, [id]: { ...s[id], [field]: val } }));

  const saveRow = (row) => {
    const body = {
      machineId: row.id,
      name: dv(row.id, "name", row.name || ""),
      stageNo: Number(dv(row.id, "stageNo", row.stageNo ?? "")) || null,
      line: String(dv(row.id, "line", row.line ?? "")),
    };
    save.mutate(body, {
      onSuccess: () => {
        setSaved(row.id);
        setDraft((s) => ({ ...s, [row.id]: {} }));
        setTimeout(() => setSaved((m) => (m === row.id ? null : m)), 1500);
      },
    });
  };

  const addMachine = () => {
    const machineId = String(neu.machineId).trim();
    if (!machineId) return;
    save.mutate(
      { machineId, name: neu.name.trim(), stageNo: Number(neu.stageNo) || null, line: neu.line || "" },
      { onSuccess: () => setNeu({ machineId: "", name: "", stageNo: "", line: "" }) },
    );
  };

  const removeConfirm = (id) => {
    // eslint-disable-next-line no-alert
    if (window.confirm(`Remove machine "${id}"? It will disappear from the station dropdowns.`)) {
      del.mutate(id);
    }
  };

  // Convert this machine to another stage, or revert it to its home stage.
  const doConvert = (r) => {
    const to = Number(dv(r.id, "convertTo", ""));
    if (!to) return;
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Convert ${r.name || r.id} to ${stageLabel(to)}? It will pull from that stage's queue and take that stage's ${stageTypeOf(to) === "auto" ? "PLC readings" : "operator form"}.`)) return;
    reassign.mutate(
      { machineId: r.id, toStageNo: to },
      { onSuccess: () => setDraft((s) => ({ ...s, [r.id]: { ...s[r.id], convertTo: "" } })) },
    );
  };
  const doRevert = (r) => {
    const home = r.homeStageNo;
    if (!home) return;
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Revert ${r.name || r.id} to its home stage ${stageLabel(home)}?`)) return;
    reassign.mutate({ machineId: r.id, toStageNo: home });
  };

  // A failed LOAD must never masquerade as "No machines yet" — that reads as an
  // empty registry and hides real faults (e.g. a 500 from a missing column after
  // a schema change). Surfaced alongside the mutation errors.
  const loadErr = machinesQ.isError
    ? machinesQ.error?.response?.data?.message || machinesQ.error?.message || "Could not load machines."
    : null;
  const errMsg =
    loadErr ||
    save.error?.response?.data?.message ||
    del.error?.response?.data?.message ||
    reassign.error?.response?.data?.message;

  const inp = "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500";
  const lineSelect = (id, current) => (
    <select value={dv(id, "line", current ?? "")} onChange={(e) => setD(id, "line", e.target.value)} className={`${inp} w-full`}>
      <option value="">Shared</option>
      {lineNames.map((ln) => (
        <option key={ln} value={ln}>{ln}</option>
      ))}
      {current && !lineNames.includes(current) && <option value={current}>{current}</option>}
    </select>
  );

  // Read-only: what this machine will do, decided by the stage it stands at.
  const TypeBadge = ({ stageNo }) => {
    if (!stageNo) return <span className="text-[11px] text-gray-300">—</span>;
    const auto = stageTypeOf(stageNo) === "auto";
    return (
      <span
        title={
          auto
            ? "This stage is Auto — values arrive from the PLC. Change it in Manage stages."
            : "This stage is Manual — the operator fills the stage's form. Change it in Manage stages."
        }
        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-semibold ${auto ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-700"}`}
      >
        {auto ? <Radio size={11} /> : <HardHat size={11} />}
        {auto ? "Auto" : "Manual"}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-teal-600 to-teal-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Cpu size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Machines</h2>
              <p className="text-[11px] text-teal-100">Define the machines, their stage &amp; line — powers the "Select machine" lists</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {machinesQ.isLoading && !machinesQ.isError ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[1fr_1fr_1.2fr_78px_110px_auto_auto] items-center gap-2 px-1 text-[11px] font-medium text-gray-500">
                <span>Machine ID</span>
                <span>Name</span>
                <span>Stage</span>
                <span title="Decided by the stage — edit it in Manage stages">Type</span>
                <span>Line</span>
                <span></span>
                <span></span>
              </div>

              {rows.length === 0 && !machinesQ.isError && (
                <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-6 text-center text-[13px] text-gray-400">
                  No machines yet — add one below (or they self-register as telemetry arrives).
                </div>
              )}

              {rows.map((r) => {
                // Any stage other than the one it's on is a valid conversion target.
                const targets = stages.filter((a) => a.stageNo !== r.stageNo);
                const curStage = dv(r.id, "stageNo", r.stageNo ?? "");
                return (
                <div key={r.id} className="rounded-xl border border-gray-100 bg-gray-50/60 p-2">
                  <div className="grid grid-cols-[1fr_1fr_1.2fr_78px_110px_auto_auto] items-center gap-2">
                    <div className="px-1 truncate font-mono text-[12px] font-semibold text-gray-700" title={r.id}>{r.id}</div>
                    <input
                      value={dv(r.id, "name", r.name || "")}
                      onChange={(e) => setD(r.id, "name", e.target.value)}
                      placeholder="—"
                      className={`${inp} w-full`}
                    />
                    <select
                      value={curStage}
                      onChange={(e) => setD(r.id, "stageNo", e.target.value)}
                      className={`${inp} w-full`}
                    >
                      <option value="">—</option>
                      {stageOpts.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    <TypeBadge stageNo={curStage} />
                    {lineSelect(r.id, r.line)}
                    <button
                      onClick={() => saveRow(r)}
                      disabled={save.isPending}
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-teal-600 px-2.5 text-[12px] font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
                    >
                      {saved === r.id ? <Check size={13} /> : "Save"}
                    </button>
                    <button
                      onClick={() => removeConfirm(r.id)}
                      disabled={del.isPending}
                      title="Remove machine"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {/* conversion bar — re-task the machine to another stage / revert home */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-1.5 pl-1">
                    {r.stageLocked && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-700">
                        <ArrowLeftRight size={11} /> Converted{r.homeStageNo ? ` · home ${stageLabel(r.homeStageNo)}` : ""}
                      </span>
                    )}
                    {r.current && (
                      <span className="text-[10.5px] text-gray-400">busy with {r.current} — finish before converting</span>
                    )}
                    <div className="ml-auto flex items-center gap-1.5">
                      {r.stageLocked && r.homeStageNo ? (
                        <button
                          onClick={() => doRevert(r)}
                          disabled={reassign.isPending || !!r.current}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 text-[11.5px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                          <Undo2 size={12} /> Revert home
                        </button>
                      ) : null}
                      <select
                        value={dv(r.id, "convertTo", "")}
                        onChange={(e) => setD(r.id, "convertTo", e.target.value)}
                        disabled={!targets.length}
                        className={`${inp} h-8`}
                      >
                        <option value="">Convert to…</option>
                        {targets.map((a) => (
                          <option key={a.stageNo} value={a.stageNo}>{a.stageNo}. {a.name}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => doConvert(r)}
                        disabled={reassign.isPending || !!r.current || !dv(r.id, "convertTo", "")}
                        title={r.current ? "Finish the running pipe first" : "Convert to the selected stage"}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2 text-[11.5px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                      >
                        <ArrowLeftRight size={12} /> Convert
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}

              {/* Add a new machine — id, name, stage, line. Nothing else: the stage
                  decides how this machine captures values. */}
              <div className="mt-3 grid grid-cols-[1fr_1fr_1.2fr_78px_110px_auto] items-center gap-2 rounded-xl border-2 border-dashed border-teal-200 bg-teal-50/40 p-2">
                <input
                  value={neu.machineId}
                  onChange={(e) => setNeu((n) => ({ ...n, machineId: e.target.value }))}
                  placeholder="e.g. PC-02"
                  className={`${inp} w-full font-mono`}
                />
                <input
                  value={neu.name}
                  onChange={(e) => setNeu((n) => ({ ...n, name: e.target.value }))}
                  placeholder="e.g. Pipe Cutting 2"
                  className={`${inp} w-full`}
                />
                <select
                  value={neu.stageNo}
                  onChange={(e) => setNeu((n) => ({ ...n, stageNo: e.target.value }))}
                  className={`${inp} w-full`}
                >
                  <option value="">Pick a stage…</option>
                  {stageOpts.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <TypeBadge stageNo={neu.stageNo} />
                <select
                  value={neu.line}
                  onChange={(e) => setNeu((n) => ({ ...n, line: e.target.value }))}
                  className={`${inp} w-full`}
                >
                  <option value="">Shared</option>
                  {lineNames.map((ln) => (
                    <option key={ln} value={ln}>{ln}</option>
                  ))}
                </select>
                <button
                  onClick={addMachine}
                  disabled={save.isPending || !String(neu.machineId).trim() || !neu.stageNo}
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Plus size={13} /> Add
                </button>
              </div>
            </div>
          )}

          <p className="mt-3 text-[11px] text-gray-400">
            A machine has no type or form of its own — it <b>inherits its stage's</b>. An <b>Auto</b> stage takes its values from the PLC (<code className="font-mono">POST /cng/ingest</code>); a <b>Manual</b> stage shows the operator the stage's form. Change either in <b>Manage stages</b>. A machine left on <b>Shared</b> shows under every line. Editing here keeps the machine's live status &amp; readings intact.
            <br />
            <span className="text-amber-600">Tip:</span> put a number in a Pipe&nbsp;Cutting machine's name (&ldquo;Pipe Cutting <b>2</b>&rdquo;) — the Pipe ID takes its digit from there, so a name without one always mints <code className="font-mono">Pipecutting1</code>.
          </p>
        </div>

        {/* Pinned outside the scroller — see StageConfigModal for why. */}
        {errMsg && (
          <div className="flex shrink-0 items-start gap-2 border-t border-rose-100 bg-rose-50 px-5 py-3 text-[12px] font-medium text-rose-700">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> <span>{errMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
}