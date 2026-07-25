import { useState } from "react";
import { X, FolderPlus, Loader2, CircleAlert } from "lucide-react";
import { useComplianceCategories } from "../hooks/useComplianceCategories";

/* Create a new MASTER category form (e.g. "Form I"). The letter code is assigned
   automatically by the server (next free A–Z) unless the admin types one. */
const NewCategoryModal = ({ open, onClose }) => {
  const { create } = useComplianceCategories();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  const reset = () => { setName(""); setCode(""); setDescription(""); setError(""); };
  const close = () => { reset(); onClose(); };

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give the category form a name.");
    setError("");
    create.mutate(
      { name: name.trim(), code: code.trim().toUpperCase() || undefined, description: description.trim() || undefined },
      { onSuccess: close }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-[ncOverlay_.2s_ease-out]">
      <div className="bg-white w-full max-w-md rounded-[22px] shadow-2xl ring-1 ring-black/5 overflow-hidden" style={{ animation: "ncPop .26s cubic-bezier(.34,1.4,.64,1)" }}>
        {/* header */}
        <div className="relative overflow-hidden px-6 pt-5 pb-5 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950">
          <div className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-indigo-500/20 blur-3xl" />
          <button onClick={close} aria-label="Close" className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition">
            <X size={18} />
          </button>
          <div className="relative flex items-center gap-3.5 pr-10">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500/30 to-indigo-500/20 text-blue-200 ring-1 ring-white/10">
              <FolderPlus size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-blue-300/80 tracking-wider uppercase">Master category</p>
              <h2 className="text-lg font-bold text-white">New category form</h2>
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4">
          <div>
            <label className="text-sm text-gray-700 font-medium">Category name <span className="text-red-500">*</span></label>
            <input className={inp} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Import & Export Compliance" autoFocus />
          </div>
          <div>
            <label className="text-sm text-gray-700 font-medium">Form letter</label>
            <p className="text-xs text-gray-400">Leave blank to auto-assign the next free letter (A, B, … I)</p>
            <input className={`${inp} uppercase`} maxLength={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="auto" />
          </div>
          <div>
            <label className="text-sm text-gray-700 font-medium">Description</label>
            <textarea rows={2} className={inp} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          {error && (
            <p className="text-sm text-red-600 flex items-center gap-1.5"><CircleAlert size={15} /> {error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" onClick={close} className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition">Cancel</button>
            <button type="submit" disabled={create.isPending} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:shadow-lg hover:shadow-blue-500/30 transition disabled:opacity-60">
              {create.isPending ? <Loader2 size={16} className="animate-spin" /> : <FolderPlus size={16} />}
              Create category form
            </button>
          </div>
        </form>
      </div>

      <style>{`
        @keyframes ncPop { from { opacity:0; transform: scale(.95) translateY(10px); } to { opacity:1; transform: scale(1) translateY(0); } }
        @keyframes ncOverlay { from { opacity:0 } to { opacity:1 } }
      `}</style>
    </div>
  );
};

const inp = "w-full border border-gray-200 rounded-lg px-3 py-2 mt-1 focus:outline-none focus:ring-1 focus:ring-indigo-300";

export default NewCategoryModal;
