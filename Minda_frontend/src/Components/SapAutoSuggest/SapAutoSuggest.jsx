// ============================================================================
// FILE: Minda_frontend/src/Components/SapAutoSuggest/SapAutoSuggest.jsx  (NEW)
// ============================================================================
// Typeahead backed by the local SAP cache (/api/v1/sap-master/*). Opens on
// click/focus showing top records; filters live as the user types (300ms
// debounce). Works even when the VPN to SAP is down — the backend serves the
// last-synced MSSQL cache.
//
//   <SapAutoSuggest
//     source="SAP_EMPLOYEE" | "SAP_MATERIAL" | "SAP_PLANT"
//     value={formik.values[key]}
//     onChange={(value, row) => formik.setFieldValue(key, value)}
//     placeholder="Search employee..."
//     disabled={false}
//     plant="2001"          // optional — SAP_MATERIAL only
//   />
// ============================================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { axiosHandler } from "../../config/axiosconfig";

const SOURCE_META = {
  SAP_EMPLOYEE: { path: "/sap-master/employees", ph: "Search employee (name / code)..." },
  SAP_MATERIAL: { path: "/sap-master/materials", ph: "Search material (code / description)..." },
  SAP_PLANT: { path: "/sap-master/plants", ph: "Search plant (code / name)..." },
};

export const FILL_FROM_OPTIONS = [
  { value: "", label: "None (Manual)" },
  { value: "SAP_EMPLOYEE", label: "SAP Employee" },
  { value: "SAP_MATERIAL", label: "SAP Material" },
  { value: "SAP_PLANT", label: "SAP Plant" },
];

export const fillFromLabel = (v) =>
  FILL_FROM_OPTIONS.find((o) => o.value === v)?.label || null;

const SapAutoSuggest = ({
  source,
  value,
  onChange,
  placeholder,
  disabled = false,
  plant,
  className = "",
}) => {
  const meta = SOURCE_META[source];
  const [text, setText] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [options, setOptions] = useState([]);
  const [highlight, setHighlight] = useState(-1);
  const boxRef = useRef(null);
  const timerRef = useRef(null);
  const lastQueryRef = useRef(null);

  // keep local text in sync when parent value changes (edit/view modes)
  useEffect(() => {
    setText(value ?? "");
  }, [value]);

  // Operator switched plant -> the cached option list is for the old plant.
  useEffect(() => {
    setOptions([]);
    setNotice(null);
  }, [plant]);

  const fetchOptions = useMemo(
    () => async (q) => {
      if (!meta) return;
      lastQueryRef.current = q;
      setLoading(true);
      setError(null);
      setNotice(null);
      try {
        const params = { search: q || "", limit: 20 };
        if (source === "SAP_MATERIAL" && plant) params.plant = plant;
        const res = await axiosHandler.get(meta.path, { params });
        // ignore stale responses (fast typing)
        if (lastQueryRef.current !== q) return;
        setOptions(res?.data?.data || []);
        setNotice(res?.data?.notice || null);
        setHighlight(-1);
      } catch (e) {
        if (lastQueryRef.current !== q) return;
        setOptions([]);
        // Surface the real reason — an empty list and a broken endpoint look
        // identical to the user otherwise, which makes this impossible to debug.
        const status = e?.response?.status;
        if (status === 401) setError("Session expired — please log in again.");
        else if (status === 404) setError("SAP endpoint not found on this server (check VITE_BACKEND_URL).");
        else if (status) setError(`Server error ${status}. ${e?.response?.data?.message || ""}`.trim());
        else setError("Cannot reach the server. Is the backend running?");
      } finally {
        if (lastQueryRef.current === q) setLoading(false);
      }
    },
    [meta, source, plant]
  );

  const openAndLoad = (q) => {
    setOpen(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fetchOptions(q), 300);
  };

  // close on outside click
  useEffect(() => {
    const onDoc = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const pick = (opt) => {
    setText(opt.label);
    setOpen(false);
    onChange?.(opt.value, opt);
  };

  const onKeyDown = (e) => {
    if (!open || options.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      if (highlight >= 0) {
        e.preventDefault();
        pick(options[highlight]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  if (!meta) return null;

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <input
        type="text"
        value={text}
        disabled={disabled}
        placeholder={placeholder || meta.ph}
        className={`mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none ${
          disabled ? "bg-gray-100 cursor-not-allowed" : ""
        }`}
        onFocus={() => openAndLoad(text)}
        onClick={() => openAndLoad(text)}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          onChange?.(v, null); // free text allowed until a suggestion is picked
          openAndLoad(v);
        }}
        onKeyDown={onKeyDown}
        autoComplete="off"
      />
      {open && (
        <div className="absolute z-[9999] mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg scrollbar-custom">
          {loading && (
            <div className="px-3 py-2 text-xs text-gray-500">Searching SAP data...</div>
          )}
          {!loading && error && (
            <div className="px-3 py-2 text-xs font-medium text-rose-600">{error}</div>
          )}
          {!loading && !error && notice && (
            <div className="px-3 py-2 text-xs text-amber-700">{notice}</div>
          )}
          {!loading && !error && !notice && options.length === 0 && (
            <div className="px-3 py-2 text-xs text-gray-500">
              No SAP records found{text ? ` for "${text}"` : ""}.
            </div>
          )}
          {!loading &&
            !error &&
            options.map((opt, i) => (
              <button
                type="button"
                key={`${opt.value}-${opt.plant ?? ""}-${i}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(opt);
                }}
                className={`block w-full px-3 py-2 text-left text-sm hover:bg-blue-50 ${
                  i === highlight ? "bg-blue-50" : ""
                }`}
              >
                <span className="font-medium text-gray-800">{opt.label}</span>
                {source === "SAP_MATERIAL" && opt.plant && (
                  <span className="ml-2 text-[11px] text-gray-500">Plant {opt.plant}</span>
                )}
                {source === "SAP_EMPLOYEE" && opt.company_code && (
                  <span className="ml-2 text-[11px] text-gray-500">CC {opt.company_code}</span>
                )}
              </button>
            ))}
        </div>
      )}
    </div>
  );
};

export default SapAutoSuggest;