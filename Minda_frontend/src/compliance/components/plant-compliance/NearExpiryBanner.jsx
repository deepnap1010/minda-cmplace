import { AlertTriangle, Calendar, Clock, RefreshCw } from "lucide-react";
import StatusBadge from "../StatusBadge";
import { COMPLIANCE_STATUS, formatDate } from "../../constants";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const NearExpiryBanner = ({ nearExpiry, assignedByTemplateId, onAction }) => {
  if (nearExpiry.length === 0) return null;

  return (
    <div className="mb-8 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white overflow-hidden shadow-sm">
      <div className="px-5 py-4 bg-amber-100/50 border-b border-amber-200 flex items-center gap-3">
        <div className="p-1.5 bg-amber-500 rounded-lg">
          <AlertTriangle size={16} className="text-white" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <p className="text-amber-900 font-semibold text-sm">
            {nearExpiry.length} compliance{nearExpiry.length > 1 ? "s" : ""} need
            {nearExpiry.length === 1 ? "s" : ""} attention
          </p>
          <p className="text-amber-700 text-xs mt-0.5">Review and renew before expiry</p>
        </div>
        <div className="hidden sm:flex items-center gap-1 text-amber-600 text-xs font-medium px-3 py-1 bg-amber-200/50 rounded-full">
          <Calendar size={12} aria-hidden="true" />
          Action Required
        </div>
      </div>
      <div className="divide-y divide-amber-100">
        {nearExpiry.map((n) => {
          const assignedItem = assignedByTemplateId.get(n.template_id);
          const hasRecord = !!(n.record || assignedItem?.record);

          return (
            <div
              key={n.template_id}
              className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-amber-50/50 transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`p-2.5 rounded-xl shrink-0 ${
                    n.status === COMPLIANCE_STATUS.OVERDUE
                      ? "bg-red-100 text-red-600"
                      : "bg-amber-100 text-amber-600"
                  }`}
                >
                  <Clock size={18} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 text-sm truncate">{n.compliance_name}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                      {n.category_code}
                    </span>
                    <span className="text-xs text-gray-400">expires {formatDate(n.expiry_date)}</span>
                    {n.days_to_expiry != null && (
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded ${
                          n.days_to_expiry < 0
                            ? "bg-red-100 text-red-600"
                            : "bg-amber-100 text-amber-600"
                        }`}
                      >
                        {n.days_to_expiry < 0
                          ? `${Math.abs(n.days_to_expiry)}d overdue`
                          : `${n.days_to_expiry}d left`}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusBadge status={n.status} />
                <button
                  type="button"
                  onClick={() =>
                    onAction({
                      items: [{ ...(assignedItem ?? n) }],
                      groupName: n.compliance_name,
                      groupCode: n.category_code,
                    })
                  }
                  className={`flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-amber-500 text-white hover:bg-amber-600 transition-colors shadow-sm ${focusRing}`}
                  aria-label={`${hasRecord ? "Renew" : "Fill"} ${n.compliance_name}`}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {hasRecord ? "Renew" : "Fill"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default NearExpiryBanner;
