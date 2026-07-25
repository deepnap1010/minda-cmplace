import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  ChevronRight,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  Factory,
  Search,
  MapPin,
  ClipboardList,
} from "lucide-react";
import { usePlantsSummary } from "../../hooks/usePlantCompliance";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

/* Enhanced stat inside a plant card with improved visual design */
const PlantStat = ({ icon, label, value, tone, trend }) => {
  const tones = {
    emerald: {
      bg: "bg-emerald-50",
      text: "text-emerald-600",
      border: "border-emerald-100",
      iconBg: "bg-emerald-100",
    },
    slate: {
      bg: "bg-slate-50",
      text: "text-slate-600",
      border: "border-slate-100",
      iconBg: "bg-slate-100",
    },
    amber: {
      bg: "bg-amber-50",
      text: "text-amber-600",
      border: "border-amber-100",
      iconBg: "bg-amber-100",
    },
    rose: {
      bg: "bg-rose-50",
      text: "text-rose-600",
      border: "border-rose-100",
      iconBg: "bg-rose-100",
    },
  };
  const style = tones[tone] || tones.slate;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border ${style.border} ${style.bg} px-3 py-2.5 transition-all duration-200 hover:shadow-sm hover:-translate-y-0.5`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg ${style.iconBg} ${style.text} px-2 py-1 text-[10px] font-semibold`}
        >
          {icon}
          {label}
        </span>
        {trend && (
          <span
            className={`text-[10px] font-medium ${
              trend === "up" ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {trend === "up" ? "↑" : "↓"}
          </span>
        )}
      </div>
      <p
        className={`mt-1.5 text-xl font-bold leading-none tabular-nums ${style.text}`}
      >
        {value ?? 0}
      </p>
    </div>
  );
};

/* Progress bar with striped animation */
const ProgressBar = ({ percentage, colorClass }) => {
  const isComplete = percentage === 100;
  return (
    <div className="relative h-2.5 bg-gray-100 rounded-full overflow-hidden">
      <div
        className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out ${colorClass} ${
          !isComplete ? "animate-stripes" : ""
        }`}
        style={{ width: `${percentage}%` }}
      />
      {isComplete && (
        <div className="absolute inset-0 bg-[length:8px_8px] bg-[linear-gradient(45deg,rgba(255,255,255,.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,.15)_50%,rgba(255,255,255,.15)_75%,transparent_75%,transparent)] bg-[length:8px_8px] bg-[animation:stripes_1s_linear_infinite] opacity-20" />
      )}
    </div>
  );
};

/* Health indicator badge */
const HealthBadge = ({ percentage, isHealthy, hasRisk }) => {
  if (isHealthy) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
        <CheckCircle2 size={12} />
        Compliant
      </span>
    );
  }
  if (hasRisk) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold">
        <AlertTriangle size={12} />
        Action Needed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
      <Clock size={12} />
      In Progress
    </span>
  );
};

/* Super-admin view of /compliance/my-plant: no single assigned plant, so list
   every plant as a full-width card. Clicking opens the same fill page as the
   dashboard's "Plants & Assigned Compliance" section (/compliance/plant/:id). */
const PlantPickerGrid = () => {
  const navigate = useNavigate();
  const plantsQuery = usePlantsSummary();
  const [search, setSearch] = useState("");
  const [hoveredId, setHoveredId] = useState(null);

  const plants = useMemo(() => plantsQuery.data ?? [], [plantsQuery.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? plants.filter((p) => (p.plant_name || "").toLowerCase().includes(q))
      : plants;
  }, [plants, search]);

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto">
      {/* Enhanced header with subtle gradient background */}
      <div className="mb-8 relative">
        <div className="absolute inset-0 bg-gradient-to-r from-indigo-50/50 via-transparent to-emerald-50/50 rounded-2xl -z-10" />
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-indigo-100 shadow-sm text-indigo-700 text-xs font-semibold rounded-full w-fit">
            <Building2 size={14} aria-hidden="true" />
            Plant Compliance
          </span>
          <span className="hidden sm:block text-gray-300">|</span>
          <span className="text-sm text-gray-500">
            Manage and track compliance across all facilities
          </span>
        </div>
        <h1 className="text-3xl sm:text-[32px] font-bold text-gray-900 tracking-tight">
          Select a Plant
        </h1>
        <p className="text-gray-500 text-base mt-2 max-w-2xl">
          Choose a plant to view and manage its compliance certificates. Track
          progress, identify overdue items, and maintain regulatory standards.
        </p>
      </div>

      {/* Enhanced search and filter section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wide">
              All Plants
            </h2>
            <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 text-xs font-medium text-gray-600 bg-gray-100 rounded-full">
              {filtered.length}
            </span>
          </div>
          {filtered.length !== plants.length && plants.length > 0 && (
            <span className="text-xs text-gray-400">
              of {plants.length} total
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
      
          {plants.length > 4 && (
            <div className="relative w-full sm:w-64">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plants by name..."
                aria-label="Search plants"
                className={`w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-gray-200 bg-white shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all ${focusRing}`}
              />
            </div>
          )}
        </div>
      </div>

      {/* loading */}
      {plantsQuery.isLoading ? (
        <div className="flex flex-col gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-gray-100 bg-gray-50 animate-pulse"
            >
              <div className="flex h-full">
                <div className="w-1.5 bg-gray-200" />
                <div className="flex-1 p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gray-200 rounded-xl" />
                    <div className="space-y-2">
                      <div className="w-32 h-4 bg-gray-200 rounded" />
                      <div className="w-20 h-3 bg-gray-200 rounded" />
                    </div>
                  </div>
                  <div className="h-2.5 bg-gray-200 rounded-full" />
                  <div className="grid grid-cols-4 gap-2">
                    {Array.from({ length: 4 }).map((_, j) => (
                      <div key={j} className="h-16 bg-gray-200 rounded-xl" />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : plants.length === 0 ? (
        /* Enhanced empty state */
        <div className="relative overflow-hidden bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
          <div className="absolute inset-0 bg-gradient-to-br from-gray-50 to-white" />
          <div className="relative">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-2xl mb-4">
              <Factory size={32} className="text-gray-400" aria-hidden="true" />
            </div>
            <p className="text-gray-800 font-semibold text-lg">No plants found</p>
            <p className="text-gray-500 text-sm mt-2 max-w-sm mx-auto">
              Plants will appear here once they are added to the system. Start by
              adding your first facility to begin tracking compliance.
            </p>
            <button
              className={`mt-6 px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition-colors ${focusRing}`}
            >
              Add First Plant
            </button>
          </div>
        </div>
      ) : (
        /* enhanced plant cards */
        <div className="flex flex-col gap-4">
          {filtered.map((p) => {
            const pct =
              p.assigned > 0 ? Math.round((p.filled / p.assigned) * 100) : 0;
            const isHealthy = pct === 100 && p.assigned > 0;
            const hasRisk = p.overdue > 0;
            const accent = hasRisk
              ? "from-rose-500 to-red-500"
              : isHealthy
                ? "from-emerald-500 to-green-500"
                : "from-blue-500 to-indigo-500";
            const iconChip = hasRisk
              ? "bg-rose-50 text-rose-600 ring-1 ring-rose-100"
              : isHealthy
                ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100"
                : "bg-blue-50 text-blue-600 ring-1 ring-blue-100";
            const statTone = hasRisk
              ? "rose"
              : isHealthy
                ? "emerald"
                : "slate";

            return (
              <button
                key={p.plant_id}
                type="button"
                onClick={() => navigate(`/compliance/plant/${p.plant_id}`)}
                onMouseEnter={() => setHoveredId(p.plant_id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`group w-full text-left overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm hover:shadow-xl hover:shadow-gray-200/50 hover:border-gray-300 transition-all duration-300 ${focusRing}`}
              >
                <div className="relative flex items-stretch">
                  {/* Status color bar */}
                  <div
                    className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${accent}`}
                  />
                  <div className="flex-1 p-5 sm:p-6">
                    {/* top row: name, location, health badge, and chevron */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <span
                          className={`grid shrink-0 place-items-center rounded-xl size-12 ${iconChip} shadow-sm`}
                        >
                          <Building2 size={22} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-bold text-gray-900 text-lg truncate">
                              {p.plant_name}
                            </p>
                            <HealthBadge
                              percentage={pct}
                              isHealthy={isHealthy}
                              hasRisk={hasRisk}
                            />
                          </div>
                          <div className="flex items-center gap-1 mt-1 text-gray-500">
                            <MapPin size={12} />
                            <p className="text-xs">
                              {p.location || "Location not specified"}
                            </p>
                          </div>
                          <p className="text-xs text-gray-400 mt-1.5 flex items-center gap-1">
                            <ClipboardList size={11} />
                            {p.assigned} required compliance
                            {p.assigned === 1 ? "" : "s"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        {/* Percentage circle */}
                        <div className="relative">
                          <svg
                            className="transform -rotate-90"
                            width="56"
                            height="56"
                            viewBox="0 0 56 56"
                          >
                            <circle
                              cx="28"
                              cy="28"
                              r="24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              className="text-gray-100"
                            />
                            <circle
                              cx="28"
                              cy="28"
                              r="24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              className={`transition-all duration-700 ease-out ${
                                hasRisk
                                  ? "text-rose-500"
                                  : isHealthy
                                    ? "text-emerald-500"
                                    : "text-blue-500"
                              }`}
                              strokeDasharray={`${(pct / 100) * 151} 151`}
                            />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span
                              className={`text-sm font-bold leading-none tabular-nums ${
                                isHealthy
                                  ? "text-emerald-600"
                                  : hasRisk
                                    ? "text-rose-600"
                                    : "text-blue-600"
                              }`}
                            >
                              {pct}%
                            </span>
                          </div>
                        </div>
                        {/* Animated chevron */}
                        <ChevronRight
                          size={22}
                          className={`text-gray-300 group-hover:text-blue-500 group-hover:translate-x-1 transition-all duration-300 ${
                            hoveredId === p.plant_id ? "translate-x-1 text-blue-500" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    {/* Enhanced progress bar */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-gray-600">
                          Compliance Progress
                        </span>
                        <span className="text-xs text-gray-400">
                          {p.filled} of {p.assigned} completed
                        </span>
                      </div>
                      <ProgressBar percentage={pct} colorClass={accent} />
                    </div>

                    {/* enhanced per-plant stats */}
                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <PlantStat
                        icon={<CheckCircle2 size={11} />}
                        label="Completed"
                        value={p.filled}
                        tone="emerald"
                      />
                      <PlantStat
                        icon={<Circle size={11} />}
                        label="Pending"
                        value={
                          p.pending ??
                          Math.max(0, (p.assigned || 0) - (p.filled || 0))
                        }
                        tone="slate"
                      />
                      <PlantStat
                        icon={<Clock size={11} />}
                        label="Due Soon"
                        value={p.dueSoon}
                        tone="amber"
                      />
                      <PlantStat
                        icon={<AlertTriangle size={11} />}
                        label="Overdue"
                        value={p.overdue}
                        tone="rose"
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Footer info */}
      {plants.length > 0 && (
        <div className="mt-6 flex items-center justify-between text-xs text-gray-400 border-t border-gray-100 pt-4">
          <span>Last updated: Just now</span>
          <span className="flex items-center gap-1">
            <Factory size={12} />
            {plants.length} facilities
          </span>
        </div>
      )}
    </div>
  );
};

export default PlantPickerGrid;