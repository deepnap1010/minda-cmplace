import { AlertTriangle, RefreshCw } from "lucide-react";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const QueryError = ({ message = "Failed to load compliance data.", onRetry }) => (
  <div className="min-h-[60vh] flex items-center justify-center p-6">
    <div className="bg-white rounded-2xl border border-red-200 p-10 text-center max-w-md shadow-sm">
      <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-5">
        <AlertTriangle size={32} className="text-red-500" aria-hidden="true" />
      </div>
      <p className="text-gray-800 font-semibold text-lg">Something went wrong</p>
      <p className="text-gray-500 text-sm mt-2">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition ${focusRing}`}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  </div>
);

export default QueryError;
