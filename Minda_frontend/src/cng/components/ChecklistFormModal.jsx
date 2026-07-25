// Minda_frontend/src/cng/components/ChecklistFormModal.jsx
import { useState } from "react";
import {
  X,
  ClipboardList,
  Loader2,
  AlertTriangle,
  Trash2,
  Plus,
  Check,
  RotateCcw,
  ToggleLeft,
  Hash,
} from "lucide-react";
import {
  useCngChecklistTemplates,
  useSetChecklistTemplate,
  useResetChecklistTemplate,
  useCngStages,
} from "../hooks/useCng";

// The builder for each stage's shift-start validation form — what the operator
// fills before they can work, and what the checksheet is built from.
//
// Two field types, deliberately only two: a YES/NO checkpoint, and a NUMBER with
// an optional min/max. Everything on the process spec is one of those, and a
// third type would need its own scoring rule in the submit path, which is where
// a form builder starts silently passing machines it should have failed.
//
// A stage nobody has edited runs the built-in form, so this changes nothing until
// it is used, and "Reset" puts a stage back to that.
export default function ChecklistFormModal({ onClose }) {
  const tplQ = useCngChecklistTemplates();
  const stagesQ = useCngStages();
  const save = useSetChecklistTemplate();
  const reset = useResetChecklistTemplate();

  const templates = tplQ.data?.data || [];
  const stages = stagesQ.data?.data || [];
  const [stageNo, setStageNo] = useState(null);
  const [draft, setDraft] = useState(null); // null = showing what the server has
  const [savedAt, setSavedAt] = useState(null);
  const [err, setErr] = useState("");

  const active = stageNo ?? templates[0]?.stageNo ?? 1;
  const serverItems = templates.find((t) => Number(t.stageNo) === Number(active))?.items || [];
  const isCustom = templates.find((t) => Number(t.stageNo) === Number(active))?.isCustom;
  // Derived, not seeded through an effect: a background refetch can never wipe
  // an edit in progress, and there is no cascading render.
  const items = draft ?? serverItems;

  const stageName = (n) =>
    stages.find((s) => Number(s.stageNo ?? s.no) === Number(n))?.name ||
    templates.find((t) => Number(t.stageNo) === Number(n)) ? `Stage ${n}` : `Stage ${n}`;

  const pickStage = (n) => {
    setStageNo(n);
    setDraft(null); // a different stage has a different form
    setErr("");
  };

  const setItem = (i, patch) =>
    setDraft(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  const addItem = (type) =>
    setDraft([...items, type === "number" ? { label: "", type: "number", unit: "" } : { label: "", type: "bool" }]);
  const removeItem = (i) => setDraft(items.filter((_, idx) => idx !== i));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setDraft(next);
  };

  // Mirror of the server's rules so the admin is told before they submit.
  const localErr = (() => {
    if (!items.length) return "A form needs at least one checkpoint.";
    for (const it of items) {
      if (!String(it.label || "").trim()) return "Every checkpoint needs a label.";
      if (it.type === "number") {
        const min = it.min === "" || it.min == null ? null : Number(it.min);
        const max = it.max === "" || it.max == null ? null : Number(it.max);
        if (min != null && max != null && min > max)
          return `"${it.label}": minimum ${min} is above maximum ${max}.`;
      }
    }
    return "";
  })();

  const submit = () => {
    if (localErr) return;
    setErr("");
    save.mutate(
      { stageNo: active, items },
      {
        onSuccess: () => {
          setDraft(null);
          setSavedAt(active);
          setTimeout(() => setSavedAt((s) => (s === active ? null : s)), 1800);
        },
        onError: (e) => setErr(e?.response?.data?.message || "Could not save the form."),
      },
    );
  };

  const doReset = () => {
    if (!window.confirm(`Reset Stage ${active} to the built-in form? Your custom checkpoints are removed.`))
      return;
    reset.mutate(active, {
      onSuccess: () => setDraft(null),
      onError: (e) => setErr(e?.response?.data?.message || "Could not reset."),
    });
  };

  const inp =
    "h-9 rounded-lg border border-gray-200 bg-white px-2 text-[13px] outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <ClipboardList size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Checklist forms</h2>
              <p className="text-[11px] text-emerald-100">
                What each station's operator must validate before their shift
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tplQ.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <>
              {/* stage tabs */}
              <div className="mb-4 flex flex-wrap gap-1.5">
                {templates.map((t) => (
                  <button
                    key={t.stageNo}
                    onClick={() => pickStage(t.stageNo)}
                    className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
                      Number(active) === Number(t.stageNo)
                        ? "bg-emerald-600 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {stageName(t.stageNo)}
                    {t.isCustom && (
                      <span
                        className={`ml-1.5 rounded px-1 py-0.5 text-[9.5px] font-bold ${
                          Number(active) === Number(t.stageNo)
                            ? "bg-white/25 text-white"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        custom
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {!isCustom && !draft && (
                <p className="mb-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11.5px] text-gray-600">
                  This stage runs the <b>built-in</b> form. Edit anything below and save to make it
                  your own.
                </p>
              )}

              {/* fields */}
              <div className="space-y-2">
                {items.map((it, i) => (
                  <div key={i} className="rounded-xl border border-gray-200 bg-gray-50/60 p-2.5">
                    <div className="flex items-start gap-2">
                      <div className="flex flex-col gap-0.5 pt-1">
                        <button
                          onClick={() => move(i, -1)}
                          disabled={i === 0}
                          className="text-[10px] leading-none text-gray-400 hover:text-gray-700 disabled:opacity-25"
                          title="Move up"
                        >
                          ▲
                        </button>
                        <button
                          onClick={() => move(i, 1)}
                          disabled={i === items.length - 1}
                          className="text-[10px] leading-none text-gray-400 hover:text-gray-700 disabled:opacity-25"
                          title="Move down"
                        >
                          ▼
                        </button>
                      </div>
                      <span className="mt-1.5 w-5 shrink-0 text-center text-[11px] font-bold text-gray-400">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <input
                          value={it.label || ""}
                          onChange={(e) => setItem(i, { label: e.target.value })}
                          placeholder="What must the operator check?"
                          className={`${inp} w-full`}
                        />
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() =>
                              setItem(i, it.type === "number" ? { type: "bool" } : { type: "number" })
                            }
                            title="Switch answer type"
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                              it.type === "number"
                                ? "bg-violet-100 text-violet-700"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {it.type === "number" ? <Hash size={11} /> : <ToggleLeft size={11} />}
                            {it.type === "number" ? "Number" : "Yes / No"}
                          </button>
                          {it.type === "number" && (
                            <>
                              <input
                                value={it.unit ?? ""}
                                onChange={(e) => setItem(i, { unit: e.target.value })}
                                placeholder="unit"
                                className={`${inp} w-20`}
                              />
                              <input
                                value={it.min ?? ""}
                                onChange={(e) => setItem(i, { min: e.target.value })}
                                placeholder="min"
                                className={`${inp} w-20`}
                              />
                              <input
                                value={it.max ?? ""}
                                onChange={(e) => setItem(i, { max: e.target.value })}
                                placeholder="max"
                                className={`${inp} w-20`}
                              />
                              <span className="text-[10.5px] text-gray-500">
                                blank = no bound on that side
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => removeItem(i)}
                        className="mt-1 rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove this checkpoint"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => addItem("bool")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12.5px] font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus size={14} /> Yes / No checkpoint
                </button>
                <button
                  onClick={() => addItem("number")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-[12.5px] font-medium text-violet-700 hover:bg-violet-100"
                >
                  <Plus size={14} /> Number with min / max
                </button>
                {isCustom && (
                  <button
                    onClick={doReset}
                    disabled={reset.isPending}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {reset.isPending ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}{" "}
                    Reset to built-in
                  </button>
                )}
              </div>

              {(localErr || err) && (
                <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>{err || localErr}</span>
                </div>
              )}

              <p className="mt-3 text-[10.5px] leading-relaxed text-gray-500">
                A <b>Yes / No</b> checkpoint passes only on Yes. A <b>Number</b> passes when the reading
                sits within min and max. The shift can&apos;t start until every checkpoint passes, and the
                answers are scored on the server against this form — not against anything the operator&apos;s
                browser sends.
              </p>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">
          {savedAt === active && (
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
            disabled={save.isPending || !!localErr}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {save.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save form
          </button>
        </div>
      </div>
    </div>
  );
}