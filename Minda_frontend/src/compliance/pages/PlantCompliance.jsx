import { useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  AlertTriangle,
  Clock,
  Building2,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Target,
  Activity,
  Search,
  X,
} from "lucide-react";
import ComplianceReviewDrawer from "../components/ComplianceReviewDrawer";
import MultiStepComplianceModal from "../components/MultiStepComplianceModal";
import RadialProgress from "../components/plant-compliance/RadialProgress";
import MetricTile from "../components/plant-compliance/MetricTile";
import CategoryCard from "../components/plant-compliance/CategoryCard";
import PlantComplianceSkeleton from "../components/plant-compliance/PlantComplianceSkeleton";
import PlantPickerGrid from "../components/plant-compliance/PlantPickerGrid";
import PlantComplianceEmpty from "../components/plant-compliance/PlantComplianceEmpty";
import QueryError from "../components/plant-compliance/QueryError";
import NearExpiryBanner from "../components/plant-compliance/NearExpiryBanner";
import { usePlantAssigned, usePlantNearExpiry, useMyPlantCompliance } from "../hooks/usePlantCompliance";
import { useComplianceMasters } from "../hooks/useComplianceMasters";
import { useLogin } from "../../hooks/useLogin";
import { isComplianceAdmin } from "../../utils/auth";
import { COMPLIANCE_STATUS } from "../constants";
import {
  derivePlantComplianceData,
  filterGroups,
  isPlantComplianceError,
  isPlantComplianceLoading,
  refetchPlantCompliance,
} from "../utils/complianceStats";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

/* ─────────────────────────────────────────────────────────────────────────────
   PlantCompliance
   mine=false → admin viewing /compliance/plant/:plantId
   mine=true  → compliance-role user viewing their own plant
───────────────────────────────────────────────────────────────────────────── */
const PlantCompliance = ({ mine = false }) => {
  const params = useParams();
  const my = useMyPlantCompliance();
  const { plants } = useComplianceMasters();
  const { logedinUser } = useLogin();
  const categoriesRef = useRef(null);

  // Compliance admins (and super admins) can edit the admin-only fields
  // (frequency, renewal-before, has-expiry) anywhere — only a plain plant head
  // viewing their own plant is restricted.
  const restrictedPlantHead = mine && !isComplianceAdmin(logedinUser?.data);

  const plantId = mine ? my.data?.plant_id : params.plantId;
  const plantName = mine
    ? my.data?.plant_name
    : plants.find((p) => p._id === params.plantId)?.plant_name;

  const assignedQuery = usePlantAssigned(mine ? null : plantId);
  const nearQuery = usePlantNearExpiry(mine ? null : plantId);

  const assigned = mine ? (my.data?.assigned ?? []) : (assignedQuery.data ?? []);
  const nearExpiry = mine ? (my.data?.nearExpiry ?? []) : (nearQuery.data ?? []);

  const [modal, setModal] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [statusFilter, setStatusFilter] = useState(null);
  const [search, setSearch] = useState("");

  const { groupList, stats, assignedByTemplateId } = useMemo(
    () => derivePlantComplianceData(assigned),
    [assigned],
  );

  const filteredGroups = useMemo(
    () => filterGroups(groupList, { statusFilter, search }),
    [groupList, statusFilter, search],
  );

  const isLoading = isPlantComplianceLoading(mine, my, assignedQuery, nearQuery);
  const isError = isPlantComplianceError(mine, my, assignedQuery, nearQuery);
  const isRefetching =
    mine ? my.isFetching && !my.isLoading : (assignedQuery.isFetching || nearQuery.isFetching) && !isLoading;

  const handleRefetch = () => refetchPlantCompliance(mine, my, assignedQuery, nearQuery);

  const toggleStatusFilter = (status) => {
    setStatusFilter((prev) => {
      const next = prev === status ? null : status;
      if (next) {
        requestAnimationFrame(() => {
          categoriesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      return next;
    });
  };

  if (isLoading) {
    return <PlantComplianceSkeleton mine={mine} plantName={plantName} />;
  }

  // Super admin (or any user without a single assigned plant) opening
  // "My Plant Compliance" picks a plant from the full list instead of a dead end.
  if (mine && !plantId) {
    return <PlantPickerGrid />;
  }

  if (isError) {
    return <QueryError onRetry={handleRefetch} />;
  }

  const {
    total: totalCount,
    filled: filledCount,
    overdue: overdueCount,
    dueSoon: dueSoonCount,
    compliant: compliantCount,
    healthPct,
  } = stats;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      {/* ══ Page header ══ */}
      <div className="flex items-start gap-4 mb-8">
        {!mine && (
          <Link
            to="/compliance"
            aria-label="Back to compliance dashboard"
            className={`mt-1 p-2.5 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-gray-300 text-gray-500 hover:text-gray-900 transition-all duration-200 group shrink-0 ${focusRing}`}
          >
            <ArrowLeft size={18} className="group-hover:-translate-x-0.5 transition-transform" aria-hidden="true" />
          </Link>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-full">
              <Building2 size={12} aria-hidden="true" />
              Plant Compliance
            </span>
            {healthPct >= 80 && totalCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-medium rounded-full">
                <TrendingUp size={12} aria-hidden="true" />
                Healthy
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-gray-900 truncate tracking-tight">
            {plantName || "Plant"}
          </h1>
          <div className="flex items-center gap-4 mt-2 text-sm text-gray-500 flex-wrap">
            <span className="flex items-center gap-1.5">
              <Target size={14} aria-hidden="true" />
              {totalCount} required compliances
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-500" aria-hidden="true" />
              {filledCount} filled
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRefetch}
          disabled={isRefetching}
          aria-label="Refresh compliance data"
          className={`mt-1 p-2.5 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-gray-300 text-gray-500 hover:text-gray-900 transition-all duration-200 shrink-0 disabled:opacity-50 ${focusRing}`}
        >
          <RefreshCw size={18} className={isRefetching ? "animate-spin" : ""} aria-hidden="true" />
        </button>
      </div>

      {/* ══ Stats bar ══ */}
      {totalCount > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-8">
          <div className="relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 flex items-center gap-4">
            <div className="pointer-events-none absolute -top-12 -right-10 w-40 h-40 bg-indigo-500/15 rounded-full blur-3xl" />
            <RadialProgress value={healthPct}>
              <span className="text-[22px] font-bold leading-none">{healthPct}%</span>
              <span className="text-[10px] text-slate-400 mt-0.5 tracking-wide">health</span>
            </RadialProgress>
            <div className="relative min-w-0">
              <p className="text-slate-400 text-xs font-medium flex items-center gap-1.5">
                <Activity size={13} className="text-indigo-400" aria-hidden="true" /> Overall Health
              </p>
              <p className="text-2xl font-bold mt-1.5 leading-none">
                {filledCount}
                <span className="text-slate-500 text-base font-medium"> / {totalCount}</span>
              </p>
              <p className="text-slate-400 text-xs mt-1.5">compliances filled</p>
            </div>
          </div>

          <MetricTile
            icon={<CheckCircle2 size={18} aria-hidden="true" />}
            label="Compliant"
            value={compliantCount}
            tone="emerald"
            hint="Fully compliant"
            filterKey={COMPLIANCE_STATUS.COMPLIANT}
            isActive={statusFilter === COMPLIANCE_STATUS.COMPLIANT}
            onClick={() => toggleStatusFilter(COMPLIANCE_STATUS.COMPLIANT)}
          />
          <MetricTile
            icon={<Clock size={18} aria-hidden="true" />}
            label="Due Soon"
            value={dueSoonCount}
            tone="amber"
            hint="Needs attention"
            filterKey={COMPLIANCE_STATUS.DUE_SOON}
            isActive={statusFilter === COMPLIANCE_STATUS.DUE_SOON}
            onClick={() => toggleStatusFilter(COMPLIANCE_STATUS.DUE_SOON)}
          />
          <MetricTile
            icon={<AlertTriangle size={18} aria-hidden="true" />}
            label="Overdue"
            value={overdueCount}
            tone="red"
            hint="Past deadline"
            filterKey={COMPLIANCE_STATUS.OVERDUE}
            isActive={statusFilter === COMPLIANCE_STATUS.OVERDUE}
            onClick={() => toggleStatusFilter(COMPLIANCE_STATUS.OVERDUE)}
          />
        </div>
      )}

      {/* ══ Near-expiry alert banner ══ */}
      <NearExpiryBanner
        nearExpiry={nearExpiry}
        assignedByTemplateId={assignedByTemplateId}
        onAction={setModal}
      />

      {/* ══ Empty / category grid ══ */}
      {assigned.length === 0 ? (
        <PlantComplianceEmpty />
      ) : (
        <div ref={categoriesRef}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wide">
                Compliance Categories
              </h2>
              <span className="text-xs text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                {filteredGroups.length}
                {filteredGroups.length !== groupList.length ? ` of ${groupList.length}` : ""} categories
              </span>
              {statusFilter && (
                <button
                  type="button"
                  onClick={() => setStatusFilter(null)}
                  className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 transition ${focusRing}`}
                >
                  {statusFilter}
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>
            {groupList.length > 3 && (
              <div className="relative max-w-xs w-full">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search categories…"
                  aria-label="Search compliance categories"
                  className={`w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-gray-200 bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 ${focusRing}`}
                />
              </div>
            )}
          </div>

          {filteredGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
              <ShieldCheck size={36} className="text-gray-300 mx-auto mb-4" aria-hidden="true" />
              <p className="text-gray-800 font-medium">No categories match your filters</p>
              <p className="text-gray-500 text-sm mt-1">Try clearing the status filter or search term.</p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter(null);
                  setSearch("");
                }}
                className={`mt-4 text-sm font-medium text-blue-600 hover:text-blue-800 ${focusRing}`}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredGroups.map((g) => (
                <CategoryCard
                  key={g.code || g.name}
                  group={g}
                  statusFilter={statusFilter}
                  onOpen={() =>
                    setModal({ items: g.items, groupName: g.name, groupCode: g.code })
                  }
                  onOpenItem={(it) => setDetailItem(it)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {modal && (
        <MultiStepComplianceModal
          open
          plantId={plantId}
          items={modal.items}
          groupName={modal.groupName}
          groupCode={modal.groupCode}
          isPlantHead={restrictedPlantHead}
          onClose={() => setModal(null)}
        />
      )}

      <ComplianceReviewDrawer
        open={!!detailItem}
        item={detailItem}
        plantName={plantName}
        onClose={() => setDetailItem(null)}
        onEdit={(it) => {
          setDetailItem(null);
          setModal({
            items: [it],
            groupName: it.category_name || it.compliance_name,
            groupCode: it.category_code,
          });
        }}
      />
    </div>
  );
};

export default PlantCompliance;
