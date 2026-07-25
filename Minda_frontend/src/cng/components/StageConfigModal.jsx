// Minda_frontend/src/cng/components/StageConfigModal.jsx
import { useState } from "react";
import {
  X, Workflow, Loader2, Check, AlertTriangle, Trash2, Plus, HardHat, Radio, Film, Lock,
} from "lucide-react";
import {
  useCngStages,
  useAddCngStage,
  useUpdateCngStage,
  useDeleteCngStage,
} from "../hooks/useCng";

// The LINE manager: the plant admin defines the stages themselves.
//
// A stage owns everything about how work is captured there:
//   • type — 'man' (the operator fills the form below) or 'auto' (values arrive
//     from the PLC on POST /cng/ingest and render as live gauges)
//   • form — the fields a manual stage's operator fills on Complete
//   • animation — which Process-view scene to draw
// Every machine standing at the stage inherits all of it, which is why the
// Machines modal has no type picker and no form builder.
//
// APPEND-ONLY — and that is not a UI simplification. stage_no is denormalised
// into cng_cylinder (current_stage / fail_stage), cng_stage_record, cng_machine,
// cng_machine_reading and cng_defect, and the flow advances a pipe with
// `stage + 1`, so the number IS the position in the line. Inserting or reordering
// would silently re-point every historical record at a different operation. The
// server refuses it; this UI doesn't offer it.
//
// STAGE 1 IS SPECIAL. Pipe Cutting is the entry point: its form is the built-in
// cut form (CUTTING_FORM in data/stages.js) because those fields mint the Pipe ID
// and land in real columns (heat_no, length_a…, taper, diameter, model). A
// generic form builder can't do that, so stage 1 doesn't get one.

// Scenes that exist in StageAnimation.jsx today. A new stage gets no animation —
// it renders the placeholder until someone writes a scene and registers a key.
const ANIMATIONS = [
  { key: "", label: "None — placeholder" },
  { key: "cut", label: "Cutting (saw)" },
  { key: "spin", label: "Bottom spinning (roller)" },
  { key: "mill", label: "Milling (caliper)" },
  { key: "mark", label: "Marking (serial)" },
  { key: "neck", label: "Neck spinning (roller)" },
];

const ICONS = [
  { key: "", label: "Default (dot)" },
  { key: "scissors", label: "Scissors" },
  { key: "rotate-cw", label: "Rotate" },
  { key: "cog", label: "Cog" },
  { key: "tag", label: "Tag" },
  { key: "refresh-cw", label: "Refresh" },
  { key: "flame", label: "Flame" },
  { key: "gauge", label: "Gauge" },
  { key: "wrench", label: "Wrench" },
];

const emptyField = () => ({ key: "", label: "", unit: "", min: "", max: "", dec: 0, required: false });

// The operator form for a MANUAL stage. Each row becomes one input on the station
// console, for every machine at this stage. `key` is generated server-side from
// the label on first save and then kept stable, so renaming a label never orphans
// the readings already recorded under it.
function FieldBuilder({ fields, onChange, inp }) {
  const set = (i, k, v) => onChange(fields.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  const add = () => onChange([...fields, emptyField()]);
  const remove = (i) => onChange(fields.filter((_, j) => j !== i));

  return (
    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/50 p-2">
      <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
        <HardHat size={12} className="text-amber-600" />
        <span className="text-[11px] font-semibold text-amber-800">Operator form</span>
        <span className="text-[10.5px] text-amber-600/80">
          {fields.length
            ? `${fields.length} field${fields.length > 1 ? "s" : ""} — every machine here shows these`
            : "no fields yet — the operator will just Start/Complete"}
        </span>
      </div>

      {fields.length > 0 && (
        <div className="mb-1 grid grid-cols-[1.6fr_60px_60px_60px_44px_28px] gap-1.5 px-0.5 text-[9.5px] font-medium text-amber-700/70">
          <span>Label</span><span>Unit</span><span>Min</span><span>Max</span><span>Dec</span><span></span>
        </div>
      )}

      {fields.map((f, i) => (
        <div key={i} className="mb-1 grid grid-cols-[1.6fr_60px_60px_60px_44px_28px] items-center gap-1.5">
          <input value={f.label} onChange={(e) => set(i, "label", e.target.value)} placeholder="e.g. Bore Dia" className={`${inp} h-8 w-full text-[12px]`} />
          <input value={f.unit} onChange={(e) => set(i, "unit", e.target.value)} placeholder="mm" className={`${inp} h-8 w-full text-[12px]`} />
          <input value={f.min ?? ""} onChange={(e) => set(i, "min", e.target.value)} placeholder="—" inputMode="decimal" className={`${inp} h-8 w-full font-mono text-[12px]`} />
          <input value={f.max ?? ""} onChange={(e) => set(i, "max", e.target.value)} placeholder="—" inputMode="decimal" className={`${inp} h-8 w-full font-mono text-[12px]`} />
          <input value={f.dec ?? 0} onChange={(e) => set(i, "dec", e.target.value)} inputMode="numeric" title="Decimal places (0-4)" className={`${inp} h-8 w-full font-mono text-[12px]`} />
          <button onClick={() => remove(i)} title="Remove field" className="inline-flex h-8 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-rose-50 hover:text-rose-500">
            <Trash2 size={12} />
          </button>
        </div>
      ))}

      <button onClick={add} className="mt-0.5 inline-flex h-7 items-center gap-1 rounded-md border border-amber-300 bg-white px-2 text-[11px] font-semibold text-amber-700 hover:bg-amber-50">
        <Plus size={11} /> Add field
      </button>
      <p className="mt-1.5 px-0.5 text-[10px] text-amber-700/70">
        Min/Max are optional guard-rails shown to the operator. Leave blank for a free value.
      </p>
    </div>
  );
}

export default function StageConfigModal({ onClose }) {
  const stagesQ = useCngStages();
  const add = useAddCngStage();
  const upd = useUpdateCngStage();
  const del = useDeleteCngStage();
  const rows = stagesQ.data?.data || [];
  const lastNo = rows.length ? Math.max(...rows.map((r) => r.stageNo)) : 0;

  const [draft, setDraft] = useState({}); // stageNo -> partial
  const [neu, setNeu] = useState({ name: "", type: "man", fields: [], animationKey: "", iconKey: "" });
  const [saved, setSaved] = useState(null);

  const dv = (no, field, fallback) => {
    const v = draft[no]?.[field];
    return v == null ? fallback : v;
  };
  const setD = (no, field, val) => setDraft((s) => ({ ...s, [no]: { ...s[no], [field]: val } }));

  const saveRow = (r) => {
    const type = dv(r.stageNo, "type", r.type);
    upd.mutate(
      {
        stageNo: r.stageNo,
        name: dv(r.stageNo, "name", r.name),
        type,
        // Only send the form for a manual stage — the server clears it for auto.
        formFields: type === "man" ? dv(r.stageNo, "fields", r.formFields || []) : [],
        animationKey: dv(r.stageNo, "animationKey", r.animationKey || ""),
        iconKey: dv(r.stageNo, "iconKey", r.iconKey || ""),
      },
      {
        onSuccess: () => {
          setSaved(r.stageNo);
          setDraft((s) => ({ ...s, [r.stageNo]: {} }));
          setTimeout(() => setSaved((m) => (m === r.stageNo ? null : m)), 1500);
        },
      },
    );
  };

  const addStage = () => {
    const name = String(neu.name).trim();
    if (!name) return;
    add.mutate(
      {
        name,
        type: neu.type,
        formFields: neu.type === "man" ? neu.fields : [],
        animationKey: neu.animationKey,
        iconKey: neu.iconKey,
      },
      { onSuccess: () => setNeu({ name: "", type: "man", fields: [], animationKey: "", iconKey: "" }) },
    );
  };

  const removeConfirm = (r) => {
    // The server is the authority — it refuses a stage that has pipe history,
    // machines, or pipes waiting at it, because deleting one would leave records
    // pointing at a stage that no longer exists. Its refusal now lands in the
    // pinned banner at the bottom of the modal, so the reason is always visible.
    // eslint-disable-next-line no-alert
    if (window.confirm(`Remove stage ${r.stageNo} (${r.name})?\n\nThe server will refuse if any pipe has already passed through it, if it still has machines, or if pipes are waiting at it.`)) {
      del.mutate(r.stageNo);
    }
  };

  const loadErr = stagesQ.isError
    ? stagesQ.error?.response?.data?.message || stagesQ.error?.message || "Could not load the line."
    : null;
  const errMsg =
    loadErr ||
    add.error?.response?.data?.message ||
    upd.error?.response?.data?.message ||
    del.error?.response?.data?.message;

  const inp = "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Workflow size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Stages</h2>
              <p className="text-[11px] text-indigo-100">The line itself — each stage's type, operator form &amp; process view</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {stagesQ.isLoading && !stagesQ.isError ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading the line…
            </div>
          ) : (
            <div className="space-y-2.5">
              {rows.map((r) => {
                const type = dv(r.stageNo, "type", r.type);
                const isCutting = r.stageNo === 1;
                const fields = dv(r.stageNo, "fields", r.formFields || []);
                return (
                  <div key={r.stageNo} className="rounded-xl border border-gray-100 bg-gray-50/60 p-2.5">
                    <div className="grid grid-cols-[34px_1.6fr_110px_1.1fr_1fr_auto_auto] items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-[12px] font-bold text-white">
                        {r.stageNo}
                      </span>
                      <input
                        value={dv(r.stageNo, "name", r.name)}
                        onChange={(e) => setD(r.stageNo, "name", e.target.value)}
                        className={`${inp} w-full font-medium`}
                      />
                      <select
                        value={type}
                        onChange={(e) => setD(r.stageNo, "type", e.target.value)}
                        className={`${inp} w-full`}
                        disabled={isCutting}
                        title={isCutting ? "Pipe Cutting is always a manual entry station — it mints the Pipe ID" : "Manual = operator form · Auto = PLC values"}
                      >
                        <option value="man">Manual</option>
                        <option value="auto">Auto (PLC)</option>
                      </select>
                      <select
                        value={dv(r.stageNo, "animationKey", r.animationKey || "")}
                        onChange={(e) => setD(r.stageNo, "animationKey", e.target.value)}
                        className={`${inp} w-full`}
                        title="Process-view scene"
                      >
                        {ANIMATIONS.map((a) => (
                          <option key={a.key} value={a.key}>{a.label}</option>
                        ))}
                      </select>
                      <select
                        value={dv(r.stageNo, "iconKey", r.iconKey || "")}
                        onChange={(e) => setD(r.stageNo, "iconKey", e.target.value)}
                        className={`${inp} w-full`}
                        title="Pipeline node icon"
                      >
                        {ICONS.map((i) => (
                          <option key={i.key} value={i.key}>{i.label}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => saveRow(r)}
                        disabled={upd.isPending}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[12px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                      >
                        {saved === r.stageNo ? <Check size={13} /> : "Save"}
                      </button>
                      <button
                        onClick={() => removeConfirm(r)}
                        disabled={del.isPending || r.stageNo !== lastNo}
                        title={r.stageNo !== lastNo ? "Only the last stage can be removed — deleting from the middle would renumber the line and re-point existing pipe history" : "Remove this stage"}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-25"
                      >
                        {r.stageNo !== lastNo ? <Lock size={14} /> : <Trash2 size={15} />}
                      </button>
                    </div>

                    {!r.hasAnimation && (
                      <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[10.5px] text-gray-400">
                        <Film size={11} /> No process-view animation — showing the placeholder. Write a scene in <code className="font-mono">StageAnimation.jsx</code>, register its key, then pick it here.
                      </div>
                    )}

                    {isCutting ? (
                      <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[10.5px] text-amber-700/80">
                        <HardHat size={11} /> Pipe Cutting uses the built-in cut form (heat, A/B/C, taper, diameter, model) — it mints the Pipe ID, so it isn't editable here.
                      </div>
                    ) : type === "man" ? (
                      <FieldBuilder fields={fields} onChange={(f) => setD(r.stageNo, "fields", f)} inp={inp} />
                    ) : (
                      <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[10.5px] text-blue-600/80">
                        <Radio size={11} /> Values arrive from the PLC on <code className="font-mono">POST /cng/ingest</code> and render as live gauges — no operator form.
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Append a stage to the END of the line */}
              <div className="mt-3 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
                  <Plus size={12} className="text-indigo-600" />
                  <span className="text-[11px] font-semibold text-indigo-800">
                    Add stage {lastNo + 1} — to the end of the line
                  </span>
                </div>
                <div className="grid grid-cols-[34px_1.6fr_110px_1.1fr_1fr_auto] items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-200 text-[12px] font-bold text-indigo-700">
                    {lastNo + 1}
                  </span>
                  <input
                    value={neu.name}
                    onChange={(e) => setNeu((n) => ({ ...n, name: e.target.value }))}
                    placeholder="e.g. CNG Heat Treatment"
                    className={`${inp} w-full`}
                  />
                  <select value={neu.type} onChange={(e) => setNeu((n) => ({ ...n, type: e.target.value }))} className={`${inp} w-full`}>
                    <option value="man">Manual</option>
                    <option value="auto">Auto (PLC)</option>
                  </select>
                  <select value={neu.animationKey} onChange={(e) => setNeu((n) => ({ ...n, animationKey: e.target.value }))} className={`${inp} w-full`}>
                    {ANIMATIONS.map((a) => (
                      <option key={a.key} value={a.key}>{a.label}</option>
                    ))}
                  </select>
                  <select value={neu.iconKey} onChange={(e) => setNeu((n) => ({ ...n, iconKey: e.target.value }))} className={`${inp} w-full`}>
                    {ICONS.map((i) => (
                      <option key={i.key} value={i.key}>{i.label}</option>
                    ))}
                  </select>
                  <button
                    onClick={addStage}
                    disabled={add.isPending || !String(neu.name).trim()}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <Plus size={13} /> Add
                  </button>
                </div>
                {neu.type === "man" && (
                  <FieldBuilder fields={neu.fields} onChange={(f) => setNeu((n) => ({ ...n, fields: f }))} inp={inp} />
                )}
              </div>
            </div>
          )}

          <p className="mt-3 text-[11px] text-gray-400">
            Stages can only be <b>added to the end</b>. A stage's number is stamped onto every pipe record, machine and reading that passed through it, so inserting or reordering would re-point that history at a different operation — the server refuses it. Machines <b>inherit</b> their stage's type and form; add them in <b>Manage machines</b>.
          </p>
        </div>

        {/* Errors live OUTSIDE the scroll area, pinned to the bottom of the modal.
            They used to render after the stage list, inside the scroller — so a
            refused delete on the last stage printed its reason somewhere below the
            fold and the click just looked like it did nothing. A server refusal is
            the most important thing on screen; it must never need scrolling to. */}
        {errMsg && (
          <div className="flex shrink-0 items-start gap-2 border-t border-rose-100 bg-rose-50 px-5 py-3 text-[12px] font-medium text-rose-700">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> <span>{errMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
}