// Minda_frontend/src/cng/lib/format.js
export function fmt(v) {
  if (typeof v !== 'number' || Number.isNaN(v)) return v
  return Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100
}

export function pad2(n) {
  return String(n).padStart(2, '0')
}

// "now" / "12m" / "3h" / "2d" since an ISO timestamp. For durations that should
// read at a glance — how long a pipe has been parked, for instance — rather than
// as a wall-clock time the operator has to subtract in their head.
// Computed at render, so it refreshes when its query does, not on a ticker.
export function ago(iso) {
  if (!iso) return ''
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 60_000) return 'now'
  const mins = Math.floor(ms / 60_000)
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}


