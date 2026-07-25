import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Plus, Edit2, Trash2, X, Settings2, SlidersHorizontal } from "lucide-react";
import { useComplianceCatalog } from "../hooks/useComplianceCatalog";
import SubCategoryFieldsEditor from "../components/SubCategoryFieldsEditor";

const FREQ = ["One Time", "Monthly", "Quarterly", "Half Yearly", "Yearly", "3 Years", "As per Amendment", "As per Certificate", "As Required"];
const empty = { compliance_name: "", sub_category: "", frequency: "", authority: "", checklist: "" };

// Manage the sub-category compliance DEFINITIONS inside one category form.
const CategoryDetail = () => {
  const { categoryId } = useParams();
  const { categoriesQuery, templatesQuery, create, update, remove } = useComplianceCatalog(categoryId);

  const category = (categoriesQuery.data ?? []).find((c) => c._id === categoryId);
  const templates = templatesQuery.data ?? [];

  const [modal, setModal] = useState({ open: false, editing: null });
  const [fieldsFor, setFieldsFor] = useState(null); // sub-category whose fields we're editing
  const [form, setForm] = useState(empty);
  const set = (k, v) => setForm((s) => ({ ...s, [k]: v }));

  const openCreate = () => { setForm(empty); setModal({ open: true, editing: null }); };
  const openEdit = (t) => {
    setForm({ compliance_name: t.compliance_name || "", sub_category: t.sub_category || "", frequency: t.frequency || "", authority: t.authority || "", checklist: t.checklist || "" });
    setModal({ open: true, editing: t });
  };

  const save = (e) => {
    e.preventDefault();
    const data = { ...form, category_id: categoryId };
    const done = () => setModal({ open: false, editing: null });
    if (modal.editing) update.mutate({ id: modal.editing._id, data }, { onSuccess: done });
    else create.mutate(data, { onSuccess: done });
  };

  const handleDelete = (t) => {
    if (window.confirm(`Delete sub-category "${t.compliance_name}"?`)) remove.mutate(t._id);
  };

  return (
    <div className="p-4">
      <div className="flex items-center gap-3">
        <Link to="/compliance" className="p-2 rounded-lg hover:bg-gray-100"><ArrowLeft size={20} /></Link>
        <div className="flex-1">
          <p className="text-xs font-semibold text-gray-400">{category?.code ? `Category ${category.code}` : "Category"}</p>
          <h1 className="text-2xl sm:text-3xl font-semibold">{category?.name || "Category"}</h1>
          <p className="text-gray-500 text-sm">{templates.length} sub-category compliances</p>
        </div>
        <Link to={`/compliance/field-studio?category=${categoryId}`} className="px-3 py-2 rounded-lg border border-gray-300 hover:bg-gray-100 flex items-center gap-2 text-sm">
          <Settings2 size={16} /> Fields
        </Link>
        <button onClick={openCreate} className="px-5 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 flex items-center gap-2">
          <Plus size={18} /> Add sub-category
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm mt-6 overflow-x-auto">
        <table className="w-full min-w-[760px] text-left">
          <thead>
            <tr className="bg-gray-100/80 text-gray-700 text-sm border-b border-gray-200">
              <th className="px-4 py-4 font-semibold">#</th>
              <th className="px-6 py-4 font-semibold">Sub-category compliance</th>
              <th className="px-6 py-4 font-semibold">Frequency</th>
              <th className="px-6 py-4 font-semibold">Authority</th>
              <th className="px-6 py-4 font-semibold text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="text-gray-700 text-sm">
            {templates.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-10 text-gray-400">No sub-categories yet. Add one.</td></tr>
            ) : (
              templates.map((t, i) => (
                <tr key={t._id} className="border-b border-gray-200 hover:bg-blue-50/40">
                  <td className="px-4 py-4 text-gray-400">{i + 1}</td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-gray-800">{t.compliance_name}</p>
                    {t.checklist && <p className="text-xs text-gray-500 max-w-[420px] truncate">{t.checklist}</p>}
                  </td>
                  <td className="px-6 py-4 text-gray-600">{t.frequency || "—"}</td>
                  <td className="px-6 py-4 text-gray-600 max-w-[200px] truncate">{t.authority || "—"}</td>
                  <td className="px-6 py-4">
                    <div className="flex justify-center items-center gap-2">
                      <button
                        onClick={() => setFieldsFor(t)}
                        title="Edit this sub-category's form fields"
                        className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition"
                      >
                        <SlidersHorizontal size={14} /> Fields
                      </button>
                      <button onClick={() => openEdit(t)} title="Edit details" className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition"><Edit2 size={17} /></button>
                      <button onClick={() => handleDelete(t)} title="Delete" className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition"><Trash2 size={17} /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modal.open && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
          <div className="bg-white h-full w-[440px] max-w-full shadow-lg p-6 overflow-y-auto animate-slideLeft">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold">{modal.editing ? "Edit sub-category" : "Add sub-category"}</h2>
              <button onClick={() => setModal({ open: false, editing: null })}><X size={22} className="text-gray-500 hover:text-black" /></button>
            </div>
            <form className="flex flex-col gap-4" onSubmit={save}>
              <Field label="Compliance name" required>
                <input className={inp} value={form.compliance_name} onChange={(e) => set("compliance_name", e.target.value)} required />
              </Field>
              <Field label="Sub-category / type">
                <input className={inp} value={form.sub_category} onChange={(e) => set("sub_category", e.target.value)} placeholder="e.g. Legal, Corporate" />
              </Field>
              <Field label="Frequency">
                <select className={inp} value={form.frequency} onChange={(e) => set("frequency", e.target.value)}>
                  <option value="">Select frequency</option>
                  {FREQ.map((f) => <option key={f} value={f}>{f}</option>)}
                  {form.frequency && !FREQ.includes(form.frequency) && <option value={form.frequency}>{form.frequency}</option>}
                </select>
              </Field>
              <Field label="Authority / agency">
                <input className={inp} value={form.authority} onChange={(e) => set("authority", e.target.value)} />
              </Field>
              <Field label="Checklist / required documents">
                <textarea rows={3} className={inp} value={form.checklist} onChange={(e) => set("checklist", e.target.value)} />
              </Field>
              <button type="submit" disabled={create.isPending || update.isPending} className="bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 mt-2 disabled:opacity-60">
                {modal.editing ? "Update" : "Add"} sub-category
              </button>
            </form>

            {modal.editing && (
              <button
                onClick={() => { const t = modal.editing; setModal({ open: false, editing: null }); setFieldsFor(t); }}
                className="w-full mt-3 flex items-center justify-center gap-2 border border-indigo-200 text-indigo-600 hover:bg-indigo-50 py-2 rounded-lg text-sm font-semibold transition"
              >
                <SlidersHorizontal size={16} /> Manage this sub-category's form fields
              </button>
            )}
          </div>
          <style>{`@keyframes slideLeft{from{transform:translateX(100%)}to{transform:translateX(0)}}.animate-slideLeft{animation:slideLeft .3s ease}`}</style>
        </div>
      )}

      <SubCategoryFieldsEditor open={!!fieldsFor} template={fieldsFor} onClose={() => setFieldsFor(null)} />
    </div>
  );
};

const inp = "w-full border border-gray-200 rounded-lg px-3 py-2 mt-1";
const Field = ({ label, required, children }) => (
  <div>
    <label className="text-sm text-gray-700 font-medium">{label} {required && <span className="text-red-500">*</span>}</label>
    {children}
  </div>
);

export default CategoryDetail;
