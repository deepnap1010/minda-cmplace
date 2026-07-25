// Minda_frontend/src/cng/components/SerialConfigModal.jsx
import { useState } from "react";
import {
  X,
  Hash,
  Layers,
  Loader2,
  Check,
  AlertTriangle,
  Trash2,
  Plus,
  Ruler,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useCngSerialConfig, useUpsertCngModel, useDeleteCngModel, useCngLines } from "../hooks/useCng";
import { activeLineNames } from "../lib/lines";

// Full model registry manager: the plant admin can add models, edit each model's
// serial PREFIX, set the next serial number, and remove models. Applies to all
// operators (drives the cut-form model dropdown + serial).
// Per-model accept/reject ranges for the Pipe Cutting measurements.
//
// Per MODEL because they're physical — a 77 L cylinder is not the size of a 55 L
// one. One global range would have to span every model to avoid false rejects,
// and would then catch nothing.
//
// Length and thickness are measured at three points (A/B/C) and share one range:
// three readings of the same dimension, not three dimensions.
//
// The server re-checks every value on submit (cuttingEntry) — these fields decide
// what "good" means, they are not the enforcement.
const LIMIT_ROWS = [
  { key: "length", label: "Length A/B/C", unit: "mm" },
  { key: "thickness", label: "Thickness A/B/C", unit: "mm" },
  { key: "taper", label: "Taper", unit: "" },
  { key: "diameter", label: "Diameter", unit: "mm" },
];

// Per-model material sizes. Edited as one line per size rather than a chip
// widget: the admin is transcribing a spec sheet, and a textarea takes a pasted
// column straight from it. Blank lines and duplicates are dropped on save, so a
// stray newline can never become an empty option in the operator's dropdown.
function MaterialPanel({ sizes, usingDefault, defaults, onChange }) {
  const text = (sizes || []).join("\n");
  return (
    <div className="mt-1.5 rounded-lg border border-teal-100 bg-teal-50/40 p-2.5">
      <div className="mb-1.5 flex items-center gap-1.5">
        <Layers size={12} className="text-teal-600" />
        <span className="text-[11px] font-semibold text-teal-800">Material sizes</span>
        <span className="text-[10.5px] text-teal-700/70">
          the raw pipe stock this model may be cut from — one per line
        </span>
      </div>
      <textarea
        value={text}
        onChange={(e) => onChange(e.target.value.split("\n"))}
        rows={Math.max(3, (sizes || []).length + 1)}
        placeholder={defaults.join("\n")}
        className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 font-mono text-[12px] leading-relaxed outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
      />
      <p className="mt-1.5 text-[10.5px] text-teal-700/80">
        {usingDefault ? (
          <>
            Empty — this model currently offers the plant defaults ({defaults.join(", ")}). Type
            sizes here to override them for this model only.
          </>
        ) : (
          <>Only these appear in the cut form for this model. Clear the box to go back to the plant defaults.</>
        )}
      </p>
    </div>
  );
}

function LimitsPanel({ limits, onChange, inp }) {
  const val = (k, b) => limits?.[k]?.[b] ?? "";
  const set = (k, b, v) => {
    const next = { ...(limits || {}) };
    const row = { ...(next[k] || {}) };
    if (String(v).trim() === "") delete row[b];
    else row[b] = v;
    if (Object.keys(row).length) next[k] = row;
    else delete next[k];
    onChange(next);
  };
  // A min above its max can never pass — flag it here rather than let the server
  // reject every pipe of this model later.
  const inverted = (k) => {
    const lo = parseFloat(val(k, "min"));
    const hi = parseFloat(val(k, "max"));
    return Number.isFinite(lo) && Number.isFinite(hi) && lo > hi;
  };
  return (
    <div className="mt-1.5 rounded-lg border border-violet-200 bg-violet-50/50 p-2">
      <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
        <Ruler size={12} className="text-violet-600" />
        <span className="text-[11px] font-semibold text-violet-800">Cut limits</span>
        <span className="text-[10.5px] text-violet-600/80">
          the operator can&apos;t cut a pipe outside these — leave blank to not check
        </span>
      </div>
      <div className="mb-1 grid grid-cols-[1.3fr_1fr_1fr] gap-1.5 px-0.5 text-[9.5px] font-medium text-violet-700/70">
        <span></span><span>Min</span><span>Max</span>
      </div>
      {LIMIT_ROWS.map((f) => (
        <div key={f.key} className="mb-1 grid grid-cols-[1.3fr_1fr_1fr] items-center gap-1.5">
          <span className="px-0.5 text-[11.5px] font-medium text-gray-600">
            {f.label}
            {f.unit ? <span className="text-gray-400"> ({f.unit})</span> : null}
          </span>
          {["min", "max"].map((b) => (
            <input
              key={b}
              value={val(f.key, b)}
              onChange={(e) => set(f.key, b, e.target.value)}
              placeholder="—"
              inputMode="decimal"
              className={`${inp} h-8 w-full font-mono text-[12px] ${inverted(f.key) ? "border-rose-300" : ""}`}
            />
          ))}
        </div>
      ))}
      <p className="mt-1 px-0.5 text-[10px] text-violet-700/70">
        Blank = no bound on that side. A floor with no ceiling is fine.
      </p>
    </div>
  );
}

export default function SerialConfigModal({ onClose }) {
  const cfgQ = useCngSerialConfig();
  const upsert = useUpsertCngModel();
  const del = useDeleteCngModel();
  const linesQ = useCngLines();
  const lineNames = activeLineNames(linesQ.data?.data);
  const rows = cfgQ.data?.data || [];

  const [draft, setDraft] = useState({}); // model -> { prefix, next, line }
  const [neu, setNeu] = useState({ model: "", prefix: "", next: "", line: "", limits: {}, materialSizes: [] });
  const [openLimits, setOpenLimits] = useState(null); // model whose limits panel is open
  const [openMat, setOpenMat] = useState(null); // model whose material-sizes panel is open
  const [saved, setSaved] = useState(null);

  const dv = (model, field, fallback) => {
    const v = draft[model]?.[field];
    return v == null ? fallback : v;
  };
  const setD = (model, field, val) =>
    setDraft((s) => ({ ...s, [model]: { ...s[model], [field]: val } }));

  const saveRow = (row) => {
    const prefix = String(dv(row.model, "prefix", row.prefix)).trim();
    const nextRaw = draft[row.model]?.next;
    const nextNumber = nextRaw && String(nextRaw).trim() ? parseInt(String(nextRaw).replace(/[^0-9]/g, ""), 10) : 0;
    const line = String(dv(row.model, "line", row.line ?? "")); // "" = shared
    // Prefix is optional — "" means plain numeric serials for this model.
    upsert.mutate(
      {
        model: row.model,
        prefix,
        nextNumber,
        line,
        limits: dv(row.model, "limits", row.limits || {}),
        materialSizes: dv(row.model, "materialSizes", row.ownMaterialSizes || []),
      },
      {
        onSuccess: () => {
          setSaved(row.model);
          setDraft((s) => ({ ...s, [row.model]: {} }));
          setTimeout(() => setSaved((m) => (m === row.model ? null : m)), 1500);
        },
      },
    );
  };

  const addModel = () => {
    const model = String(neu.model).replace(/[^0-9]/g, "");
    const prefix = String(neu.prefix).trim();
    const nextNumber = neu.next ? parseInt(String(neu.next).replace(/[^0-9]/g, ""), 10) : 0;
    if (!model) return; // prefix is optional
    upsert.mutate(
      { model, prefix, nextNumber, line: neu.line || "", limits: neu.limits, materialSizes: neu.materialSizes },
      { onSuccess: () => setNeu({ model: "", prefix: "", next: "", line: "", limits: {}, materialSizes: [] }) },
    );
  };

  const errMsg = upsert.error?.response?.data?.message || del.error?.response?.data?.message;
  const inp = "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Hash size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Models &amp; serial numbers</h2>
              <p className="text-[11px] text-blue-100">Add models, set the prefix &amp; next serial — applies to all operators</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {cfgQ.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[1fr_64px_110px_1fr_auto_auto] items-center gap-2 px-1 text-[11px] font-medium text-gray-500">
                <span>Model (litre)</span>
                <span>Prefix</span>
                <span>Line</span>
                <span>Next serial</span>
                <span></span>
                <span></span>
              </div>

              {rows.map((r) => {
                const lims = dv(r.model, "limits", r.limits || {});
                const nSet = Object.keys(lims || {}).length;
                const open = openLimits === r.model;
                return (
                <div key={r.model} className="rounded-xl border border-gray-100 bg-gray-50/60 p-2">
                <div className="grid grid-cols-[1fr_64px_110px_1fr_auto_auto] items-center gap-2">
                  <div className="px-1">
                    <div className="text-sm font-semibold text-gray-800">{r.model} L</div>
                    <div className="font-mono text-[10px] text-blue-600">now: {r.nextSerial}</div>
                  </div>
                  <input
                    value={dv(r.model, "prefix", r.prefix)}
                    onChange={(e) => setD(r.model, "prefix", e.target.value.toUpperCase())}
                    className={`${inp} w-full font-mono uppercase`}
                    maxLength={10}
                  />
                  <select
                    value={dv(r.model, "line", r.line ?? "")}
                    onChange={(e) => setD(r.model, "line", e.target.value)}
                    className={`${inp} w-full`}
                    title="Owning line (blank = shared across all lines)"
                  >
                    <option value="">Shared</option>
                    {lineNames.map((ln) => (
                      <option key={ln} value={ln}>{ln}</option>
                    ))}
                    {/* keep a current value that's no longer in the active list */}
                    {r.line && !lineNames.includes(r.line) && <option value={r.line}>{r.line}</option>}
                  </select>
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-xs text-gray-400">{dv(r.model, "prefix", r.prefix)}</span>
                    <input
                      value={draft[r.model]?.next ?? ""}
                      onChange={(e) => setD(r.model, "next", e.target.value)}
                      placeholder={String(r.nextNumber)}
                      inputMode="numeric"
                      className={`${inp} w-full font-mono`}
                    />
                  </div>
                  <button
                    onClick={() => saveRow(r)}
                    disabled={upsert.isPending}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-[12px] font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    {saved === r.model ? <><Check size={13} /></> : "Save"}
                  </button>
                  <button
                    onClick={() => removeConfirm(r.model, del)}
                    disabled={del.isPending}
                    title="Remove model"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {/* Limits live behind a toggle: eight more inputs inline would make
                    the row unusable, and most edits here are prefix/serial, not
                    limits. The badge means the row still says at a glance whether
                    this model is checked at all. */}
                <button
                  onClick={() => setOpenLimits(open ? null : r.model)}
                  className="mt-1.5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50"
                >
                  {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <Ruler size={11} /> Cut limits
                  {nSet ? (
                    <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                      {nSet} set
                    </span>
                  ) : (
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">
                      not checked
                    </span>
                  )}
                </button>
                {open && (
                  <LimitsPanel
                    limits={lims}
                    onChange={(v) => setD(r.model, "limits", v)}
                    inp={inp}
                  />
                )}
                {(() => {
                  const own = dv(r.model, "materialSizes", r.ownMaterialSizes || []);
                  const clean = own.map((x) => String(x).trim()).filter(Boolean);
                  const matOpen = openMat === r.model;
                  return (
                    <>
                      <button
                        onClick={() => setOpenMat(matOpen ? null : r.model)}
                        className="mt-1.5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                      >
                        {matOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        <Layers size={11} /> Material sizes
                        {clean.length ? (
                          <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">
                            {clean.length} set
                          </span>
                        ) : (
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">
                            plant default
                          </span>
                        )}
                      </button>
                      {matOpen && (
                        <MaterialPanel
                          sizes={own}
                          usingDefault={clean.length === 0}
                          defaults={r.materialSizes || []}
                          onChange={(v) => setD(r.model, "materialSizes", v)}
                        />
                      )}
                    </>
                  );
                })()}
                </div>
                );
              })}

              {/* Add a new model */}
              <div className="mt-3 grid grid-cols-[1fr_64px_110px_1fr_auto] items-center gap-2 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/40 p-2">
                <input
                  value={neu.model}
                  onChange={(e) => setNeu((n) => ({ ...n, model: e.target.value }))}
                  placeholder="e.g. 70"
                  inputMode="numeric"
                  className={`${inp} w-full`}
                />
                <input
                  value={neu.prefix}
                  onChange={(e) => setNeu((n) => ({ ...n, prefix: e.target.value.toUpperCase() }))}
                  placeholder="optional"
                  maxLength={10}
                  title="Serial prefix (optional) — leave blank for plain numeric serials"
                  className={`${inp} w-full font-mono uppercase`}
                />
                <select
                  value={neu.line}
                  onChange={(e) => setNeu((n) => ({ ...n, line: e.target.value }))}
                  className={`${inp} w-full`}
                  title="Owning line (blank = shared)"
                >
                  <option value="">Shared</option>
                  {lineNames.map((ln) => (
                    <option key={ln} value={ln}>{ln}</option>
                  ))}
                </select>
                <input
                  value={neu.next}
                  onChange={(e) => setNeu((n) => ({ ...n, next: e.target.value }))}
                  placeholder="start serial (opt.)"
                  inputMode="numeric"
                  className={`${inp} w-full font-mono`}
                />
                <button
                  onClick={addModel}
                  disabled={upsert.isPending || !String(neu.model).trim()}
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Plus size={13} /> Add
                </button>
              </div>
            </div>
          )}

          {errMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
              <AlertTriangle size={14} /> {errMsg}
            </div>
          )}
          <p className="mt-3 text-[11px] text-gray-400">
            Each model has its own sequence. The next serial starts <b>exactly</b> at the number you set (it only skips numbers already used, so serials never duplicate). The prefix is <b>optional</b> — leave it blank for plain numeric serials. If you do set one, it must be unique across models.
          </p>
        </div>
      </div>
    </div>
  );
}

// Confirm before deleting a model (avoids accidental removals from the registry).
function removeConfirm(model, del) {
  // eslint-disable-next-line no-alert
  if (window.confirm(`Remove model ${model} L? Operators will no longer see it in the cut form.`)) {
    del.mutate(model);
  }
}