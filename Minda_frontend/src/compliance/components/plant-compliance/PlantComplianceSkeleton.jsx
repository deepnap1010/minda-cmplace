import { Activity, Building2, Target } from "lucide-react";

const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse bg-gray-100 rounded-xl ${className}`} />
);

const PlantComplianceSkeleton = ({ mine = false, plantName }) => (
  <div className="p-4 sm:p-6 max-w-7xl mx-auto">
    <div className="flex items-start gap-4 mb-8">
      {!mine && <Skeleton className="w-10 h-10 shrink-0 rounded-lg" />}
      <div className="flex-1 min-w-0">
        <Skeleton className="h-6 w-32 mb-3 rounded-full" />
        <h1 className="text-2xl sm:text-[28px] font-bold text-gray-900 truncate tracking-tight">
          {plantName || <Skeleton className="h-8 w-48 inline-block" />}
        </h1>
        <div className="flex items-center gap-4 mt-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-8">
      <Skeleton className="h-28 rounded-2xl" />
      <Skeleton className="h-28 rounded-2xl" />
      <Skeleton className="h-28 rounded-2xl" />
      <Skeleton className="h-28 rounded-2xl" />
    </div>

    <div className="flex items-center justify-center py-12">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <div className="w-12 h-12 border-4 border-gray-100 border-t-indigo-500 rounded-full animate-spin" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Activity size={18} className="text-indigo-600" />
          </div>
        </div>
        <p className="text-gray-500 text-sm">Loading compliance data…</p>
      </div>
    </div>
  </div>
);

export const NoPlantAssigned = () => (
  <div className="min-h-[60vh] flex items-center justify-center p-6">
    <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center max-w-md shadow-sm">
      <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-5">
        <Building2 size={36} className="text-gray-300" aria-hidden="true" />
      </div>
      <p className="text-gray-800 font-semibold text-lg">No plant assigned</p>
      <p className="text-gray-500 text-sm mt-2 max-w-sm mx-auto">
        Ask an admin to set your plant in the system to view and manage compliance requirements.
      </p>
      <div className="mt-6 pt-6 border-t border-gray-100">
        <div className="flex items-center justify-center gap-2 text-sm text-gray-400">
          <Target size={14} aria-hidden="true" />
          <span>Contact your administrator</span>
        </div>
      </div>
    </div>
  </div>
);

export default PlantComplianceSkeleton;
