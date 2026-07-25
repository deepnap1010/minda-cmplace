import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trash2, X, AlertTriangle, Loader2, Layers, FileWarning } from "lucide-react";
import complianceApi from "../api";
import { useComplianceCategories } from "../hooks/useComplianceCategories";

/* Confirm + cascade-delete a compliance category. Shows exactly what will be
   removed (sub-categories, fields, requirements) and, if any plant has filled
   records under it, requires an explicit acknowledgement to force the delete. */
const DeleteCategoryModal = ({ category, onClose }) => {
  const { remove } = useComplianceCategories();
  const [ack, setAck] = useState(false);

  const impactQuery = useQuery({
    queryKey: ["compliance-category-impact", category?._id],
    queryFn: () => complianceApi.categoryImpact(category._id),
    enabled: !!category?._id,
  });

  if (!category) return null;

  const impact = impactQuery.data || { subCategories: 0, records: 0 };
  const hasRecords = impact.records > 0;
  const loading = impactQuery.isLoading;
  const canConfirm = !loading && !remove.isPending && (!hasRecords || ack);

  const confirm = () => {
    if (!canConfirm) return;
    remove.mutate({ id: category._id, force: hasRecords }, { onSuccess: onClose });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        {/* header */}
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-100 text-red-600">
            <Trash2 size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-slate-950">Delete category form</h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Form {category.code}</span> · {category.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* body */}
        <div className="px-5 py-4">
          <p className="text-sm text-slate-600">
            This permanently deletes the category and everything under it:
          </p>

          <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <Layers size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
            <div className="text-sm">
              {loading ? (
                <span className="text-slate-400">Checking what will be removed…</span>
              ) : (
                <span className="text-slate-700">
                  <strong className="font-bold tabular-nums">{impact.subCategories}</strong> sub-categor
                  {impact.subCategories === 1 ? "y" : "ies"}, all their fields, and any plant requirements.
                </span>
              )}
            </div>
          </div>

          {hasRecords && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
              <p className="flex items-start gap-2 text-sm font-semibold text-red-800">
                <FileWarning size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                {impact.records} filled plant record{impact.records === 1 ? "" : "s"} exist under this category.
              </p>
              <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-xs text-red-800">
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-red-300 text-red-600 focus:ring-red-500"
                />
                I understand this permanently deletes those {impact.records} record
                {impact.records === 1 ? "" : "s"} and their certificates too.
              </label>
            </div>
          )}

          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
            <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
            This action cannot be undone.
          </p>
        </div>

        {/* footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={remove.isPending}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!canConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {remove.isPending ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 size={16} aria-hidden="true" />
            )}
            Delete category
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteCategoryModal;
