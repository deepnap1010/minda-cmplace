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
  ToggleLeft,
  Hash,
  Layers,
} from "lucide-react";
import {
  useCngChecklistTemplates,
  useSetChecklistTemplate,
  useResetChecklistTemplate,
  useAssignChecklistForm,
} from "../hooks/useCng";

// Builder for the shift-start validation forms.
//
// A form is a NAMED, reusable thing, and stages point at one — so the same form
// can run at several stations without copying it. Copies were the trap: edit the
// checkpoint at stage 2, forget stage 5, and two stations validate against
// different rules while both look configured.
//
// Two field types only: a YES/NO checkpoint and a NUMBER with optional min/max.
// Every checkpoint on the process spec is one of those, and a third type would
// need its own scoring rule in the submit path — which is exactly where a form
// builder starts quietly passing machines it should have failed.
export default function ChecklistFormModal({ onClose }) {
  const tplQ = useCngChecklistTemplates();
  const save = useSetChecklistTemplate();
  const del = useResetChecklistTemplate();
  const assign = useAssignChecklistForm();

  const forms = tplQ.data?.data?.forms || [];
  const stages = tplQ.data?.data?.stages || [];

  // Never let a generic string hide what actually failed. A save can fail for
  // reasons only the server knows (tables not migrated, permissions, a validation
  // rule), and "Could not save the form" tells the admin nothing and leaves them
  // with no next step. Order: the server's own message, then axios's, then the
  // status code — whichever exists first is the most specific thing we have.
  const errText = (e, fallback) =>
    e?.response?.data?.message ||
    e?.response?.data?.error ||
    (e?.response?.status ? `${fallback} (HTTP ${e.response.status})` : null) ||
    e?.message ||
    fallback;

  const [openId, setOpenId] = useState(null); // form being edited ('' = new one)
  const [draft, setDraft] = useState(null); // { name, items }
  const [err, setErr] = useState("");
  const [savedId, setSavedId] = useState(null);

  const editing = openId !== null;
  const current = openId ? forms.find((f) => f.id === openId) : null;
  // Derived, not seeded through an effect: a background refetch can never wipe an
  // edit in progress, and there is no cascading render.
  const value = draft ?? {
    name: current?.name || "",
    items: current?.items || [],
  };

  const startNew = () => {
    setOpenId("");
    setDraft({ name: "", items: [{ label: "", type: "bool" }] });
    setErr("");
  };
  const startEdit = (f) => {
    setOpenId(f.id);
    setDraft(null);
    setErr("");
  };
  const closeEditor = () => {
    setOpenId(null);
    setDraft(null);
    setErr("");
  };

  const patch = (p) => setDraft({ ...value, ...p });
  const setItem = (i, p) => patch({ items: value.items.map((it, x) => (x === i ? { ...it, ...p } : it)) });
  const addItem = (type) =>
    patch({
      items: [...value.items, type === "number" ? { label: "", type: "number", unit: "" } : { label: "", type: "bool" }],
    });
  const removeItem = (i) => patch({ items: value.items.filter((_, x) => x !== i) });
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= value.items.length) return;
    const next = [...value.items];
    [next[i], next[j]] = [next[j], next[i]];
    patch({ items: next });
  };

  // Mirror of the server's rules, so the admin is told before they submit.
  const localErr = (() => {
    if (!editing) return "";
    if (!String(value.name || "").trim()) return "The form needs a name.";
    if (!value.items.length) return "A form needs at least one checkpoint.";
    for (const it of value.items) {
      if (!String(it.label || "").trim()) return "Every checkpoint needs a label.";
      if (it.type === "number") {
        const mn = it.min === "" || it.min == null ? null : Number(it.min);
        const mx = it.max === "" || it.max == null ? null : Number(it.max);
        if (mn != null && mx != null && mn > mx) return `"${it.label}": minimum ${mn} is above maximum ${mx}.`;
      }
    }
    return "";
  })();

  const submit = () => {
    if (localErr) return;
    setErr("");
    save.mutate(
      { id: openId || undefined, name: value.name, items: value.items },
      {
        onSuccess: (r) => {
          setSavedId(r?.id || openId);
          setTimeout(() => setSavedId(null), 1800);
          closeEditor();
        },
        onError: (e) => setErr(errText(e, "Could not save the form.")),
      },
    );
  };

  const removeForm = (f) => {
    const used = f.stages?.length
      ? ` It is assigned to Stage ${f.stages.join(", Stage ")} — those stages go back to their built-in form.`
      : "";
    if (!window.confirm(`Delete "${f.name}"?${used}`)) return;
    setErr("");
    del.mutate(f.id, { onError: (e) => setErr(errText(e, "Could not delete.")) });
  };

  const setStageForm = (stageNo, templateId) => {
    setErr("");
    assign.mutate(
      { stageNo, templateId },
      { onError: (e) => setErr(errText(e, "Could not assign the form.")) },
    );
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
                Build a form once, then assign it to any stage — stations can share one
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
          ) : editing ? (
            /* ---------- editor ---------- */
            <>
              <div className="mb-3">
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  Form name
                </label>
                <input
                  value={value.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="e.g. Spinning station — shift start"
                  className={`${inp} w-full`}
                />
              </div>

              <div className="space-y-2">
                {value.items.map((it, i) => (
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
                          disabled={i === value.items.length - 1}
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
                            onClick={() => setItem(i, it.type === "number" ? { type: "bool" } : { type: "number" })}
                            title="Switch answer type"
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                              it.type === "number" ? "bg-violet-100 text-violet-700" : "bg-emerald-100 text-emerald-700"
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
                              <span className="text-[10.5px] text-gray-500">blank = no bound on that side</span>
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
              </div>
            </>
          ) : (
            /* ---------- library + assignment ---------- */
            <>
              {tplQ.data?.data?.ready === false && (
                <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-900">
                  <b>Checklist forms aren&apos;t set up on the server yet.</b> Stages are running
                  their built-in checklists, which is safe — but saving a form here will fail until
                  the table is created. Run on the server:
                  <code className="mt-1 block rounded bg-amber-100 px-2 py-1 font-mono text-[11px]">
                    npm run cng:checklist-template-setup
                  </code>
                </div>
              )}
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Forms</span>
                <button
                  onClick={startNew}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus size={14} /> New form
                </button>
              </div>

              {forms.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-7 text-center text-[13px] text-gray-400">
                  No forms yet — every stage runs its built-in checklist.
                </div>
              ) : (
                <div className="space-y-2">
                  {forms.map((f) => (
                    <div key={f.id} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Layers size={14} className="text-emerald-600" />
                        <span className="text-[13px] font-semibold text-gray-800">{f.name}</span>
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10.5px] font-medium text-gray-500">
                          {f.items.length} checkpoint{f.items.length === 1 ? "" : "s"}
                        </span>
                        {f.stages?.length ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700">
                            Stage {f.stages.join(", ")}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-700">
                            not assigned
                          </span>
                        )}
                        {savedId === f.id && (
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-600">
                            <Check size={12} /> Saved
                          </span>
                        )}
                        <div className="ml-auto flex gap-1.5">
                          <button
                            onClick={() => startEdit(f)}
                            className="rounded-lg border border-gray-200 px-2.5 py-1 text-[11.5px] font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => removeForm(f)}
                            disabled={del.isPending}
                            className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            title="Delete this form"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mb-1.5 mt-5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                Which form each stage runs
              </div>
              <div className="space-y-1.5">
                {stages.map((s) => (
                  <div
                    key={s.stageNo}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 bg-gray-50/60 px-3 py-2"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-200 text-[11px] font-bold text-gray-600">
                      {s.stageNo}
                    </span>
                    <span className="text-[13px] font-medium text-gray-700">{s.stageName || `Stage ${s.stageNo}`}</span>
                    <select
                      value={s.formId || ""}
                      onChange={(e) => setStageForm(s.stageNo, e.target.value)}
                      disabled={assign.isPending}
                      className={`${inp} ml-auto min-w-[190px]`}
                    >
                      <option value="">Built-in form</option>
                      {forms.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[10.5px] leading-relaxed text-gray-500">
                Assign one form to as many stages as you like — they all stay in step, because it
                is the same form and not a copy. A stage left on <b>Built-in form</b> runs the
                checklist the module shipped with. Answers are scored on the server against the
                assigned form, not against anything the operator&apos;s browser sends.
              </p>
            </>
          )}

          {(localErr || err) && (
            <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>{err || localErr}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">
          <button
            onClick={editing ? closeEditor : onClose}
            className="rounded-lg border border-gray-200 px-3.5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            {editing ? "Back" : "Close"}
          </button>
          {editing && (
            <button
              onClick={submit}
              disabled={save.isPending || !!localErr}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {save.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save form
            </button>
          )}
        </div>
      </div>
    </div>
  );
}