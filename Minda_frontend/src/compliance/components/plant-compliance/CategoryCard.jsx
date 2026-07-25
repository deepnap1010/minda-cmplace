import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Circle,
  ChevronRight,
  Eye,
  ShieldCheck,
  X,
} from "lucide-react";
import StatusBadge from "../StatusBadge";
import SegmentedBar from "./SegmentedBar";
import { summarizeGroup } from "../../utils/complianceStats";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const Legend = ({ color, n, label }) => (
  <span className="inline-flex items-center gap-1.5 text-[11px] text-gray-500">
    <span className={`w-2 h-2 rounded-full ${color}`} />
    <span className="tabular-nums font-medium text-gray-600">{n}</span> {label}
  </span>
);

/* One sub-category row — the whole row is clickable to open the review drawer
   (works for filled AND unfilled items; unfilled shows an empty state). */
const ItemRow = ({ it, highlighted, onOpen }) => (
  <button
    type="button"
    onClick={() => onOpen(it)}
    className={`w-full text-left px-5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
      highlighted ? "bg-blue-50/80" : "hover:bg-gray-50"
    } ${focusRing}`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {it.filled ? (
        <CheckCircle2 size={16} className="text-emerald-500 shrink-0" aria-hidden="true" />
      ) : (
        <Circle size={16} className="text-gray-300 shrink-0" aria-hidden="true" />
      )}
      {it.form_code && (
        <span className="text-[10px] font-bold font-mono text-gray-400 shrink-0">
          {it.form_code}
        </span>
      )}
      <span className="text-sm text-gray-700 truncate">{it.compliance_name}</span>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      <StatusBadge status={it.status} />
      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-gray-400" aria-hidden="true">
        <Eye size={14} /> View
      </span>
    </div>
  </button>
);

const CategoryCard = ({ group, onOpen, onOpenItem, statusFilter, cardRef }) => {
  const { total, compliant, dueSoon, overdue, filled, pending, pct } = summarizeGroup(group.items);
  const [showItems, setShowItems] = useState(false);

  // Close the popup on Escape.
  useEffect(() => {
    if (!showItems) return;
    const onKey = (e) => e.key === "Escape" && setShowItems(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showItems]);

  const accent =
    overdue > 0
      ? "from-red-500 to-rose-500"
      : pct === 100
        ? "from-emerald-500 to-green-500"
        : dueSoon > 0
          ? "from-amber-500 to-orange-500"
          : "from-indigo-500 to-blue-500";

  const iconChip =
    overdue > 0
      ? "bg-red-50 text-red-600"
      : pct === 100
        ? "bg-emerald-50 text-emerald-600"
        : dueSoon > 0
          ? "bg-amber-50 text-amber-600"
          : "bg-indigo-50 text-indigo-600";

  const highlighted = statusFilter && group.items.some((i) => i.status === statusFilter);

  const actionLabel = pct === 100 ? "Review" : filled === 0 ? "Start" : "Continue";

  const openItem = (it) => {
    setShowItems(false);
    // Carry the master-category context so the drawer can show Form X · Name.
    onOpenItem({
      ...it,
      category_name: it.category_name || group.name,
      category_code: it.category_code || group.code,
    });
  };

  return (
    <>
      <div
        ref={cardRef}
        className={`group bg-white rounded-2xl border overflow-hidden flex flex-col hover:shadow-lg hover:shadow-gray-200/70 hover:-translate-y-0.5 transition-all duration-300 ${
          highlighted ? "border-blue-300 ring-2 ring-blue-100" : "border-gray-200"
        }`}
      >
        <div className={`h-1 bg-gradient-to-r ${accent}`} />

        <div className="px-5 pt-4 pb-4 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className={`p-2.5 rounded-xl shrink-0 ${iconChip}`}>
                <ShieldCheck size={19} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                {group.code && (
                  <span className="text-[11px] font-bold text-gray-400 tracking-wide">
                    CATEGORY {group.code}
                  </span>
                )}
                <p className="font-semibold text-gray-900 leading-snug mt-0.5 text-sm text-balance">
                  {group.name}
                </p>
              </div>
            </div>
            <div className="shrink-0">
              {overdue > 0 ? (
                <span className="text-[10px] font-semibold bg-red-100 text-red-700 px-2.5 py-1 rounded-full">
                  {overdue} overdue
                </span>
              ) : dueSoon > 0 ? (
                <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 px-2.5 py-1 rounded-full">
                  {dueSoon} due soon
                </span>
              ) : pct === 100 ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">
                  <CheckCircle2 size={10} aria-hidden="true" /> Complete
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-4">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs text-gray-500 font-medium">
                {filled} of {total} filled
              </span>
              <span
                className={`text-sm font-bold tabular-nums ${pct === 100 ? "text-emerald-600" : "text-gray-800"}`}
              >
                {pct}%
              </span>
            </div>
            <SegmentedBar
              compliant={compliant}
              dueSoon={dueSoon}
              overdue={overdue}
              pending={pending}
              total={total}
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5">
              {compliant > 0 && <Legend color="bg-emerald-500" n={compliant} label="compliant" />}
              {dueSoon > 0 && <Legend color="bg-amber-400" n={dueSoon} label="due soon" />}
              {overdue > 0 && <Legend color="bg-red-500" n={overdue} label="overdue" />}
              {pending > 0 && <Legend color="bg-gray-300" n={pending} label="pending" />}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-gray-100 bg-white flex items-center justify-between gap-2 mt-auto">
          <button
            type="button"
            onClick={() => setShowItems(true)}
            className={`text-xs text-gray-500 hover:text-gray-900 flex items-center gap-1.5 font-medium transition-colors ${focusRing}`}
          >
            <Eye size={13} aria-hidden="true" />
            Show {total} item{total !== 1 ? "s" : ""}
          </button>

          <button
            type="button"
            onClick={onOpen}
            className={`flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl transition-all duration-200 ${focusRing} ${
              pct === 100
                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                : "bg-slate-900 text-white hover:bg-slate-800 shadow-sm shadow-slate-900/20"
            }`}
          >
            {pct === 100 ? (
              <>
                <CheckCircle2 size={15} aria-hidden="true" />
                Review
              </>
            ) : (
              <>
                {filled === 0 ? "Start" : "Continue"}
                <ChevronRight size={15} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── Sub-category items popup ─────────────────────────────────────────── */}
      {showItems &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-[ciOverlay_.2s_ease-out]"
            onClick={() => setShowItems(false)}
            role="dialog"
            aria-modal="true"
            aria-label={`${group.name} compliances`}
          >
            <div
              className="bg-white w-full max-w-lg rounded-2xl shadow-2xl ring-1 ring-black/5 max-h-[82vh] flex flex-col overflow-hidden"
              style={{ animation: "ciPop .26s cubic-bezier(.34,1.4,.64,1)" }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* header */}
              <div className="px-5 py-4 border-b border-gray-100 flex items-start gap-3">
                <div className={`p-2.5 rounded-xl shrink-0 ${iconChip}`}>
                  <ShieldCheck size={19} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  {group.code && (
                    <span className="text-[11px] font-bold text-gray-400 tracking-wide">
                      CATEGORY {group.code}
                    </span>
                  )}
                  <p className="font-semibold text-gray-900 leading-snug text-sm">{group.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {filled} of {total} filled · {pct}% complete
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowItems(false)}
                  aria-label="Close"
                  className={`p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition ${focusRing}`}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* mini legend */}
              {(compliant > 0 || dueSoon > 0 || overdue > 0 || pending > 0) && (
                <div className="px-5 py-2.5 border-b border-gray-100 bg-gray-50/60 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {compliant > 0 && <Legend color="bg-emerald-500" n={compliant} label="compliant" />}
                  {dueSoon > 0 && <Legend color="bg-amber-400" n={dueSoon} label="due soon" />}
                  {overdue > 0 && <Legend color="bg-red-500" n={overdue} label="overdue" />}
                  {pending > 0 && <Legend color="bg-gray-300" n={pending} label="pending" />}
                </div>
              )}

              {/* list */}
              <div className="overflow-y-auto divide-y divide-gray-100">
                {group.items.map((it) => (
                  <ItemRow
                    key={it.template_id}
                    it={it}
                    highlighted={statusFilter && it.status === statusFilter}
                    onOpen={openItem}
                  />
                ))}
              </div>

              {/* footer */}
              <div className="px-5 py-3 border-t border-gray-100 bg-white flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowItems(false)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition ${focusRing}`}
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowItems(false);
                    onOpen();
                  }}
                  className={`flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 shadow-sm shadow-slate-900/20 transition ${focusRing}`}
                >
                  {actionLabel}
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <style>{`
              @keyframes ciPop { from { opacity:0; transform: scale(.96) translateY(8px); } to { opacity:1; transform: scale(1) translateY(0); } }
              @keyframes ciOverlay { from { opacity:0 } to { opacity:1 } }
            `}</style>
          </div>,
          document.body,
        )}
    </>
  );
};

export default CategoryCard;
