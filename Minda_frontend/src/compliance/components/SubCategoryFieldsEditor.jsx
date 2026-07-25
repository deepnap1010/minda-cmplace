import { useState } from "react";
import { X, Plus, Edit2, Trash2, ChevronLeft, Loader2, ListChecks, GripVertical, BellRing } from "lucide-react";
import { useComplianceFields } from "../hooks/useComplianceFields";
import { useComplianceFormConfig } from "../hooks/useComplianceFormConfig";
import {
  FILE_TYPE_CHOICES,
  DEFAULT_FILE_ACCEPT,
  DEFAULT_MAX_FILE_MB,
  EXPIRY_FIELD_KEY,
  DEFAULT_ALERT_DAYS,
} from "../constants";

const FIELD_TYPES = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Paragraph" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "multiselect", label: "Multi-select" },
  { value: "checkbox", label: "Checkbox" },
  { value: "email", label: "Email" },
  { value: "file", label: "File upload" },
];
const typeLabel = (v) => FIELD_TYPES.find((t) => t.value === v)?.label || v;
const slugify = (s) => (s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const uniqueKey = (label, templateId) =>
  `${slugify(label) || "field"}_${(templateId || "").replace(/-/g, "").slice(0, 6)}_${Date.now().toString(36).slice(-4)}`;
const emptyField = {
  label: "", field_type: "text", optionsText: "", placeholder: "",
  is_required: false, is_important: false, sort_order: 0,
  accept: [...DEFAULT_FILE_ACCEPT], maxMb: DEFAULT_MAX_FILE_MB,
  alertDays: DEFAULT_ALERT_DAYS,
};

/* Per-sub-category field editor (centered popup). Every field shown belongs to
   THIS sub-category only — add / edit / delete affects no other form. */
const SubCategoryFieldsEditor = ({ open, onClose, template }) => {
  const { create, update, remove } = useComplianceFields();
  // form-config returns this sub-category's own fields (and materialises them).
  const { data: config, isLoading } = useComplianceFormConfig(
    { template_id: template?._id },
    open && !!template
  );
  const [mode, setMode] = useState("list"); // list | form
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyField);

  if (!open || !template) return null;

  const fields = (config?.fields ?? []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const setF = (k, v) => setForm((s) => ({ ...s, [k]: v }));
  const needsOptions = form.field_type === "select" || form.field_type === "multiselect";
  // The expiry field carries the alert window for this sub-category.
  const isExpiryField = editing?.field_key === EXPIRY_FIELD_KEY;

  const openNew = () => { setEditing(null); setForm({ ...emptyField, sort_order: fields.length + 1 }); setMode("form"); };
  const openEdit = (f) => {
    setEditing(f);
    setForm({
      label: f.label, field_type: f.field_type,
      optionsText: (f.options || []).map((o) => o.label ?? o.value).join("\n"),
      placeholder: f.placeholder || "", is_required: f.is_required, is_important: f.is_important,
      sort_order: f.sort_order ?? 0,
      accept: f.config?.accept?.length ? f.config.accept : [...DEFAULT_FILE_ACCEPT],
      maxMb: f.config?.max_size_mb || DEFAULT_MAX_FILE_MB,
      alertDays: f.config?.alert_days_before || DEFAULT_ALERT_DAYS,
    });
    setMode("form");
  };

  const toggleAccept = (t) =>
    setForm((s) => ({ ...s, accept: s.accept.includes(t) ? s.accept.filter((x) => x !== t) : [...s.accept, t] }));

  const saveField = (e) => {
    e.preventDefault();
    const options = needsOptions
      ? form.optionsText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ value: l, label: l }))
      : [];
    const base = {
      label: form.label, field_type: form.field_type, options,
      placeholder: form.placeholder, is_required: form.is_required,
      is_important: form.is_important, sort_order: Number(form.sort_order) || 0,
      // type-specific settings live in `config`
      config: form.field_type === "file"
        ? { accept: form.accept.length ? form.accept : DEFAULT_FILE_ACCEPT, max_size_mb: Number(form.maxMb) || DEFAULT_MAX_FILE_MB }
        : isExpiryField
        ? { alert_days_before: Number(form.alertDays) > 0 ? Number(form.alertDays) : DEFAULT_ALERT_DAYS }
        : null,
    };
    const done = () => { setMode("list"); setEditing(null); };
    if (editing) update.mutate({ id: editing._id, data: base }, { onSuccess: done });
    else create.mutate({ ...base, field_key: uniqueKey(form.label, template._id), template_id: template._id, category_id: "" }, { onSuccess: done });
  };

  const del = (f) => {
    if (window.confirm(`Delete "${f.label}" from this sub-category's form?`)) remove.mutate(f._id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-[scfOverlay_.2s_ease-out]">
      <div className="bg-white w-full max-w-2xl rounded-[22px] shadow-2xl ring-1 ring-black/5 flex flex-col overflow-hidden" style={{ maxHeight: "90vh", animation: "scfPop .26s cubic-bezier(.34,1.4,.64,1)" }}>
        {/* header */}
        <div className="relative overflow-hidden px-6 pt-5 pb-5 shrink-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950">
          <div className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-indigo-500/20 blur-3xl" />
          <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition">
            <X size={18} />
          </button>
          <div className="relative flex items-center gap-3.5 pr-10">
            {mode === "form" && (
              <button onClick={() => setMode("list")} className="p-2 -ml-1 rounded-lg text-white/70 hover:bg-white/10 hover:text-white transition shrink-0">
                <ChevronLeft size={18} />
              </button>
            )}
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500/30 to-indigo-500/20 text-blue-200 ring-1 ring-white/10 shrink-0">
              <ListChecks size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-blue-300/80 tracking-wider uppercase">
                {mode === "form" ? (editing ? "Edit field" : "New field") : "Form fields"}
              </p>
              <h2 className="text-lg font-bold text-white truncate">{template.compliance_name}</h2>
              {mode === "list" && <p className="text-slate-400 text-xs mt-0.5">Fields on this sub-category's form only</p>}
            </div>
          </div>
        </div>

        {mode === "list" ? (
          <>
            <div className="px-6 py-3.5 border-b border-gray-100 flex items-center justify-between shrink-0">
              <span className="text-sm text-gray-500"><strong className="text-gray-800 font-semibold">{fields.length}</strong> fields</span>
              <button onClick={openNew} className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition">
                <Plus size={15} /> Add field
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 scrollbar-thin bg-gray-50/40">
              {isLoading ? (
                <div className="flex items-center justify-center py-16 text-gray-400 gap-2"><Loader2 size={18} className="animate-spin text-indigo-500" /> Loading…</div>
              ) : fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 bg-white py-12 text-center text-gray-400">
                  <p className="text-sm font-medium text-gray-500">No fields yet</p>
                  <p className="text-xs mt-0.5">Add the first field for this sub-category.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {fields.map((f) => (
                    <div key={f._id} className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex items-center gap-3 hover:border-indigo-200 hover:shadow-sm transition">
                      <GripVertical size={16} className="text-gray-300 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm text-gray-800 truncate">{f.label}</span>
                          {f.is_required && <span className="text-[10px] bg-red-100 text-red-600 px-1.5 py-0.5 rounded">required</span>}
                          {f.is_important && <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">key</span>}
                        </div>
                        <span className="text-[11px] text-gray-400">{typeLabel(f.field_type)}</span>
                      </div>
                      <button onClick={() => openEdit(f)} title="Edit" className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition"><Edit2 size={16} /></button>
                      <button onClick={() => del(f)} title="Delete" className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={saveField} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 scrollbar-thin space-y-4">
              <L label="Field label" required>
                <input className={inp} value={form.label} onChange={(e) => setF("label", e.target.value)} required placeholder="e.g. License number" />
              </L>
              <L label="Input type">
                <select className={inp} value={form.field_type} onChange={(e) => setF("field_type", e.target.value)}>
                  {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </L>
              {needsOptions && (
                <L label="Dropdown options" hint="one per line">
                  <textarea rows={4} className={inp} value={form.optionsText} onChange={(e) => setF("optionsText", e.target.value)} placeholder={"Option A\nOption B"} />
                </L>
              )}

              {isExpiryField && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
                  <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide flex items-center gap-1.5">
                    <BellRing size={13} /> Expiry alert
                  </p>
                  <L label="Notify the plant head this many days before expiry" hint="default 30 — the certificate also flags as “Due Soon” inside this window">
                    <input
                      type="number"
                      min="1"
                      max="365"
                      className={inp}
                      value={form.alertDays}
                      onChange={(e) => setF("alertDays", e.target.value)}
                    />
                  </L>
                  <p className="text-[11px] text-amber-700">
                    Applies to this sub-category only. The plant head assigned to each plant gets a
                    real-time notification once a certificate enters this window.
                  </p>
                </div>
              )}

              {form.field_type === "file" && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
                  <p className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Upload rules</p>
                  <L label="Accepted file types" hint="shown to the user on the form">
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {FILE_TYPE_CHOICES.map((t) => (
                        <button
                          type="button"
                          key={t}
                          onClick={() => toggleAccept(t)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                            form.accept.includes(t)
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white text-gray-500 border-gray-200 hover:border-indigo-300"
                          }`}
                        >
                          {t.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    {form.accept.length === 0 && (
                      <p className="text-[11px] text-red-500 mt-1.5">Pick at least one type (defaults will be used otherwise).</p>
                    )}
                  </L>
                  <L label="Maximum file size (MB)" hint="uploads above this are rejected with a warning">
                    <input type="number" min="1" max="100" className={inp} value={form.maxMb} onChange={(e) => setF("maxMb", e.target.value)} />
                  </L>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <L label="Placeholder"><input className={inp} value={form.placeholder} onChange={(e) => setF("placeholder", e.target.value)} /></L>
                <L label="Sort order"><input type="number" className={inp} value={form.sort_order} onChange={(e) => setF("sort_order", e.target.value)} /></L>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <T label="Required" checked={form.is_required} onChange={(v) => setF("is_required", v)} />
                <T label="Important (key field)" checked={form.is_important} onChange={(v) => setF("is_important", v)} />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setMode("list")} className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition">Cancel</button>
              <button type="submit" disabled={create.isPending || update.isPending} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 transition disabled:opacity-60">
                {(create.isPending || update.isPending) ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                {editing ? "Update field" : "Add field"}
              </button>
            </div>
          </form>
        )}
      </div>

      <style>{`
        @keyframes scfPop { from { opacity:0; transform: scale(.95) translateY(10px); } to { opacity:1; transform: scale(1) translateY(0); } }
        @keyframes scfOverlay { from { opacity:0 } to { opacity:1 } }
        .scrollbar-thin::-webkit-scrollbar { width: 6px; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 9999px; }
      `}</style>
    </div>
  );
};

const inp = "w-full border border-gray-200 rounded-lg px-3 py-2 mt-1 focus:outline-none focus:ring-1 focus:ring-indigo-300";
const L = ({ label, required, hint, children }) => (
  <div>
    <label className="text-sm text-gray-700 font-medium">{label} {required && <span className="text-red-500">*</span>}</label>
    {hint && <p className="text-xs text-gray-400">{hint}</p>}
    {children}
  </div>
);
const T = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="accent-indigo-600" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>
);

export default SubCategoryFieldsEditor;
