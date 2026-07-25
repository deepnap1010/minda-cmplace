// Alert bands — mirror of the backend pipeMetrics thresholds. IHF + SPG Chuck
// only; gas / pressure / O2 have no defined limits so they never alert.
// Every reading is evaluated (idle out-of-band values flag too), matching the
// backend has_alert rule.
export const ALERT_BANDS = [
  { match: /ihf/i, min: 1000, max: 1200, label: "IHF" },
  { match: /spg/i, min: 900, max: 1000, label: "SPG Chuck" },
]

// Returns { level: 'low'|'high', message, min, max } if `value` for this sensor
// is out of band, else null (in-band, or a sensor with no band).
export function alertFor(label, value) {
  const n = typeof value === "number" ? value : parseFloat(value)
  if (!Number.isFinite(n)) return null
  for (const b of ALERT_BANDS) {
    if (b.match.test(String(label))) {
      if (n < b.min) return { level: "low", message: `${b.label} ${n} is below ${b.min}`, min: b.min, max: b.max }
      if (n > b.max) return { level: "high", message: `${b.label} ${n} is above ${b.max}`, min: b.min, max: b.max }
      return null
    }
  }
  return null
}
