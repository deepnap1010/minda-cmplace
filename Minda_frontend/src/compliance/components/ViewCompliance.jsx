import { X, ExternalLink } from "lucide-react";
import { useComplianceFormConfig } from "../hooks/useComplianceFormConfig";
import { formatDate } from "../constants";
import StatusBadge from "./StatusBadge";

// Read-only view. Renders every configured field's label + the record's value,
// so custom admin fields show up automatically alongside the system ones.
const ViewCompliance = ({ open, onClose, record }) => {
  // Resolve field labels from THIS record's own sub-category form.
  const { data: config } = useComplianceFormConfig(
    { template_id: record?.template_id },
    open && !!record
  );
  if (!open || !record) return null;

  const fields = (config?.fields ?? []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const renderValue = (f) => {
    const v = record[f.field_key];
    if (f.field_type === "file") {
      const docs = Array.isArray(record.certificate_docs) && record.certificate_docs.length
        ? record.certificate_docs
        : record[f.field_key] ? [record[f.field_key]] : [];
      return docs.length ? (
        <span className="flex flex-col items-end gap-1">
          {docs.map((url, i) => (
            <a key={i} href={url} target="_blank" rel="noreferrer" className="text-blue-600 flex items-center gap-1 hover:underline">
              View file{docs.length > 1 ? ` ${i + 1}` : ""} <ExternalLink size={14} />
            </a>
          ))}
        </span>
      ) : "—";
    }
    if (f.field_key === "category_id") return record.category_name || "—";
    if (f.field_type === "date") return formatDate(v);
    if (f.field_type === "checkbox") return v === true || v === "true" ? "Yes" : "No";
    return v === undefined || v === null || v === "" ? "—" : String(v);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex justify-end">
      <div className="bg-white h-screen w-full sm:w-[640px] shadow-2xl animate-slideLeft flex flex-col">
        <div className="px-8 py-6 flex justify-between items-center sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-2xl font-semibold text-gray-900">{record.compliance_name}</h2>
            <div className="flex items-center gap-3 mt-2">
              <StatusBadge status={record.status} />
              {record.category_code && <span className="text-sm text-gray-500">{record.category_code}. {record.category_name}</span>}
              {record.plant_name && <span className="text-sm text-gray-500">· {record.plant_name}</span>}
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 transition">
            <X size={22} />
          </button>
        </div>

        <div className="px-8 py-6 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4">
            {fields.map((f) => (
              <div key={f._id || f.field_key} className={`flex justify-between gap-4 ${f.field_type === "textarea" ? "sm:col-span-2" : ""}`}>
                <span className="text-sm text-gray-600">{f.label}</span>
                <span className="text-sm font-medium text-gray-900 text-right break-words max-w-[360px]">{renderValue(f)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes slideLeft { from { transform: translateX(100%); opacity: 0.9; } to { transform: translateX(0); opacity: 1; } }
        .animate-slideLeft { animation: slideLeft 0.35s cubic-bezier(0.4,0,0.2,1); }
      `}</style>
    </div>
  );
};

export default ViewCompliance;
