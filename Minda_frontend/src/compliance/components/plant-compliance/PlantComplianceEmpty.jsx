import { Layers, ShieldCheck } from "lucide-react";

const PlantComplianceEmpty = () => (
  <div className="bg-white rounded-2xl border border-gray-200 p-16 text-center shadow-sm">
    <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
      <Layers size={44} className="text-gray-300" aria-hidden="true" />
    </div>
    <p className="text-gray-800 font-semibold text-lg">No compliances assigned yet</p>
    <p className="text-gray-500 text-sm mt-2 max-w-sm mx-auto">
      An admin sets required categories under Plant Requirements. Check back later.
    </p>
    <div className="mt-8 flex items-center justify-center gap-2 text-sm text-gray-400">
      <ShieldCheck size={16} aria-hidden="true" />
      <span>Complete setup to see compliance tasks</span>
    </div>
  </div>
);

export default PlantComplianceEmpty;
