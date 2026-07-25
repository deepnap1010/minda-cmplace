import { useState } from "react";
import { X, GitBranch, Loader2, Check, AlertTriangle, Trash2, Plus } from "lucide-react";
import { useCngLines, useUpsertCngLine, useDeleteCngLine } from "../hooks/useCng";

// Production-line registry manager: the plant admin can add lines (Suzuki, Tata,
// …), edit a line's short code, toggle whether it shows in the operator "Select
// line" dropdown, and remove lines. Lines group the models + machines that
// belong to them (each model/machine is tied to one line or left shared).
export default function LineConfigModal({ onClose }) {
  const linesQ = useCngLines();
  const upsert = useUpsertCngLine();
  const del = useDeleteCngLine();
  const rows = linesQ.data?.data || [];

  const [draft, setDraft] = useState({}); // name -> { code }
  const [neu, setNeu] = useState({ name: "", code: "" });
  const [saved, setSaved] = useState(null);

  const dv = (name, field, fallback) => {
    const v = draft[name]?.[field];
    return v == null ? fallback : v;
  };
  const setD = (name, field, val) =>
    setDraft((s) => ({ ...s, [name]: { ...s[name], [field]: val } }));

  const saveRow = (row) => {
    const code = String(dv(row.name, "code", row.code || "")).trim();
    upsert.mutate(
      { name: row.name, code, active: row.active !== false },
      {
        onSuccess: () => {
          setSaved(row.name);
          setDraft((s) => ({ ...s, [row.name]: {} }));
          setTimeout(() => setSaved((m) => (m === row.name ? null : m)), 1500);
        },
      },
    );
  };

  const toggleActive = (row) =>
    upsert.mutate({ name: row.name, code: row.code || "", active: !(row.active !== false) });

  const addLine = () => {
    const name = String(neu.name).trim();
    const code = String(neu.code).trim();
    if (!name) return;
    upsert.mutate({ name, code, active: true }, { onSuccess: () => setNeu({ name: "", code: "" }) });
  };

  const removeConfirm = (name) => {
    // eslint-disable-next-line no-alert
    if (window.confirm(`Remove line "${name}"? Its models/machines will become unassigned.`)) {
      del.mutate(name);
    }
  };

  const errMsg = upsert.error?.response?.data?.message || del.error?.response?.data?.message;
  const inp = "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <GitBranch size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Production lines</h2>
              <p className="text-[11px] text-indigo-100">Add lines (Suzuki, Tata…) — they filter the model &amp; machine lists</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {linesQ.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[1fr_90px_auto_auto_auto] items-center gap-2 px-1 text-[11px] font-medium text-gray-500">
                <span>Line name</span>
                <span>Code</span>
                <span>Shown</span>
                <span></span>
                <span></span>
              </div>

              {rows.length === 0 && (
                <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-6 text-center text-[13px] text-gray-400">
                  No lines yet — add your first below.
                </div>
              )}

              {rows.map((r) => (
                <div key={r.name} className="grid grid-cols-[1fr_90px_auto_auto_auto] items-center gap-2 rounded-xl border border-gray-100 bg-gray-50/60 p-2">
                  <div className="px-1 text-sm font-semibold text-gray-800">{r.name}</div>
                  <input
                    value={dv(r.name, "code", r.code || "")}
                    onChange={(e) => setD(r.name, "code", e.target.value)}
                    placeholder="—"
                    maxLength={20}
                    className={`${inp} w-full font-mono`}
                  />
                  <button
                    onClick={() => toggleActive(r)}
                    title={r.active !== false ? "Shown to operators — click to hide" : "Hidden — click to show"}
                    className={`inline-flex h-6 w-11 items-center rounded-full px-0.5 transition ${r.active !== false ? "bg-emerald-500" : "bg-gray-300"}`}
                  >
                    <span className={`h-5 w-5 rounded-full bg-white shadow transition ${r.active !== false ? "translate-x-5" : ""}`} />
                  </button>
                  <button
                    onClick={() => saveRow(r)}
                    disabled={upsert.isPending}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[12px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    {saved === r.name ? <Check size={13} /> : "Save"}
                  </button>
                  <button
                    onClick={() => removeConfirm(r.name)}
                    disabled={del.isPending}
                    title="Remove line"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}

              {/* Add a new line */}
              <div className="mt-3 grid grid-cols-[1fr_90px_auto] items-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-2">
                <input
                  value={neu.name}
                  onChange={(e) => setNeu((n) => ({ ...n, name: e.target.value }))}
                  placeholder="e.g. Suzuki"
                  className={`${inp} w-full`}
                />
                <input
                  value={neu.code}
                  onChange={(e) => setNeu((n) => ({ ...n, code: e.target.value }))}
                  placeholder="code"
                  maxLength={20}
                  className={`${inp} w-full font-mono`}
                />
                <button
                  onClick={addLine}
                  disabled={upsert.isPending || !String(neu.name).trim()}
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
            Tie a model to a line in the <b>Models &amp; serial numbers</b> panel, and a machine to a line in the
            <b> Machines</b> panel. A model/machine left without a line is shared across every line.
          </p>
        </div>
      </div>
    </div>
  );
}
