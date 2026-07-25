import { useRef, useState } from "react";
import {
  X, LayoutTemplate, Type, AlignLeft, Hash, Calendar, ChevronDownSquare,
  ListChecks, SquareCheck, Mail, Paperclip, Plus, Trash2, GripVertical,
  ArrowUp, ArrowDown, Eye, PencilRuler, Sparkles, Loader2, CircleAlert,
} from "lucide-react";
import FieldInput from "./FieldInput";
import { useComplianceCatalog } from "../hooks/useComplianceCatalog";
import { useComplianceBuilder } from "../hooks/useComplianceBuilder";

const FREQ = ["One Time", "Monthly", "Quarterly", "Half Yearly", "Yearly", "3 Years", "As per Amendment", "As per Certificate", "As Required"];

// Palette — the building blocks the admin drops onto the form.
const PALETTE = [
  { type: "text", label: "Short text", icon: Type },
  { type: "textarea", label: "Paragraph", icon: AlignLeft },
  { type: "number", label: "Number", icon: Hash },
  { type: "date", label: "Date", icon: Calendar },
  { type: "select", label: "Dropdown", icon: ChevronDownSquare },
  { type: "multiselect", label: "Multi-select", icon: ListChecks },
  { type: "checkbox", label: "Checkbox", icon: SquareCheck },
  { type: "email", label: "Email", icon: Mail },
  { type: "file", label: "File upload", icon: Paperclip },
];
const iconFor = (t) => (PALETTE.find((p) => p.type === t)?.icon) || Type;
const labelFor = (t) => PALETTE.find((p) => p.type === t)?.label || t;

// Standard fields that every compliance form always includes.
const STANDARD = ["Compliance name", "Category", "Issue date", "Expiry date", "Certificate / document"];

const ComplianceFormBuilder = ({ open, onClose, defaultCategoryId = "" }) => {
  const { categoriesQuery } = useComplianceCatalog();
  const builder = useComplianceBuilder();
  const categories = categoriesQuery.data ?? [];

  const uid = useRef(0);
  const [tab, setTab] = useState("build");
  const [meta, setMeta] = useState({ compliance_name: "", category_id: defaultCategoryId, frequency: "", authority: "", checklist: "" });
  const [fields, setFields] = useState([]);
  const [error, setError] = useState("");

  if (!open) return null;

  const setM = (k, v) => setMeta((m) => ({ ...m, [k]: v }));
  const addField = (type) => {
    setFields((f) => [...f, { id: ++uid.current, label: "", field_type: type, optionsText: "", placeholder: "", is_required: false, is_important: false }]);
    setTab("build");
  };
  const patch = (id, k, v) => setFields((f) => f.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  const removeField = (id) => setFields((f) => f.filter((x) => x.id !== id));
  const move = (id, dir) => setFields((f) => {
    const i = f.findIndex((x) => x.id === id);
    const j = i + dir;
    if (j < 0 || j >= f.length) return f;
    const next = [...f];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const previewFields = fields.map((f) => ({
    ...f,
    options: f.optionsText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ value: l, label: l })),
    field_key: `preview_${f.id}`,
  }));

  const save = () => {
    if (!meta.compliance_name.trim()) return setError("Give the compliance a name.");
    if (!meta.category_id) return setError("Choose a category.");
    if (fields.some((f) => !f.label.trim())) return setError("Every field needs a label.");
    setError("");
    const payloadFields = fields.map((f) => ({
      label: f.label.trim(),
      field_type: f.field_type,
      options: f.optionsText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ value: l, label: l })),
      placeholder: f.placeholder,
      is_required: f.is_required,
      is_important: f.is_important,
    }));
    builder.mutate(
      { template: { ...meta, compliance_name: meta.compliance_name.trim() }, fields: payloadFields },
      { onSuccess: onClose }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-[cfbOverlay_.25s_ease-out]">
      <div className="bg-white w-full max-w-5xl rounded-[28px] shadow-[0_30px_80px_-20px_rgba(15,23,42,0.55)] ring-1 ring-black/5 flex flex-col overflow-hidden" style={{ maxHeight: "92vh", animation: "cfbPop .3s cubic-bezier(.34,1.56,.64,1)" }}>
        {/* Header */}
        <div className="relative overflow-hidden px-7 pt-6 pb-5 shrink-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950">
          <div className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 -left-10 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl" />
          <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-2 rounded-full bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition-all hover:rotate-90 duration-300"><X size={18} /></button>
          <div className="relative flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-500/30 to-indigo-500/20 text-blue-200 ring-1 ring-white/10 shadow-inner"><LayoutTemplate size={22} /></div>
            <div>
              <p className="text-[11px] font-semibold text-blue-300/80 tracking-[0.2em] uppercase">Form builder</p>
              <h2 className="text-xl font-bold text-white leading-snug">Create a new compliance</h2>
              <p className="text-slate-400 text-sm mt-1">Add fields like building blocks</p>
            </div>
          </div>
          {/* tabs */}
          <div className="relative mt-5 inline-flex bg-slate-800/60 ring-1 ring-white/10 rounded-xl p-1 gap-1">
            {[["build", "Build", PencilRuler], ["preview", "Preview", Eye]].map(([id, label, Ico]) => (
              <button key={id} onClick={() => setTab(id)} className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition ${tab === id ? "bg-white text-slate-900 shadow" : "text-slate-300 hover:text-white"}`}>
                <Ico size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden bg-gray-50/50">
          {/* palette */}
          {tab === "build" && (
            <div className="hidden sm:flex flex-col w-52 shrink-0 border-r border-gray-100 bg-white overflow-y-auto scrollbar-thin">
              <p className="px-4 pt-4 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-[0.15em]">Add a field</p>
              <div className="px-2.5 pb-4 grid gap-1.5">
                {PALETTE.map((p) => (
                  <button key={p.type} onClick={() => addField(p.type)} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 border border-transparent hover:border-blue-100 transition group text-left">
                    <span className="p-1.5 rounded-lg bg-gray-100 text-gray-500 group-hover:bg-blue-100 group-hover:text-blue-600 transition"><p.icon size={15} /></span>
                    <span className="font-medium">{p.label}</span>
                    <Plus size={14} className="ml-auto text-gray-300 group-hover:text-blue-500" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* canvas */}
          <div className="flex-1 overflow-y-auto scrollbar-thin p-5 sm:p-7">
            {tab === "build" ? (
              <div className="max-w-2xl mx-auto space-y-6">
                {/* details */}
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
                  <div className="flex items-center gap-2 text-gray-800 font-semibold text-sm"><Sparkles size={15} className="text-blue-500" /> Compliance details</div>
                  <div>
                    <label className="text-sm text-gray-700 font-medium">Compliance name <span className="text-red-500">*</span></label>
                    <input className={inp} value={meta.compliance_name} onChange={(e) => setM("compliance_name", e.target.value)} placeholder="e.g. Fire NOC" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm text-gray-700 font-medium">Category <span className="text-red-500">*</span></label>
                      <select className={inp} value={meta.category_id} onChange={(e) => setM("category_id", e.target.value)}>
                        <option value="">Select category</option>
                        {categories.map((c) => <option key={c._id} value={c._id}>{c.code ? `${c.code}. ` : ""}{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-gray-700 font-medium">Frequency</label>
                      <select className={inp} value={meta.frequency} onChange={(e) => setM("frequency", e.target.value)}>
                        <option value="">Select frequency</option>
                        {FREQ.map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-gray-700 font-medium">Authority / agency</label>
                    <input className={inp} value={meta.authority} onChange={(e) => setM("authority", e.target.value)} placeholder="Issuing body" />
                  </div>
                </div>

                {/* fields */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-semibold text-gray-800">Form fields <span className="text-gray-400 font-normal">· {fields.length}</span></p>
                    <p className="text-xs text-gray-400">standard fields are always included</p>
                  </div>

                  {fields.length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-white/60 py-12 text-center text-gray-400">
                      <LayoutTemplate size={28} className="mx-auto mb-2 text-gray-300" />
                      <p className="text-sm font-medium">Your form is empty</p>
                      <p className="text-xs mt-0.5">Pick a field type from the left to start building.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {fields.map((f, idx) => {
                        const Ico = iconFor(f.field_type);
                        const needsOptions = f.field_type === "select" || f.field_type === "multiselect";
                        return (
                          <div key={f.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 hover:border-blue-200 transition group">
                            <div className="flex items-center gap-2">
                              <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600 shrink-0"><Ico size={15} /></span>
                              <input className="flex-1 min-w-0 border-0 border-b border-transparent focus:border-blue-300 focus:ring-0 px-1 py-1 text-sm font-medium text-gray-800 outline-none" value={f.label} onChange={(e) => patch(f.id, "label", e.target.value)} placeholder={`${labelFor(f.field_type)} label…`} />
                              <span className="hidden sm:inline text-[10px] font-semibold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full shrink-0">{labelFor(f.field_type)}</span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button onClick={() => move(f.id, -1)} disabled={idx === 0} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowUp size={14} /></button>
                                <button onClick={() => move(f.id, 1)} disabled={idx === fields.length - 1} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 disabled:opacity-30"><ArrowDown size={14} /></button>
                                <button onClick={() => removeField(f.id)} className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={14} /></button>
                              </div>
                            </div>
                            {needsOptions && (
                              <textarea className={`${inp} mt-3 text-sm`} rows={3} value={f.optionsText} onChange={(e) => patch(f.id, "optionsText", e.target.value)} placeholder={"One option per line\nOption A\nOption B"} />
                            )}
                            <div className="flex items-center gap-4 mt-3 pl-1">
                              <input className="flex-1 text-xs border border-gray-200 rounded-lg px-2.5 py-1.5" value={f.placeholder} onChange={(e) => patch(f.id, "placeholder", e.target.value)} placeholder="Placeholder / hint (optional)" />
                              <label className="flex items-center gap-1.5 text-xs text-gray-600 shrink-0 cursor-pointer">
                                <input type="checkbox" checked={f.is_required} onChange={(e) => patch(f.id, "is_required", e.target.checked)} /> Required
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* preview */
              <div className="max-w-xl mx-auto">
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="p-2 rounded-xl bg-blue-50 text-blue-600"><Eye size={16} /></span>
                    <h3 className="font-bold text-gray-900">{meta.compliance_name || "Untitled compliance"}</h3>
                  </div>
                  <p className="text-xs text-gray-400 mb-5">{categories.find((c) => c._id === meta.category_id)?.name || "No category"}{meta.frequency ? ` · ${meta.frequency}` : ""}</p>

                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Standard fields</p>
                  <div className="flex flex-wrap gap-2 mb-5">
                    {STANDARD.map((s) => <span key={s} className="text-xs bg-gray-100 text-gray-500 px-2.5 py-1 rounded-lg">{s}</span>)}
                  </div>

                  {previewFields.length > 0 && <p className="text-[10px] font-bold text-blue-400 uppercase tracking-wider mb-2">Your fields</p>}
                  <div className="space-y-4 pointer-events-none opacity-90">
                    {previewFields.map((f) => (
                      <div key={f.id}>
                        <label className="text-sm text-gray-700 font-medium">{f.label || "Untitled field"} {f.is_required && <span className="text-red-500">*</span>}</label>
                        <FieldInput field={f} value={undefined} onChange={() => {}} disabled />
                      </div>
                    ))}
                    {previewFields.length === 0 && <p className="text-sm text-gray-400">No custom fields yet.</p>}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* footer */}
        <div className="shrink-0 border-t border-gray-100 bg-white px-6 py-4 flex items-center justify-between gap-3">
          <div className="text-sm text-gray-500 flex items-center gap-2 min-w-0">
            {error ? (
              <span className="text-red-600 flex items-center gap-1.5"><CircleAlert size={15} /> {error}</span>
            ) : (
              <span>{fields.length} custom field{fields.length !== 1 ? "s" : ""} · standard fields included</span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={onClose} className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition">Cancel</button>
            <button onClick={save} disabled={builder.isPending} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:shadow-lg hover:shadow-blue-500/30 transition disabled:opacity-60">
              {builder.isPending ? <><Loader2 size={16} className="animate-spin" /> Creating…</> : <><Plus size={16} /> Create compliance</>}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes cfbPop { from { opacity:0; transform: scale(.93) translateY(16px); } to { opacity:1; transform: scale(1) translateY(0); } }
        @keyframes cfbOverlay { from { opacity:0 } to { opacity:1 } }
        .scrollbar-thin::-webkit-scrollbar { height:6px; width:6px; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background:#cbd5e1; border-radius:9999px; }
        .scrollbar-thin::-webkit-scrollbar-track { background:transparent; }
      `}</style>
    </div>
  );
};

const inp = "w-full border border-gray-200 rounded-lg px-3 py-2 mt-1 focus:outline-none focus:ring-1 focus:ring-blue-300";

export default ComplianceFormBuilder;
