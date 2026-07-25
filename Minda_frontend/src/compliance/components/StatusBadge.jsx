import { STATUS_BADGE } from "../constants";

const StatusBadge = ({ status }) => (
  <span
    className={`inline-flex items-center justify-center px-3 py-1.5 rounded-full text-xs font-medium ${
      STATUS_BADGE[status] || "bg-gray-100 text-gray-600"
    }`}
  >
    {status || "—"}
  </span>
);

export default StatusBadge;
