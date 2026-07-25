import { ShieldCheck, ListChecks, Clock, AlertTriangle } from "lucide-react";

const StatCards = ({ stats = {} }) => {
  const cards = [
    { label: "Overall Health", value: `${stats.healthPercent ?? 0}%`, icon: <ShieldCheck size={22} />, color: "text-green-600 bg-green-50" },
    { label: "Items Tracked", value: stats.total ?? 0, icon: <ListChecks size={22} />, color: "text-blue-600 bg-blue-50" },
    { label: "Due Soon (<30d)", value: stats.dueSoon ?? 0, icon: <Clock size={22} />, color: "text-amber-600 bg-amber-50" },
    { label: "Overdue", value: stats.overdue ?? 0, icon: <AlertTriangle size={22} />, color: "text-red-600 bg-red-50" },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <div key={c.label} className="bg-white shadow-sm rounded-2xl p-4 flex items-center gap-4 border border-gray-100">
          <div className={`p-3 rounded-xl ${c.color}`}>{c.icon}</div>
          <div>
            <p className="text-2xl font-semibold text-gray-800">{c.value}</p>
            <p className="text-gray-500 text-sm">{c.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export default StatCards;
