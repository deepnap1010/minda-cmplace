import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileText, ImageIcon, Plus, X, Eye, RefreshCw, Trash2 } from "lucide-react";
import { FILE_FIELD_KEY, DEFAULT_FILE_ACCEPT, DEFAULT_MAX_FILE_MB } from "../constants";

const isImageName = (name = "") => /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);
const isImageUrl = (url = "") => /\.(png|jpe?g|gif|webp|bmp|svg)(\?|#|$)/i.test(url);
const fileNameFromUrl = (url = "") => {
  try { return decodeURIComponent(url.split("/").pop().split("?")[0]) || "document"; }
  catch { return "document"; }
};

/* Multi-file input honouring the field's rules (accepted types + max size).
   In edit/renew mode each already-stored document can be individually replaced
   or deleted, and new files are added alongside (not wiped). `existingFiles` is
   the CONTROLLED "kept" list owned by the parent; `onRemoveExisting(url)` drops
   one from it. Invalid picks are rejected with a warning. */
const FileField = ({ field, disabled, existingFileUrl, existingFiles, onRemoveExisting, onChange }) => {
  const cfg = field.config || {};
  const accept = Array.isArray(cfg.accept) && cfg.accept.length ? cfg.accept : DEFAULT_FILE_ACCEPT;
  const maxMb = Number(cfg.max_size_mb) > 0 ? Number(cfg.max_size_mb) : DEFAULT_MAX_FILE_MB;
  const key = field.field_key || FILE_FIELD_KEY;

  const [items, setItems] = useState([]); // [{ file, url }] — new uploads
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const replaceTarget = useRef(null); // existing url currently being replaced

  const typesLabel = accept.map((a) => a.toUpperCase()).join(", ");
  const acceptAttr = accept.map((a) => `.${a}`).join(",");

  // Already-stored documents the user is keeping (controlled by the parent).
  const stored =
    Array.isArray(existingFiles)
      ? existingFiles
      : existingFileUrl
        ? [existingFileUrl]
        : [];

  // Revoke object URLs on unmount so previews don't leak memory.
  useEffect(() => () => items.forEach((it) => URL.revokeObjectURL(it.url)), [items]);

  const emit = (list) => onChange(key, list.map((it) => it.file), true);

  const validateFiles = (fileList) => {
    const accepted = [];
    let rejected = "";
    for (const file of Array.from(fileList || [])) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!accept.includes(ext)) { rejected = `“.${ext}” isn’t allowed. Accepted types: ${typesLabel}.`; continue; }
      const sizeMb = file.size / 1024 / 1024;
      if (sizeMb > maxMb) { rejected = `“${file.name}” is ${sizeMb.toFixed(1)}MB — maximum allowed is ${maxMb}MB.`; continue; }
      accepted.push({ file, url: URL.createObjectURL(file) });
    }
    return { accepted, rejected };
  };

  const addFiles = (fileList) => {
    setError("");
    const { accepted, rejected } = validateFiles(fileList);
    if (rejected) setError(rejected);
    if (accepted.length) {
      const next = [...items, ...accepted];
      setItems(next);
      emit(next);
    }
  };

  const removeAt = (idx) => {
    const it = items[idx];
    if (it) URL.revokeObjectURL(it.url);
    const next = items.filter((_, i) => i !== idx);
    setItems(next);
    emit(next);
  };

  const pick = (e) => {
    const target = replaceTarget.current;
    replaceTarget.current = null;
    setError("");
    const { accepted, rejected } = validateFiles(e.target.files);
    if (rejected) setError(rejected);
    if (accepted.length) {
      const next = [...items, ...accepted];
      setItems(next);
      emit(next);
      // "Replace": drop the existing doc we were swapping out.
      if (target) onRemoveExisting?.(target);
    }
    e.target.value = "";
  };

  const openPicker = (target = null) => {
    replaceTarget.current = target;
    inputRef.current?.click();
  };

  // View-only (disabled): just list the stored documents.
  if (disabled) {
    return stored.length ? (
      <div className="mt-1 flex flex-col gap-1">
        {stored.map((url, i) => (
          <a key={i} href={url} target="_blank" rel="noreferrer" className="text-blue-600 text-sm underline truncate">
            {fileNameFromUrl(url)}
          </a>
        ))}
      </div>
    ) : <span className="text-sm text-gray-400">—</span>;
  }

  return (
    <div className="mt-1">
      {/* already-stored documents (edit mode) — each replaceable / deletable */}
      {stored.length > 0 && (
        <div className="mb-2">
          <p className="text-[11px] font-semibold text-gray-500 mb-1.5">
            Current document{stored.length > 1 ? "s" : ""} ({stored.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {stored.map((url) => (
              <div key={url} className="rounded-lg border border-gray-200 bg-white overflow-hidden shadow-sm">
                <a href={url} target="_blank" rel="noreferrer" className="block" aria-label={`Open ${fileNameFromUrl(url)}`}>
                  {isImageUrl(url) ? (
                    <img src={url} alt={fileNameFromUrl(url)} className="h-20 w-full object-cover" />
                  ) : (
                    <div className="flex h-20 w-full flex-col items-center justify-center bg-red-50 text-red-500">
                      <FileText size={22} />
                      <span className="mt-1 text-[10px] font-bold uppercase">
                        {(fileNameFromUrl(url).split(".").pop() || "file").slice(0, 4)}
                      </span>
                    </div>
                  )}
                </a>
                <p className="px-2 pt-1.5 truncate text-[11px] text-gray-600" title={fileNameFromUrl(url)}>
                  {fileNameFromUrl(url)}
                </p>
                <div className="flex items-center gap-1 px-1.5 pb-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openPicker(url)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition"
                    title="Replace this document"
                  >
                    <RefreshCw size={11} /> Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveExisting?.(url)}
                    className="inline-flex items-center justify-center rounded-md bg-red-50 px-2 py-1 text-red-600 hover:bg-red-100 transition"
                    aria-label={`Delete ${fileNameFromUrl(url)}`}
                    title="Delete this document"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* newly-picked file previews */}
      {items.length > 0 && (
        <div className="mb-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {items.map((it, i) => (
            <div key={i} className="group relative rounded-lg border border-gray-200 bg-white p-2 shadow-sm">
              <button
                type="button"
                onClick={() => removeAt(i)}
                aria-label={`Remove ${it.file.name}`}
                className="absolute -right-1.5 -top-1.5 z-10 grid size-5 place-items-center rounded-full bg-red-500 text-white shadow hover:bg-red-600"
              >
                <X size={12} />
              </button>
              <a href={it.url} target="_blank" rel="noreferrer" className="block">
                {isImageName(it.file.name) ? (
                  <img src={it.url} alt={it.file.name} className="h-20 w-full rounded object-cover" />
                ) : (
                  <div className="flex h-20 w-full flex-col items-center justify-center rounded bg-red-50 text-red-500">
                    <FileText size={22} />
                    <span className="mt-1 text-[10px] font-semibold uppercase">
                      {(it.file.name.split(".").pop() || "file").slice(0, 4)}
                    </span>
                  </div>
                )}
              </a>
              <p className="mt-1 truncate text-[11px] text-gray-600" title={it.file.name}>{it.file.name}</p>
              <p className="text-[10px] text-gray-400">{(it.file.size / 1024 / 1024).toFixed(1)}MB</p>
            </div>
          ))}
        </div>
      )}

      {/* add control + hidden input */}
      <input ref={inputRef} type="file" accept={acceptAttr} multiple onChange={pick} className="hidden" />
      <button
        type="button"
        onClick={() => openPicker()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-blue-300 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:border-blue-400 hover:bg-blue-100 transition"
      >
        <Plus size={15} />
        {items.length > 0 || stored.length > 0 ? "Add more files" : "Add files"}
      </button>

      <p className="text-[11px] text-gray-400 mt-1.5">
        Accepted: <span className="font-medium text-gray-500">{typesLabel}</span> · max{" "}
        <span className="font-medium text-gray-500">{maxMb}MB</span> each · multiple files allowed
      </p>
      {error && (
        <p className="text-xs text-red-600 mt-1.5 flex items-start gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
    </div>
  );
};

const baseCls =
  "w-full border border-gray-200 rounded-lg px-3 py-2 mt-1 disabled:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-blue-300";

// Renders ONE input based on its admin-defined `field` definition.
// `categories` feeds the special system "category_id" dropdown.
const FieldInput = ({ field, value, onChange, disabled, categories = [], existingFileUrl, existingFiles, onRemoveExisting }) => {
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
      return <FileField field={field} disabled={disabled} existingFileUrl={existingFileUrl} existingFiles={existingFiles} onRemoveExisting={onRemoveExisting} onChange={onChange} />;

    default:
      return <input type="text" className={baseCls} placeholder={ph} value={value ?? ""} disabled={disabled} onChange={(e) => set(e.target.value)} />;
  }
};

export default FieldInput;
