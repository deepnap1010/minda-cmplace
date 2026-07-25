const METRIC_TONES = {
  emerald: { chip: "bg-emerald-50 text-emerald-600", value: "text-emerald-600", active: "ring-2 ring-emerald-300 border-emerald-300" },
  amber: { chip: "bg-amber-50 text-amber-600", value: "text-amber-600", active: "ring-2 ring-amber-300 border-amber-300" },
  red: { chip: "bg-red-50 text-red-600", value: "text-red-600", active: "ring-2 ring-red-300 border-red-300" },
};

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const MetricTile = ({ icon, label, value, tone, hint, onClick, isActive, filterKey }) => {
  const active = value > 0;
  const t = active ? METRIC_TONES[tone] : { chip: "bg-gray-50 text-gray-400", value: "text-gray-900", active: "" };

  const className = [
    "bg-white rounded-2xl border border-gray-200 p-5 transition-all duration-200 text-left w-full",
    onClick ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5" : "",
    isActive && t.active,
    focusRing,
  ]
    .filter(Boolean)
    .join(" ");

  const inner = (
    <>
      <div className="flex items-center justify-between mb-3">
        <span className="text-gray-500 text-xs font-medium">{label}</span>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${t.chip}`}>{icon}</div>
      </div>
      <span className={`text-3xl font-bold tabular-nums ${t.value}`}>{value}</span>
      <p className="text-gray-400 text-xs mt-1">{hint}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={className}
        aria-pressed={isActive}
        aria-label={`Filter by ${label.toLowerCase()}: ${value} items`}
        data-filter={filterKey}
      >
        {inner}
      </button>
    );
  }

  return <div className={className}>{inner}</div>;
};

export default MetricTile;
