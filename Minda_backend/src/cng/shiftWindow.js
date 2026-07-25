// Shift windows — mirror of the frontend src/config/shifts.js.
//   A Morning 07:00–15:00 · B Day 15:00–23:00 · C Evening 23:00–07:00 (wraps)
const SHIFT_START_HOUR = { A: 7, B: 15, C: 23 };

// The most recent datetime the given shift started, relative to `now`. Used to
// decide "has this operator already validated the machine this shift?". With no
// shift assigned it falls back to the start of today (a once-a-day gate).
export const currentShiftStart = (shiftCode, now = new Date()) => {
  const h = SHIFT_START_HOUR[shiftCode];
  if (h == null) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const start = new Date(now);
  start.setHours(h, 0, 0, 0);
  // if this shift's start time is still in the future today, the ongoing cycle
  // began yesterday (e.g. the Evening shift that started at 23:00 last night).
  if (start > now) start.setDate(start.getDate() - 1);
  return start;
};

// Has the operator validated since their current shift began?
export const hasCheckedThisShift = (lastCheckAt, shiftCode, now = new Date()) => {
  if (!lastCheckAt) return false;
  return new Date(lastCheckAt) >= currentShiftStart(shiftCode, now);
};
