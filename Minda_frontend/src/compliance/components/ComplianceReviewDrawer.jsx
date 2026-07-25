import { useState } from "react";
import {
  X,
  ExternalLink,
  FileText,
  ImageIcon,
  Inbox,
  ShieldCheck,
  Calendar,
  CalendarClock,
  RefreshCw,
  ChevronRight,
  Download,
  Pencil,
  FilePlus2,
} from "lucide-react";
import { useComplianceFormConfig } from "../hooks/useComplianceFormConfig";
import { formatDate } from "../constants";
import StatusBadge from "./StatusBadge";

const HEADING_KEYS = ["compliance_name", "category_id"];
const isImageUrl = (url = "") => /\.(png|jpe?g|gif|webp|bmp|svg)(\?|#|$)/i.test(url);
const fileNameFromUrl = (url = "") => {
  try {
    return decodeURIComponent(url.split("/").pop().split("?")[0]) || "document";
  } catch {
    return "document";
  }
};

const OverviewChip = ({ icon, label, value, tone = "slate" }) => {
  const tones = {
    slate: "bg-slate-50 text-slate-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    emerald: "bg-emerald-50 text-emerald-600",
  };
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-3.5 py-3">
      <span className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${tones[tone]}`}>
        {icon}
        {label}
      </span>
      <p className="mt-1.5 text-sm font-semibold text-gray-900 truncate">{value || "—"}</p>
    </div>
  );
};

/* Read-only review of ONE assigned compliance for a plant. Shows the master
   category + sub-category context, everything the plant head submitted, and the
   uploaded documents — or a friendly empty state when nothing is filled yet. */
const ComplianceReviewDrawer = ({ open, item, plantName, onClose, onEdit }) => {
  const [lightbox, setLightbox] = useState(null); // enlarged image url

  const { data: config, isLoading } = useComplianceFormConfig(
    { template_id: item?.template_id },
    open && !!item?.template_id,
  );

  if (!open || !item) return null;

  const record = item.record || null;
  const filled = !!record;
  const categoryCode = item.category_code || record?.category_code;
  const categoryName = item.category_name || record?.category_name;

  const fields = (config?.fields ?? [])
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const docs =
    (Array.isArray(record?.certificate_docs) && record.certificate_docs.length
      ? record.certificate_docs
      : record?.certificate_doc
        ? [record.certificate_doc]
        : []);

  const detailFields = fields.filter(
    (f) => f.field_type !== "file" && !HEADING_KEYS.includes(f.field_key),
  );

  const renderValue = (f) => {
    const v = record?.[f.field_key];
    if (f.field_type === "date") return formatDate(v);
    if (f.field_type === "checkbox") return v === true || v === "true" ? "Yes" : "No";
    if (Array.isArray(v)) return v.length ? v.join(", ") : "—";
    return v === undefined || v === null || v === "" ? "—" : String(v);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex justify-end" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-gray-50 h-screen w-full sm:w-[720px] shadow-2xl animate-slideLeft flex flex-col">
        {/* ── header ── */}
        <div className="bg-white border-b border-gray-100 px-6 sm:px-8 py-5 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              {/* breadcrumb: master category › sub-category */}
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold">
                  <ShieldCheck size={12} />
                  Form {categoryCode || "—"}
                </span>
                <span className="text-gray-400 truncate max-w-[220px]">{categoryName}</span>
                {item.form_code && (
                  <>
                    <ChevronRight size={13} className="text-gray-300" />
                    <span className="font-mono font-bold text-gray-500">{item.form_code}</span>
                  </>
                )}
              </div>
              <h2 className="mt-2 text-xl sm:text-2xl font-bold text-gray-900 leading-snug">
                {item.compliance_name}
              </h2>
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                <StatusBadge status={filled ? item.status : "Pending"} />
                {plantName && <span className="text-sm text-gray-500">· {plantName}</span>}
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${filled ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                  {filled ? "Submitted" : "Not filled"}
                </span>
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" className="p-2 rounded-full hover:bg-gray-100 transition shrink-0">
              <X size={22} />
            </button>
          </div>
        </div>

        {/* ── body ── */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-20 text-gray-400 text-sm gap-2">
              <RefreshCw size={16} className="animate-spin" /> Loading…
            </div>
          ) : !filled ? (
            /* ── empty state ── */
            <div className="flex flex-col items-center justify-center text-center py-16 px-6">
              <div className="grid place-items-center size-20 rounded-2xl bg-white border border-gray-200 shadow-sm text-gray-300 mb-5">
                <Inbox size={38} />
              </div>
              <h3 className="text-lg font-bold text-gray-800">Nothing submitted yet</h3>
              <p className="text-sm text-gray-500 mt-1.5 max-w-sm">
                The plant head hasn&apos;t filled <strong className="text-gray-700">{item.compliance_name}</strong>
                {plantName ? <> for <strong className="text-gray-700">{plantName}</strong></> : null} yet.
                Documents and details will appear here once submitted.
              </p>
              {item.frequency && (
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 bg-gray-100 px-3 py-1.5 rounded-full">
                  <RefreshCw size={12} /> Renewal: {item.frequency}
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {/* overview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <OverviewChip icon={<ShieldCheck size={12} />} label="Status" value={item.status} tone="blue" />
                <OverviewChip icon={<Calendar size={12} />} label="Issued" value={record.issue_date ? formatDate(record.issue_date) : "—"} tone="slate" />
                <OverviewChip icon={<CalendarClock size={12} />} label="Expires" value={record.expiry_date ? formatDate(record.expiry_date) : "No expiry"} tone="amber" />
                <OverviewChip icon={<RefreshCw size={12} />} label="Frequency" value={record.frequency || item.frequency} tone="slate" />
              </div>

              {/* documents */}
              <section>
                <div className="flex items-center gap-2 mb-3">
                  <FileText size={16} className="text-gray-500" />
                  <h3 className="text-sm font-bold text-gray-800">Submitted documents</h3>
                  <span className="text-xs font-semibold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{docs.length}</span>
                </div>
                {docs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-400">
                    No documents were uploaded.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {docs.map((url, i) => {
                      const name = fileNameFromUrl(url);
                      const img = isImageUrl(url);
                      return (
                        <div key={i} className="group relative rounded-xl border border-gray-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition">
                          <button
                            type="button"
                            onClick={() => (img ? setLightbox(url) : window.open(url, "_blank", "noreferrer"))}
                            className="block w-full text-left"
                            aria-label={`Open ${name}`}
                          >
                            {img ? (
                              <img src={url} alt={name} className="h-28 w-full object-cover" />
                            ) : (
                              <div className="h-28 w-full flex flex-col items-center justify-center bg-red-50 text-red-500 gap-1">
                                <FileText size={26} />
                                <span className="text-[10px] font-bold uppercase">
                                  {(name.split(".").pop() || "file").slice(0, 4)}
                                </span>
                              </div>
                            )}
                          </button>
                          <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-t border-gray-100">
                            <span className="flex items-center gap-1 min-w-0 text-[11px] text-gray-600">
                              {img ? <ImageIcon size={12} className="shrink-0" /> : <FileText size={12} className="shrink-0" />}
                              <span className="truncate" title={name}>{name}</span>
                            </span>
                            <a href={url} target="_blank" rel="noreferrer" className="shrink-0 text-gray-400 hover:text-blue-600" aria-label={`Download ${name}`} onClick={(e) => e.stopPropagation()}>
                              <Download size={13} />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* details */}
              <section>
                <div className="flex items-center gap-2 mb-3">
                  <ChevronRight size={16} className="text-gray-500" />
                  <h3 className="text-sm font-bold text-gray-800">Submitted details</h3>
                </div>
                <div className="rounded-xl border border-gray-100 bg-white divide-y divide-gray-50">
                  {detailFields.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-gray-400">No additional details.</p>
                  ) : (
                    detailFields.map((f) => (
                      <div key={f._id || f.field_key} className="flex items-start justify-between gap-6 px-4 py-3">
                        <span className="text-sm text-gray-500 shrink-0">{f.label}</span>
                        <span className="text-sm font-medium text-gray-900 text-right break-words">
                          {f.field_key === "category_id" ? categoryName : renderValue(f)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* footer actions */}
        {onEdit && (
          <div className="shrink-0 border-t border-gray-100 bg-white px-6 sm:px-8 py-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 transition"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-950/10 hover:bg-blue-700 transition"
            >
              {filled ? <Pencil size={16} /> : <FilePlus2 size={16} />}
              {filled ? "Edit submission" : "Fill this compliance"}
            </button>
          </div>
        )}
      </div>

      {/* image lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setLightbox(null)}
        >
          <button onClick={() => setLightbox(null)} aria-label="Close preview" className="absolute top-5 right-5 p-2 rounded-full bg-white/10 text-white hover:bg-white/20">
            <X size={22} />
          </button>
          <img src={lightbox} alt="Document preview" className="max-h-[88vh] max-w-full rounded-lg shadow-2xl" onClick={(e) => e.stopPropagation()} />
          <a
            href={lightbox}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-5 inline-flex items-center gap-1.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg"
          >
            Open original <ExternalLink size={14} />
          </a>
        </div>
      )}

      <style>{`
        @keyframes slideLeft { from { transform: translateX(100%); opacity: 0.9; } to { transform: translateX(0); opacity: 1; } }
        .animate-slideLeft { animation: slideLeft 0.35s cubic-bezier(0.4,0,0.2,1); }
      `}</style>
    </div>
  );
};

export default ComplianceReviewDrawer;
