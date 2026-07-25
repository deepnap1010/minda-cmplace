// Minda_frontend/src/cng/components/ShiftConfigModal.jsx
import { useState } from "react";
import { X, Clock, Loader2, Check, AlertTriangle, Trash2, Plus, Factory } from "lucide-react";
import { useCngCurrentShift, useSetCngShifts } from "../hooks/useCng";

// Shift-timing manager for the CNG module. Edits the SAME plant.shifts the
// Company settings screen owns — one source of truth — so a change here shows up
// immediately in the operator's cutting form (which auto-selects the live shift),
// in Company settings, and anywhere else shifts are read. Overnight windows
// (end <= start, e.g. 23:00 → 07:00) are supported.
export default function ShiftConfigModal({ onClose }) {
  // Shifts live on the PLANT. A super admin owns no single plant by design, so
  // they choose which one they are configuring; a plant admin has exactly one and
  // never sees the picker. Empty = "let the server decide" (own plant, or the
  // only plant on a single-plant install).
  const [plantId, setPlantId] = useState("");
  const shiftQ = useCngCurrentShift(plantId);
  const save = useSetCngShifts();

  // `draft` holds the admin's edits. Until they touch something it stays null and
  // the editor simply RENDERS the server's shifts — derived, not seeded through an
  // effect. That avoids the cascading render setState-in-effect causes, and means
  // the 60s background refetch can never overwrite work in progress: once draft is
  // non-null it wins until the save succeeds.
  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState(false);

  const serverRows = shiftQ.data?.shifts;
  const rows =
    draft ??
    (serverRows?.length
      ? serverRows.map((s) => ({ name: s.name ?? "", start: s.start ?? "", end: s.end ?? "" }))
      : shiftQ.data
        ? [{ name: "A", start: "07:00", end: "15:00" }] // nothing configured yet — offer a starting row
        : []); // still loading

  const setRow = (i, field, val) =>
    setDraft(rows.map((r, idx) => (idx === i ? { ...r, [field]: val } : r)));
  const addRow = () => setDraft([...rows, { name: "", start: "", end: "" }]);
  const removeRow = (i) => setDraft(rows.filter((_, idx) => idx !== i));

  // Mirror of the server's rule so the operator sees the problem before saving.
  const timeOk = (v) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(v || "").trim());
  const localErr = (() => {
    if (shiftQ.data && shiftQ.data.canChoosePlant && !shiftQ.data.plantId)
      return "Pick which plant these shift timings are for.";
    if (rows.length === 0) return "Add at least one shift.";
    if (rows.length > 3) return "A plant can run at most 3 shifts.";
    const seen = new Set();
    for (const r of rows) {
      const n = String(r.name || "").trim();
      if (!n) return "Every shift needs a name.";
      if (seen.has(n.toLowerCase())) return `Duplicate shift name "${n}".`;
      seen.add(n.toLowerCase());
      if (!timeOk(r.start)) return `Shift "${n}" needs a valid start time (HH:MM).`;
      if (!timeOk(r.end)) return `Shift "${n}" needs a valid end time (HH:MM).`;
    }
    return "";
  })();

  const submit = () => {
    if (localErr) return;
    save.mutate(
      {
        plantId: shiftQ.data?.plantId || plantId || "",
        shifts: rows.map((r) => ({
          name: String(r.name).trim(),
          start: String(r.start).trim(),
          end: String(r.end).trim(),
        })),
      },
      {
        onSuccess: () => {
          setDraft(null); // saved — track the server again
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        },
      },
    );
  };

  const serverErr = save.error?.response?.data?.message;
  const current = shiftQ.data?.current || null;
  const inp =
    "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-amber-600 to-amber-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Clock size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Shift timings</h2>
              <p className="text-[11px] text-amber-100">
                The operator&apos;s shift is picked automatically from these times
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {shiftQ.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <>
              {shiftQ.data?.canChoosePlant && (
                <div className="mb-3">
                  <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    <Factory size={12} /> Plant
                  </label>
                  <select
                    value={shiftQ.data?.plantId || ""}
                    onChange={(e) => {
                      setPlantId(e.target.value);
                      setDraft(null); // a different plant has different shifts
                    }}
                    className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                  >
                    <option value="">Select a plant…</option>
                    {(shiftQ.data?.plants || []).map((p) => (
                      <option key={p.plantId} value={p.plantId}>
                        {p.companyName ? `${p.companyName} — ` : ""}
                        {p.plantName}
                        {p.plantCode ? ` (${p.plantCode})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {/* Saving pins this plant as the CNG floor, so an admin — who owns
                  no plant of their own — gets a clock for their own cut form
                  without a second setting to discover. Operators always resolve
                  through their own plant and are unaffected. */}
              {shiftQ.data?.plantId && shiftQ.data?.isCngPlant && (
                <p className="mb-3 text-[11px] text-gray-500">
                  Pipe Cutting reads this plant&apos;s clock to pick the shift.
                </p>
              )}
              {shiftQ.data?.plantName && !shiftQ.data?.canChoosePlant && (
                <div className="mb-3 text-[11.5px] text-gray-500">
                  Setting shifts for{" "}
                  <b className="text-gray-700">
                    {shiftQ.data.companyName ? `${shiftQ.data.companyName} — ` : ""}
                    {shiftQ.data.plantName}
                  </b>
                </div>
              )}
              {current && (
                <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
                  Running now: <b>{current}</b>
                </div>
              )}

              <div className="mb-2 grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                <span>Shift name</span>
                <span className="w-24">Start</span>
                <span className="w-24">End</span>
                <span className="w-7" />
              </div>

              <div className="space-y-2">
                {rows.map((r, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2">
                    <input
                      value={r.name}
                      onChange={(e) => setRow(i, "name", e.target.value)}
                      placeholder="A / Morning"
                      className={inp}
                    />
                    <input
                      type="time"
                      value={r.start}
                      onChange={(e) => setRow(i, "start", e.target.value)}
                      className={`${inp} w-24`}
                    />
                    <input
                      type="time"
                      value={r.end}
                      onChange={(e) => setRow(i, "end", e.target.value)}
                      className={`${inp} w-24`}
                    />
                    <button
                      onClick={() => removeRow(i)}
                      title="Remove this shift"
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>

              {rows.length < 3 && (
                <button
                  onClick={addRow}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-[12.5px] font-medium text-gray-700 hover:bg-gray-100"
                >
                  <Plus size={14} /> Add shift
                </button>
              )}

              <p className="mt-3 text-[11px] leading-relaxed text-gray-500">
                Times are 24-hour. A shift that ends before it starts runs past midnight
                (e.g. 23:00 → 07:00). These are the plant&apos;s shifts — the same ones in
                Company settings.
              </p>

              {(localErr || serverErr) && (
                <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>{serverErr || localErr}</span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">
          {saved && (
            <span className="mr-auto inline-flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-600">
              <Check size={14} /> Saved
            </span>
          )}
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-3.5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Close
          </button>
          <button
            onClick={submit}
            disabled={save.isPending || !!localErr || shiftQ.isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {save.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{" "}
            Save timings
          </button>
        </div>
      </div>
    </div>
  );
}