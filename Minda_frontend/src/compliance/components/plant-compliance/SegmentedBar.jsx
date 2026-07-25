const SegmentedBar = ({ compliant = 0, dueSoon = 0, overdue = 0, pending = 0, total = 0 }) => {
  const w = (n) => (total > 0 ? `${(n / total) * 100}%` : "0%");

  return (
    <div
      className="h-2.5 w-full rounded-full overflow-hidden bg-gray-200/70 flex"
      role="progressbar"
      aria-valuenow={compliant + dueSoon + overdue + pending}
      aria-valuemin={0}
      aria-valuemax={total}
    >
      <div className="h-full bg-emerald-500 transition-all duration-700 ease-out" style={{ width: w(compliant) }} />
      <div className="h-full bg-amber-400 transition-all duration-700 ease-out" style={{ width: w(dueSoon) }} />
      <div className="h-full bg-red-500 transition-all duration-700 ease-out" style={{ width: w(overdue) }} />
      <div className="h-full bg-gray-300 transition-all duration-700 ease-out" style={{ width: w(pending) }} />
    </div>
  );
};

export default SegmentedBar;
