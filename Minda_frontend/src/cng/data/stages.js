// Minda_frontend/src/cng/data/stages.js
//
// The CNG line — a LIVE CACHE, not a hardcoded list any more.
//
// The line lives in the DB (cng_stage) and is served by GET /cng/stages, so the
// plant admin can append stations as the real factory grows. This module keeps
// the last known line in memory as an `export let` LIVE BINDING, which is what
// lets the non-component helpers (lib/status.js) go on reading `STAGES[...]`
// synchronously without becoming hooks.
//
// HOW IT STAYS FRESH: useCngStages() (hooks/useCng.js) calls setStages() every
// time the query resolves. Any component that needs to RE-RENDER on a change must
// use that hook — mutating this cache does not notify React. Reading it from a
// helper called during render is fine, because the hook re-rendered you.
//
// IMPORTANT — never derive an eager module-scope constant from STAGES:
//   const N = TOTAL_STAGES            // ✗ frozen at import, before the fetch
//   const AUTO = STAGES.map(...)      // ✗ same
// Those evaluate once at import time, when this is still the seed. Derive inside
// the component (useMemo on the hook's data) or in a function that reads lazily.
//
// The seed below is the line as it shipped. It is only a fallback for the moment
// before the first fetch resolves — the server is the source of truth.
const SEED = [
  { n: "CNG Pipe Cutting", gate: false, type: "man", animation: "cut", icon: "scissors", fields: [], mc: null, mn: null },
  { n: "CNG Bottom Spinning", gate: false, type: "auto", animation: "spin", icon: "rotate-cw", fields: [], mc: null, mn: null },
  { n: "CNG Bottom Milling", gate: false, type: "man", animation: "mill", icon: "cog", fields: [], mc: null, mn: null },
  { n: "CNG Cyl. Sr. No. Marking", gate: false, type: "man", animation: "mark", icon: "tag", fields: [], mc: null, mn: null },
  { n: "CNG Neck Spinning", gate: false, type: "auto", animation: "neck", icon: "refresh-cw", fields: [], mc: null, mn: null },
];

export let STAGES = SEED;
export let TOTAL_STAGES = SEED.length;

// GET /cng/stages row -> the shape this module has always exposed.
export const toStageShape = (r) => ({
  no: r.stageNo,
  n: r.name,
  gate: !!r.gate,
  type: r.type === "auto" ? "auto" : "man",
  fields: Array.isArray(r.formFields) ? r.formFields : [],
  animation: r.animationKey || null,
  icon: r.iconKey || null,
  hasAnimation: !!r.hasAnimation,
  mc: null,
  mn: null,
});

// Called by useCngStages() on every successful fetch. Ignores an empty line: a
// blank response must not wipe the cache mid-shift (progressPct would divide by
// zero and every pipe would look finished).
export const setStages = (rows) => {
  if (!Array.isArray(rows) || rows.length === 0) return;
  STAGES = rows;
  TOTAL_STAGES = rows.length;
};

export const CUTTING_FORM = {
  // litre size — becomes the middle part of the Pipe ID; `prefix` keys the serial
  // (60→V, 55→TK, 65→C). Must stay in sync with PREFIX_BY_MODEL on the backend.
  models: [
    { value: "60", label: "60 L", prefix: "V" },
    { value: "55", label: "55 L", prefix: "TK" },
    { value: "65", label: "65 L", prefix: "C" },
  ],
  shifts: ["A", "B", "C"],
  lines: ["Line 1", "Line 2"],
  machines: ["Pipe Cutting 1"],
  materialSizes: [
    "316 X 6.5",
    "317 X 7.0",
    "356 X 7.3",
    "232 X 5.4",
    "267 X 6.0",
    "267 X 8.3",
  ],
  // triple-measurement rows (A/B/C)
  triples: [
    { key: "length", label: "Length", keys: ["lengthA", "lengthB", "lengthC"] },
    {
      key: "thickness",
      label: "Thickness",
      keys: ["thicknessA", "thicknessB", "thicknessC"],
    },
  ],
  // single-value measurement fields
  singles: [
    { key: "taper", label: "Taper", type: "number", placeholder: "1.35" },
    {
      key: "diameter",
      label: "Diameter",
      unit: "mm",
      type: "number",
      placeholder: "317.2",
    },
  ],
};