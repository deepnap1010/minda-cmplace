// Minda_backend/src/cng/shiftWindow.js
// When did the operator's current shift begin? Used to decide "has this operator
// already validated the machine this shift?" — the mandatory shift-start gate.
//
// The plant's own shift timings win. The constants below are only a fallback for
// a plant that has not configured any (and they are the timings the module
// shipped with, so behaviour is unchanged for anyone who never touches the
// setting).
//
// This used to be hard-coded outright, which was fine while shift times were
// fixed — but once an admin could set them, a plant running 06:00–14:00 broke the
// gate in the dangerous direction: the window was computed from 07:00, so it
// still covered the PREVIOUS shift, the operator counted as already validated,
// and the mandatory machine check was silently skipped. A gate that quietly does
// not fire is worse than no gate, because the checksheet still looks complete.
const FALLBACK_START_HOUR = { A: 7, B: 15, C: 23 };

// "HH:MM" -> minutes since midnight, or null when unusable.
const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
};

// The most recent datetime the given shift started, relative to `now`.
// `shifts` is the plant's [{ name, start, end }] when available.
// With no shift assigned at all it falls back to the start of today — a
// once-a-day gate, which is the safest reading of "we don't know the shift".
export const currentShiftStart = (shiftCode, now = new Date(), shifts = null) => {
  const configured = Array.isArray(shifts)
    ? shifts.find((s) => String(s?.name ?? "").trim() === String(shiftCode ?? "").trim())
    : null;

  const mins = configured ? toMinutes(configured.start) : null;
  const hour = mins != null ? Math.floor(mins / 60) : FALLBACK_START_HOUR[shiftCode];
  const minute = mins != null ? mins % 60 : 0;

  if (hour == null) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const start = new Date(now);
  start.setHours(hour, minute, 0, 0);
  // If this shift's start time is still in the future today, the ongoing cycle
  // began yesterday (e.g. the Evening shift that started at 23:00 last night).
  if (start > now) start.setDate(start.getDate() - 1);
  return start;
};

// Has the operator validated since their current shift began?
export const hasCheckedThisShift = (lastCheckAt, shiftCode, now = new Date(), shifts = null) => {
  if (!lastCheckAt) return false;
  return new Date(lastCheckAt) >= currentShiftStart(shiftCode, now, shifts);
};