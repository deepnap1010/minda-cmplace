// Compliance module — shared front-end constants. Self-contained: the only
// outside import anywhere in this folder is the host axios config (see api.js).

export const FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "textarea", label: "Text area" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown (single)" },
  { value: "multiselect", label: "Dropdown (multiple)" },
  { value: "checkbox", label: "Checkbox (yes/no)" },
  { value: "email", label: "Email" },
  { value: "file", label: "File upload" },
];

export const STATUS_BADGE = {
  Compliant: "bg-green-100 text-green-700",
  "Due Soon": "bg-amber-100 text-amber-700",
  Overdue: "bg-red-100 text-red-700",
};

export const STATUS_OPTIONS = ["Compliant", "Due Soon", "Overdue"];

export const COMPLIANCE_STATUS = {
  COMPLIANT: "Compliant",
  DUE_SOON: "Due Soon",
  OVERDUE: "Overdue",
};

// field_key of the one file input the dynamic form supports.
export const FILE_FIELD_KEY = "certificate_doc";

// Toggle that controls whether the expiry date input is shown on the fill form.
// Unchecked = the certificate never expires (no expiry captured).
export const HAS_EXPIRY_FIELD_KEY = "has_expiry";

// Fallbacks when a `file` field has no per-field config saved.
export const DEFAULT_FILE_ACCEPT = ["pdf", "jpg", "jpeg", "png"];
export const DEFAULT_MAX_FILE_MB = 10;
export const FILE_TYPE_CHOICES = ["pdf", "jpg", "jpeg", "png"];

// Expiry alert window — how many days before expiry the plant head is notified.
// Stored per sub-category on the expiry field's config.alert_days_before.
export const EXPIRY_FIELD_KEY = "expiry_date";
export const DEFAULT_ALERT_DAYS = 30;

export const formatDate = (d) => {
  if (!d) return "—";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
