import { useState } from "react";
import FieldInput from "./FieldInput";
import { FILE_FIELD_KEY, HAS_EXPIRY_FIELD_KEY } from "../constants";

const isTrue = (v) => v === true || v === "true";

// Free-text inputs surface their default_value as a PLACEHOLDER (see FieldInput)
// rather than a pre-filled value, so the box starts empty. Only non-text
// controls (checkbox/select/multiselect) actually adopt their default on init.
const TEXTUAL_TYPES = new Set(["text", "textarea", "number", "email", "date"]);

// The wizard already shows these as headings — never render them as inputs.
// Their values are inherited from the sub-category definition server-side.
const HEADING_KEYS = ["compliance_name", "category_id"];
// Descriptive fields rendered as read-only text (and hidden when empty).
const READONLY_TEXT_KEYS = ["purpose"];

// Renders the whole admin-configured form and produces a multipart FormData.
// `fields` come from /form-config, `categories` feed the category dropdown,
// `hiddenValues` (e.g. { plant_id, company_id }) are appended but not shown.
const DynamicComplianceForm = ({
  fields = [],
  categories = [],
  initialValues = {},
  hiddenValues = {},
  existingRecord = null,
  disabled = false,
  submitting = false,
  submitLabel = "Save",
  onSubmit,
}) => {
  // Seed from the record/prefill, then apply each field's default_value for
  // anything still unset (e.g. the has-expiry toggle defaults to "yes").
  const [values, setValues] = useState(() => {
    const v = { ...initialValues };
    for (const f of fields) {
      const unset = v[f.field_key] === undefined || v[f.field_key] === null || v[f.field_key] === "";
      const hasDefault = f.default_value !== undefined && f.default_value !== null && f.default_value !== "";
      // Text-like fields don't pre-fill — their default becomes a placeholder.
      if (unset && hasDefault && !TEXTUAL_TYPES.has(f.field_type)) {
        v[f.field_key] = f.field_type === "checkbox" ? isTrue(f.default_value) : f.default_value;
      }
    }
    return v;
  });
  const [files, setFiles] = useState({}); // field_key -> File
  const [errors, setErrors] = useState({});

  // "Does this compliance have an expiry date?" gates the expiry input. When the
  // sub-category has no such toggle, expiry always shows (previous behaviour).
  const hasExpiryToggle = fields.some((f) => f.field_key === HAS_EXPIRY_FIELD_KEY);
  const expiryShown = !hasExpiryToggle || isTrue(values[HAS_EXPIRY_FIELD_KEY]);

  const isEmpty = (v) => v === undefined || v === null || v === "";
  const isReadonlyText = (f) => READONLY_TEXT_KEYS.includes(f.field_key);
  const isHidden = (f) =>
    (f.field_key === "expiry_date" && !expiryShown) ||
    HEADING_KEYS.includes(f.field_key) ||                       // shown as a heading instead
    (isReadonlyText(f) && isEmpty(values[f.field_key]));        // no value -> don't show at all

  const handleChange = (key, val, isFile = false) => {
    if (isFile) {
      setFiles((f) => ({ ...f, [key]: val }));
    } else {
      setValues((v) => ({ ...v, [key]: val }));
    }
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    for (const f of fields) {
      if (!f.is_required || isHidden(f)) continue; // hidden fields aren't required
      if (f.field_type === "file") {
        // required file is satisfied by a new upload OR an already-stored file
        const has = files[f.field_key] || existingRecord?.[f.field_key];
        if (!has) next[f.field_key] = `${f.label} is required`;
      } else {
        const v = values[f.field_key];
        const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
        if (empty) next[f.field_key] = `${f.label} is required`;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (disabled) return;
    if (!validate()) return;

    const fd = new FormData();
    // scalar / custom values
    for (const f of fields) {
      if (f.field_type === "file") continue;
      if (isHidden(f) || isReadonlyText(f)) continue; // read-only text isn't re-submitted
      let v = values[f.field_key];
      if (v === undefined || v === null || v === "") continue;
      if (Array.isArray(v)) v = v.join(", ");
      if (typeof v === "boolean") v = v ? "true" : "false";
      fd.append(f.field_key, v);
    }
    // Non-expirable: explicitly clear any previously saved expiry date so the
    // record is treated as "never expires" rather than keeping a stale date.
    if (hasExpiryToggle && !expiryShown) fd.append("expiry_date", "");
    // files (only certificate_doc is persisted server-side today)
    Object.entries(files).forEach(([key, file]) => {
      if (file) fd.append(key === FILE_FIELD_KEY ? FILE_FIELD_KEY : key, file);
    });
    // hidden context
    Object.entries(hiddenValues).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") fd.append(k, v);
    });

    onSubmit(fd);
  };

  const sorted = [...fields]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .filter((f) => !isHidden(f));

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      {sorted.map((f) =>
        isReadonlyText(f) ? (
          /* descriptive text (e.g. Purpose) — read-only context, not an input */
          <div key={f._id || f.field_key} className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">{f.label}</p>
            <p className="text-sm text-slate-700 mt-1 whitespace-pre-line">{String(values[f.field_key])}</p>
          </div>
        ) : (
          <div key={f._id || f.field_key}>
            <label className="text-sm text-gray-700 font-medium flex items-center gap-2">
              {f.label}
              {f.is_required && <span className="text-red-500">*</span>}
              {f.is_important && <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">key</span>}
            </label>
            {f.help_text && <p className="text-xs text-gray-400">{f.help_text}</p>}
            <FieldInput
              field={f}
              value={values[f.field_key]}
              onChange={handleChange}
              disabled={disabled}
              categories={categories}
              existingFileUrl={existingRecord?.[f.field_key]}
            />
            {errors[f.field_key] && <p className="text-red-500 text-sm mt-1">{errors[f.field_key]}</p>}
          </div>
        )
      )}

      {!disabled && (
        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 mt-2 disabled:opacity-60"
        >
          {submitting ? "Saving..." : submitLabel}
        </button>
      )}
    </form>
  );
};

export default DynamicComplianceForm;
