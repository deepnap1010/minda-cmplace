import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import compliancelogo from "../../../public/compliance.png";
import overdue from "../../../public/overdue.png";
import itemslist from "../../../public/itemslist.png";
import health from "../../../public/health.png";
import duedate from "../../../public/duedate.png";
import {
  ChevronRight,
  Building2,
  Settings2,
  ListChecks,
  Plus,
  FolderOpen,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  BarChart3,
  ArrowUpRight,
  Layers,
  FolderPlus,
  Trash2,
} from "lucide-react";
import ComplianceFormBuilder from "../components/ComplianceFormBuilder";
import NewCategoryModal from "../components/NewCategoryModal";
import DeleteCategoryModal from "../components/DeleteCategoryModal";
import { useComplianceRegister } from "../hooks/useComplianceRegister";
import { useComplianceCatalog } from "../hooks/useComplianceCatalog";
import { usePlantsSummary } from "../hooks/usePlantCompliance";

// ─── Accent palette for category cards ────────────────────────────────────────
const ACCENTS = [
  {
    bar: "from-blue-500 to-indigo-500",
    chip: "bg-blue-50 text-blue-600",
    glow: "group-hover:shadow-blue-200/60",
    ring: "ring-blue-100",
  },
  {
    bar: "from-emerald-500 to-green-400",
    chip: "bg-emerald-50 text-emerald-600",
    glow: "group-hover:shadow-emerald-200/60",
    ring: "ring-emerald-100",
  },
  {
    bar: "from-amber-500 to-orange-400",
    chip: "bg-amber-50 text-amber-600",
    glow: "group-hover:shadow-amber-200/60",
    ring: "ring-amber-100",
  },
  {
    bar: "from-violet-500 to-purple-400",
    chip: "bg-violet-50 text-violet-600",
    glow: "group-hover:shadow-violet-200/60",
    ring: "ring-violet-100",
  },
  {
    bar: "from-rose-500 to-pink-400",
    chip: "bg-rose-50 text-rose-600",
    glow: "group-hover:shadow-rose-200/60",
    ring: "ring-rose-100",
  },
  {
    bar: "from-cyan-500 to-sky-400",
    chip: "bg-cyan-50 text-cyan-600",
    glow: "group-hover:shadow-cyan-200/60",
    ring: "ring-cyan-100",
  },
  {
    bar: "from-indigo-500 to-blue-600",
    chip: "bg-indigo-50 text-indigo-600",
    glow: "group-hover:shadow-indigo-200/60",
    ring: "ring-indigo-100",
  },
  {
    bar: "from-orange-500 to-red-400",
    chip: "bg-orange-50 text-orange-600",
    glow: "group-hover:shadow-orange-200/60",
    ring: "ring-orange-100",
  },
];

// ─── Skeleton block ────────────────────────────────────────────────────────────
const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse bg-gray-100 rounded-xl ${className}`} />
);

// ─── Stat card ────────────────────────────────────────────────────────────────
const StatCard = ({ label, value, sub, icon, gradient, textColor, isLoading }) => (
  <div
    className={`relative bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-start gap-4 overflow-hidden hover:shadow-md transition-shadow duration-200`}
  >
    {/* faint background blob */}
    <div
      className={`absolute -right-4 -top-4 w-24 h-24 rounded-full opacity-[0.07] bg-gradient-to-br ${gradient}`}
    />
    <div className={`p-3 rounded-2xl bg-gradient-to-br ${gradient} text-white shadow-sm shrink-0`}>
      {icon}
    </div>
    <div className="min-w-0">
      {isLoading ? (
        <>
          <Skeleton className="h-7 w-16 mb-1" />
          <Skeleton className="h-4 w-24" />
        </>
      ) : (
        <>
          <p className={`text-2xl font-bold ${textColor} leading-none`}>{value}</p>
          <p className="text-gray-500 text-sm mt-1 leading-tight">{label}</p>
          {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
        </>
      )}
    </div>
  </div>
);

// ─── Section heading ──────────────────────────────────────────────────────────
const SectionHeading = ({ icon, title, count, action }) => (
  <div className="flex items-center justify-between mb-4">
    <div className="flex items-center gap-2.5">
      <span className="p-1.5 rounded-lg bg-gray-100 text-gray-500">{icon}</span>
      <h2 className="text-base font-bold text-gray-800">{title}</h2>
      {count !== undefined && (
        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
          {count}
        </span>
      )}
    </div>
    {action}
  </div>
);

// ─── Pill ─────────────────────────────────────────────────────────────────────
const Pill = ({ n, cls }) =>
  n > 0 ? (
    <span className={`inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full text-xs font-bold ${cls}`}>
      {n}
    </span>
  ) : (
    <span className="text-gray-300 text-sm">—</span>
  );

// ─── Main dashboard ───────────────────────────────────────────────────────────
const ComplianceDashboard = () => {
  const navigate = useNavigate();
  const { statsQuery } = useComplianceRegister({}, { enableList: false });
  const { categoriesQuery } = useComplianceCatalog();
  const plantsQuery = usePlantsSummary();
  const [builderOpen, setBuilderOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [deleteCategory, setDeleteCategory] = useState(null);

  const stats = statsQuery?.data ?? {};
  const categories = categoriesQuery?.data ?? [];
  const plants = plantsQuery?.data ?? [];

  const statsLoading = statsQuery?.isLoading;
  const catsLoading = categoriesQuery?.isLoading;
  const plantsLoading = plantsQuery?.isLoading;

  const statCards = [
    {
      label: "Overall Health",
      value: `${stats.healthPercent ?? 0}%`,
      sub: "across all plants",
      icon: (
        <div className="">
          <img
            src={health}
            alt="Health"
            className="w-10 h-10 object-contain"
          />
        </div>
      ),
      gradient: "from-rose-500 to-red-500",
     
      textColor: "text-emerald-600",
    },
    {
      label: "Items Tracked",
      value: stats.total ?? 0,
      sub: "compliance records",
      icon: (
        <div >
          <img
            src={itemslist}
            alt="Items Tracked"
            className="w-10 h-10 object-contain"
          />
        </div>
      ),
      gradient: "from-blue-400 to-indigo-400",
      textColor: "text-blue-600",
    },
    {
      label: "Due Soon",
      value: stats.dueSoon ?? 0,
      sub: "within 30 days",
      icon: (
        <div>
          <img
            src={duedate}
            alt="Due Soon"
            className="w-10 h-10 object-contain"
          />
        </div>
      ),
      gradient: "from-amber-400 to-orange-500",
      textColor: "text-amber-600",
    },
    {
      label: "Overdue",
      value: stats.overdue ?? 0,
      sub: "require attention",
      icon: (
        <div>
          <img
            src={overdue}
            alt="Overdue"
            className="w-10 h-10 object-contain"
          />
        </div>
      ),
      gradient: "from-emerald-400 to-green-500",
      textColor: "text-rose-600",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50/60">
      {/* ── Hero header ─────────────────────────────────────────────────────── */}
      <div className="relative bg-white border-b border-gray-100 overflow-hidden">
        {/* subtle ambient wash */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-blue-50/60 via-white to-indigo-50/50" />
        <div className="pointer-events-none absolute -top-24 right-[22%] h-56 w-56 rounded-full bg-blue-100/40 blur-3xl" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            {/* title block */}
            <div className="flex items-center gap-4">
              <div className="grid place-items-center size-16 rounded-2xl bg-white ring-1 ring-gray-200/80 shadow-sm shrink-0">
                <img
                  src={compliancelogo}
                  alt="Compliance"
                  className="w-12 h-12 object-contain"
                />
              </div>
              <div>
                <p className="text-[11px] font-bold text-blue-600 uppercase tracking-[0.2em] mb-1">
                  Compliance Hub
                </p>
                <h1 className="text-2xl sm:text-[32px] font-bold text-gray-900 leading-none tracking-tight">
                  Compliance Management
                </h1>
                <p className="text-gray-500 text-sm mt-1.5">
                  Category forms, sub-category compliances &amp; plant tracking
                </p>
              </div>
            </div>

            {/* action buttons */}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link
                to="/compliance/field-studio"
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white/80 backdrop-blur-sm text-gray-600 font-medium shadow-sm hover:bg-white hover:border-gray-300 hover:text-gray-900 hover:-translate-y-px transition-all duration-150"
              >
                <Settings2 size={15} />
                Field Studio
              </Link>
              <Link
                to="/compliance/plant-requirements"
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white/80 backdrop-blur-sm text-gray-600 font-medium shadow-sm hover:bg-white hover:border-gray-300 hover:text-gray-900 hover:-translate-y-px transition-all duration-150"
              >
                <ListChecks size={15} />
                Plant Requirements
              </Link>
              <button
                onClick={() => setCategoryModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white/80 backdrop-blur-sm text-gray-600 font-medium shadow-sm hover:bg-white hover:border-gray-300 hover:text-gray-900 hover:-translate-y-px transition-all duration-150"
              >
                <FolderPlus size={15} />
                New Category Form
              </button>
              <button
                onClick={() => setBuilderOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/35 hover:-translate-y-px active:translate-y-0 transition-all duration-150"
              >
                <Plus size={16} />
                Add Compliance
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Page body ────────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-8">

        {/* ── Stat cards ─────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((c) => (
            <StatCard key={c.label} {...c} isLoading={statsLoading} />
          ))}
        </div>

        {/* ── Category forms ─────────────────────────────────────────────────── */}
        <div>
          <SectionHeading
            icon={<FolderOpen size={16} />}
            title="Category Forms"
            count={categories.length}
          />

          {catsLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <Skeleton className="h-10 w-10" />
                    <Skeleton className="h-4 w-10" />
                  </div>
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ))}
            </div>
          ) : categories.length === 0 ? (
            <EmptyState
              icon={<FolderOpen size={32} />}
              title="No categories yet"
              desc="Create your first compliance category to get started."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {categories.map((c, i) => {
                const a = ACCENTS[i % ACCENTS.length];
                const open = () => navigate(`/compliance/category/${c._id}`);
                return (
                  <div
                    key={c._id}
                    role="button"
                    tabIndex={0}
                    onClick={open}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        open();
                      }
                    }}
                    className={`group relative cursor-pointer text-left bg-white rounded-2xl border border-gray-100 ring-1 ${a.ring} shadow-sm p-5 pt-6 hover:shadow-xl ${a.glow} hover:-translate-y-1 transition-all duration-200 overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
                  >
                    {/* top accent bar */}
                    <span
                      className={`absolute top-0 left-0 h-1 w-full bg-gradient-to-r ${a.bar}`}
                    />

                    {/* icon + code + delete */}
                    <div className="flex items-start justify-between mb-3">
                      <div className={`p-2.5 rounded-xl ${a.chip}`}>
                        <FolderOpen size={18} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-md ${a.chip}`}>
                          Form {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteCategory(c);
                          }}
                          aria-label={`Delete category ${c.name}`}
                          title="Delete category"
                          className="p-1.5 rounded-lg text-gray-300 hover:text-rose-600 hover:bg-rose-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* name */}
                    <p className="font-semibold text-gray-800 leading-snug min-h-[40px] text-sm">
                      {c.name}
                    </p>

                    {/* footer */}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Layers size={12} className="text-gray-400" />
                        <span className="text-xs text-gray-500 font-medium">
                          {c.subCategoryCount ?? 0} sub-categories
                        </span>
                      </div>
                      <span
                        className={`flex items-center gap-0.5 text-xs font-semibold ${a.chip} px-2 py-0.5 rounded-full group-hover:gap-1 transition-all`}
                      >
                        View
                        <ArrowUpRight size={11} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Plants & assigned compliance ────────────────────────────────────── */}
        <div>
          <SectionHeading
            icon={<Building2 size={16} />}
            title="Plants & Assigned Compliance"
            count={plants.length || undefined}
          />

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {plantsLoading ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left">
                  <thead>
                    <tr className="bg-gray-50/80 text-gray-400 text-[11px] uppercase tracking-widest border-b border-gray-100">
                      <th className="px-6 py-4 font-semibold">Plant</th>
                      <th className="px-4 py-4 font-semibold w-56">Completion</th>
                      <th className="px-4 py-4 font-semibold text-center">
                        <span className="flex items-center justify-center gap-1">
                          <CheckCircle2 size={11} />
                          Filled
                        </span>
                      </th>
                      <th className="px-4 py-4 font-semibold text-center">Pending</th>
                      <th className="px-4 py-4 font-semibold text-center">
                        <span className="flex items-center justify-center gap-1">
                          <Clock size={11} />
                          Due soon
                        </span>
                      </th>
                      <th className="px-4 py-4 font-semibold text-center">
                        <span className="flex items-center justify-center gap-1">
                          <AlertTriangle size={11} />
                          Overdue
                        </span>
                      </th>
                      <th className="px-2 py-4" />
                    </tr>
                  </thead>
                  <tbody className="text-gray-700 text-sm divide-y divide-gray-50">
                    {plants.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <EmptyState
                            icon={<Building2 size={28} />}
                            title="No plants found"
                            desc="Plants will appear here once they are added to the system."
                            compact
                          />
                        </td>
                      </tr>
                    ) : (
                      plants.map((p) => {
                        const pct =
                          p.assigned > 0
                            ? Math.round((p.filled / p.assigned) * 100)
                            : 0;
                        const isHealthy = pct === 100;
                        const hasRisk = p.overdue > 0;
                        return (
                          <tr
                            key={p.plant_id}
                            className={`group cursor-pointer transition-colors duration-100 ${hasRisk
                                ? "hover:bg-rose-50/30"
                                : "hover:bg-blue-50/30"
                              }`}
                            onClick={() =>
                              navigate(`/compliance/plant/${p.plant_id}`)
                            }
                          >
                            {/* plant name */}
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <span
                                  className={`p-1.5 rounded-lg ${isHealthy
                                      ? "bg-emerald-50 text-emerald-600"
                                      : hasRisk
                                        ? "bg-rose-50 text-rose-500"
                                        : "bg-blue-50 text-blue-500"
                                    }`}
                                >
                                  <Building2 size={14} />
                                </span>
                                <span className="font-semibold text-gray-800">
                                  {p.plant_name}
                                </span>
                              </div>
                            </td>

                            {/* progress bar */}
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${isHealthy
                                        ? "from-emerald-400 to-green-500"
                                        : hasRisk
                                          ? "from-rose-400 to-red-500"
                                          : "from-blue-500 to-indigo-500"
                                      }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span
                                  className={`text-xs font-bold tabular-nums w-9 text-right ${isHealthy
                                      ? "text-emerald-600"
                                      : hasRisk
                                        ? "text-rose-500"
                                        : "text-blue-600"
                                    }`}
                                >
                                  {pct}%
                                </span>
                              </div>
                              <span className="text-[11px] text-gray-400 mt-0.5 block">
                                {p.filled}/{p.assigned} filled
                              </span>
                            </td>

                            {/* filled */}
                            <td className="px-4 py-4 text-center">
                              <span className="font-semibold text-emerald-600">
                                {p.filled}
                              </span>
                            </td>

                            {/* pending */}
                            <td className="px-4 py-4 text-center text-gray-400 font-medium">
                              {p.pending ?? 0}
                            </td>

                            {/* due soon */}
                            <td className="px-4 py-4 text-center">
                              <Pill
                                n={p.dueSoon}
                                cls="bg-amber-100 text-amber-700"
                              />
                            </td>

                            {/* overdue */}
                            <td className="px-4 py-4 text-center">
                              <Pill
                                n={p.overdue}
                                cls="bg-rose-100 text-rose-700"
                              />
                            </td>

                            {/* chevron */}
                            <td className="px-4 py-4 text-right">
                              <ChevronRight
                                size={15}
                                className="inline text-gray-300 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all duration-150"
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {/* table footer summary */}
                  {plants.length > 0 && (
                    <tfoot>
                      <tr className="bg-gray-50/60 text-xs text-gray-400 border-t border-gray-100">
                        <td className="px-6 py-3 font-semibold text-gray-500">
                          {plants.length} plant{plants.length !== 1 ? "s" : ""}
                        </td>
                        <td colSpan={6} className="px-4 py-3 text-right pr-6">
                          Click a row to view plant details
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <ComplianceFormBuilder
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
      />
      <NewCategoryModal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
      />
      {deleteCategory && (
        <DeleteCategoryModal
          category={deleteCategory}
          onClose={() => setDeleteCategory(null)}
        />
      )}
    </div>
  );
};

// ─── Empty state ──────────────────────────────────────────────────────────────
const EmptyState = ({ icon, title, desc, compact = false }) => (
  <div
    className={`flex flex-col items-center justify-center text-center ${compact ? "py-10" : "py-16"
      } text-gray-400`}
  >
    <div className="mb-3 opacity-30">{icon}</div>
    <p className="font-semibold text-gray-500 text-sm">{title}</p>
    {desc && <p className="text-xs mt-1 max-w-xs">{desc}</p>}
  </div>
);

export default ComplianceDashboard;
