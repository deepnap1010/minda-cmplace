// =============================================================================
// SHIFT DEFINITIONS — single source of truth for the plant/employee shift UI.
//
//   A = Morning   07:00 – 15:00  (7 AM – 3 PM)
//   B = Day       15:00 – 23:00  (3 PM – 11 PM)
//   C = Evening   23:00 – 07:00  (11 PM – 7 AM)   ← wraps past midnight
//
// A plant declares how many shifts it runs (plant.shift_count = 1-3); an
// employee is then assigned one shift code (user.shift = "A" | "B" | "C").
// =============================================================================

export const SHIFTS = [
  { code: "A", name: "Morning", start: "07:00", end: "15:00", range: "7 AM – 3 PM" },
  { code: "B", name: "Day", start: "15:00", end: "23:00", range: "3 PM – 11 PM" },
  { code: "C", name: "Evening", start: "23:00", end: "07:00", range: "11 PM – 7 AM" },
];

export const SHIFT_BY_CODE = Object.fromEntries(SHIFTS.map((s) => [s.code, s]));

// The first `n` shifts a plant with shift_count = n runs.
export const shiftsForCount = (n) => SHIFTS.slice(0, Math.max(0, Math.min(3, Number(n) || 0)));

// e.g. shiftLabel("A") -> "Morning (7 AM – 3 PM)"
export const shiftLabel = (code) => {
  const s = SHIFT_BY_CODE[code];
  return s ? `${s.name} (${s.range})` : code || "—";
};

// "Morning 7 AM – 3 PM · Day 3 PM – 11 PM · Evening 11 PM – 7 AM"
export const SHIFT_TIMINGS_TEXT = SHIFTS.map((s) => `${s.name} ${s.range}`).join(" · ");
