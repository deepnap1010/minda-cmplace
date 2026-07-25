// =============================================================================
// Compliance module — shared constants.
// Self-contained: nothing here imports from outside src/compliance/ so the whole
// folder can be lifted into another project unchanged.
// =============================================================================

// Supported dynamic input types the admin can pick when building a field.
export const FIELD_TYPES = [
  "text",
  "textarea",
  "number",
  "date",
  "select",
  "multiselect",
  "checkbox",
  "email",
  "file",
];

// Derived record status values.
export const COMPLIANCE_STATUS = {
  COMPLIANT: "Compliant",
  DUE_SOON: "Due Soon",
  OVERDUE: "Overdue",
};

// Days before expiry a record flips to "Due Soon".
export const DEFAULT_LEAD_DAYS = 30;

// Field keys that persist to real columns on the `compliances` table. Anything
// NOT in this set is a custom field and is stored inside the custom_data JSON.
// Keeping expiry_date/category_id/etc. as real columns is what lets status
// derivation, filtering and the dashboard keep working while the rest of the
// form stays fully admin-configurable.
export const SYSTEM_FIELD_COLUMNS = [
  "serial_no",
  "compliance_name",
  "category_id",
  "sub_category",
  "frequency",
  "checklist",
  "authority",
  "issue_date",
  "expiry_date",
  "reprocess_timeline",
  "responsible_person",
  "department",
  "designation",
  "remark",
  "certificate_doc",
  "company_id",
  "plant_id",
  "template_id",
];

// The single file field supported by the dynamic form (multipart).
export const FILE_FIELD_KEY = "certificate_doc";

// Toggle field that controls whether the expiry date input is shown on the form.
// Unchecked => the certificate never expires => no expiry_date is captured, so
// deriveComplianceStatus() reports "Compliant" forever. Value lives in custom_data.
export const HAS_EXPIRY_FIELD_KEY = "has_expiry";

// Defaults for `file` fields (stored per-field in compliance_fields.config).
export const DEFAULT_FILE_ACCEPT = ["pdf", "jpg", "jpeg", "png"];
export const DEFAULT_MAX_FILE_MB = 10;

// How many days before expiry the plant head is alerted. Configurable per
// sub-category in Field Studio via the expiry field's config.alert_days_before.
export const ALERT_DAYS_CONFIG_KEY = "alert_days_before";
export const EXPIRY_FIELD_KEY = "expiry_date";

// Frequency choices offered by the default frequency dropdown.
export const FREQUENCY_OPTIONS = [
  "One Time",
  "Monthly",
  "Quarterly",
  "Half Yearly",
  "Yearly",
  "3 Years",
  "As per Amendment",
  "As per Certificate",
  "As Required",
];

// Default form definition, seeded into compliance_fields on first run. Mirrors
// the JPM Compliance Manual (Purpose, Authority, Documents, Frequency, Validity,
// Responsible Dept, Checklist). Admin can reorder / relabel / retype / toggle
// these and add their own; system fields (is_system) can be edited but not
// deleted because the app relies on their keys.
export const DEFAULT_FIELDS = [
  { field_key: "compliance_name", label: "Compliance Name", field_type: "text", is_required: true, is_important: true, is_system: true, sort_order: 1, placeholder: "e.g. Factory License" },
  { field_key: "category_id", label: "Category", field_type: "select", is_required: true, is_important: true, is_system: true, sort_order: 2, help_text: "Options come from the compliance categories master" },
  { field_key: "purpose", label: "Purpose", field_type: "textarea", is_required: false, is_important: false, is_system: false, sort_order: 3, placeholder: "Why this compliance is required" },
  { field_key: "authority", label: "Applicable Authority / Agency", field_type: "text", is_required: false, is_important: false, is_system: true, sort_order: 4, placeholder: "Govt body / issuing agency" },
  { field_key: "frequency", label: "Renewal Frequency", field_type: "select", is_required: false, is_important: true, is_system: true, sort_order: 5, options: FREQUENCY_OPTIONS.map((f) => ({ label: f, value: f })) },
  { field_key: "issue_date", label: "Issue Date", field_type: "date", is_required: false, is_important: false, is_system: true, sort_order: 6 },
  // Ties with issue_date on sort_order; createdAt breaks the tie so it renders
  // between Issue Date and Expiry. Controls whether Expiry shows on the form.
  { field_key: "has_expiry", label: "Does this compliance have an expiry date?", field_type: "checkbox", is_required: false, is_important: false, is_system: false, sort_order: 6, default_value: "true", help_text: "Uncheck for certificates that never expire" },
  { field_key: "expiry_date", label: "Expiry / Valid Upto", field_type: "date", is_required: false, is_important: true, is_system: true, sort_order: 7, config: { alert_days_before: DEFAULT_LEAD_DAYS } },
  { field_key: "reprocess_timeline", label: "Renewal Before", field_type: "text", is_required: false, is_important: false, is_system: true, sort_order: 8, default_value: "30 days", placeholder: "e.g. 60 days before expiry" },
  { field_key: "checklist", label: "Required Documents / Checklist", field_type: "textarea", is_required: false, is_important: false, is_system: true, sort_order: 9 },
  { field_key: "responsible_person", label: "Responsible Person", field_type: "text", is_required: false, is_important: false, is_system: true, sort_order: 10 },
  { field_key: "department", label: "Responsible Department", field_type: "text", is_required: false, is_important: false, is_system: true, sort_order: 11 },
  { field_key: "designation", label: "Designation", field_type: "text", is_required: false, is_important: false, is_system: true, sort_order: 12 },
  { field_key: "remark", label: "Remarks", field_type: "textarea", is_required: false, is_important: false, is_system: true, sort_order: 13 },
  { field_key: "certificate_doc", label: "Certificate / Document Copy", field_type: "file", is_required: true, is_important: false, is_system: true, sort_order: 14, config: { accept: DEFAULT_FILE_ACCEPT, max_size_mb: DEFAULT_MAX_FILE_MB } },
];
