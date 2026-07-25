import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { FILE_FIELD_KEY, DEFAULT_FILE_ACCEPT, DEFAULT_MAX_FILE_MB } from "../constants";

/* File input honouring the field's own rules (accepted types + max size).
   Rejects an invalid pick and shows a warning instead of attaching it. */
const FileField = ({ field, disabled, existingFileUrl, onChange }) => {
  const cfg = field.config || {};
  const accept = Array.isArray(cfg.accept) && cfg.accept.length ? cfg.accept : DEFAULT_FILE_ACCEPT;
  const maxMb = Number(cfg.max_size_mb) > 0 ? Number(cfg.max_size_mb) : DEFAULT_MAX_FILE_MB;
  const key = field.field_key || FILE_FIELD_KEY;

  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");

  const typesLabel = accept.map((a) => a.toUpperCase()).join(", ");
  const acceptAttr = accept.map((a) => `.${a}`).join(",");

  const pick = (e) => {
    const file = e.target.files?.[0];
    setError("");
    setPicked("");
    if (!file) { onChange(key, null, true); return; }

    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (!accept.includes(ext)) {
      setError(`“.${ext}” isn’t allowed. Accepted types: ${typesLabel}.`);
      e.target.value = "";
      onChange(key, null, true);
      return;
    }
    const sizeMb = file.size / 1024 / 1024;
    if (sizeMb > maxMb) {
      setError(`File is ${sizeMb.toFixed(1)}MB — maximum allowed is ${maxMb}MB.`);
      e.target.value = "";
      onChange(key, null, true);
      return;
    }
    setPicked(`${file.name} (${sizeMb.toFixed(1)}MB)`);
    onChange(key, file, true);
  };

  return (
    <div>
      {existingFileUrl && (
        <a href={existingFileUrl} target="_blank" rel="noreferrer" className="block text-blue-600 text-sm underline mb-1 truncate">
          View current file
        </a>
      )}
      {!disabled && (
        <>
          <input
            type="file"
            accept={acceptAttr}
            onChange={pick}
            className={`mt-1 block w-full text-sm text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:cursor-pointer ${
              error ? "file:bg-red-50 file:text-red-600" : "file:bg-blue-50 file:text-blue-600"
            }`}
          />
          <p className="text-[11px] text-gray-400 mt-1">
            Accepted: <span className="font-medium text-gray-500">{typesLabel}</span> · max{" "}
            <span className="font-medium text-gray-500">{maxMb}MB</span>
          </p>
          {picked && (
            <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1">
              <CheckCircle2 size={12} /> {picked}
            </p>
          )}
          {error && (
            <p className="text-xs text-red-600 mt-1.5 flex items-start gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
        </>
      )}
    </div>
  );
};

const baseCls =
  "w-full border border-gray-200 rounded-lg px-3 py-2 mt-1 disabled:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-300";

// Renders ONE input based on its admin-defined `field` definition.
// `categories` feeds the special system "category_id" dropdown.
const FieldInput = ({ field, value, onChange, disabled, categories = [], existingFileUrl }) => {
  const { field_key, field_type, placeholder, default_value } = field;
  const set = (v) => onChange(field_key, v);

  // Show a configured default as guidance text (placeholder) instead of a
  // pre-filled value. An explicit placeholder always wins.
  const ph =
    placeholder ||
    (default_value !== undefined && default_value !== null && default_value !== ""
      ? String(default_value)
      : undefined);

  // The category selector pulls its options from the categories master.
  const isCategory = field_key === "category_id";
  const selectOptions = isCategory
    ? categories.map((c) => ({ value: c._id, label: `${c.code ? c.code + ". " : ""}${c.name}` }))
    : Array.isArray(field.options)
    ? field.options
    : [];

  switch (field_type) {
    case "textarea":
      return (
        <textarea rows={2} className={baseCls} placeholder={ph} value={value ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)} />
      );

    case "number":
      return <input type="number" className={baseCls} placeholder={ph} value={value ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)} />;

    case "date":
      return <input type="date" className={baseCls} value={value ? String(value).slice(0, 10) : ""} disabled={disabled} onChange={(e) => set(e.target.value)} />;

    case "email":
      return <input type="email" className={baseCls} placeholder={ph} value={value ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)} />;

    case "select":
      return (
        <select className={baseCls} value={value ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)}>
          <option value="">Select {field.label.toLowerCase()}</option>
          {selectOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
          {/* keep an unlisted saved value visible */}
          {value && !selectOptions.some((o) => String(o.value) === String(value)) && !isCategory && (
            <option value={value}>{String(value)}</option>
          )}
        </select>
      );

    case "multiselect": {
      const arr = Array.isArray(value) ? value : value ? String(value).split(",").map((s) => s.trim()) : [];
      const toggle = (val) => {
        if (disabled) return;
        set(arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);
      };
      return (
        <div className="mt-1 flex flex-wrap gap-2">
          {selectOptions.map((o) => (
            <button
              type="button"
              key={o.value}
              onClick={() => toggle(o.value)}
              disabled={disabled}
              className={`px-3 py-1 rounded-full text-sm border ${
                arr.includes(o.value) ? "bg-blue-500 text-white border-blue-500" : "bg-white text-gray-600 border-gray-300"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    }

    case "checkbox":
      return (
        <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={value === true || value === "true"} disabled={disabled} onChange={(e) => set(e.target.checked)} />
          Yes
        </label>
      );

    case "file":
      return <FileField field={field} disabled={disabled} existingFileUrl={existingFileUrl} onChange={onChange} />;

    default:
      return <input type="text" className={baseCls} placeholder={ph} value={value ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)} />;
  }
};

export default FieldInput;
