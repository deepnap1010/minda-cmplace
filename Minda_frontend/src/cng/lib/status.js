import { STAGES, TOTAL_STAGES } from '../data/stages'

// State of a given stage index for a cylinder: done | live | fail | pend
export function cylState(c, idx) {
  if (c.status === 'fail') {
    if (idx < c.failAt) return 'done'
    if (idx === c.failAt) return 'fail'
    return 'pend'
  }
  if (idx < c.done) return 'done'
  if (idx === c.done && c.status === 'live') return 'live'
  return 'pend'
}

export function clearedCount(c) {
  if (c.status === 'fail') return c.failAt
  if (c.status === 'pass') return TOTAL_STAGES
  return c.done
}

export function liveStageIdx(c) {
  if (c.status === 'live') return c.done
  if (c.status === 'fail') return c.failAt
  return null
}

export function progressPct(c) {
  return Math.round((clearedCount(c) / TOTAL_STAGES) * 100)
}

export function currentStageLabel(c) {
  if (c.status === 'pass') return 'Completed · stored'
  if (c.status === 'fail') return 'Rejected at ' + STAGES[c.failAt].n
  return STAGES[c.done]?.n || '—'
}

// Tailwind class sets per stage state — keeps the MINDA look consistent.
export const STATE = {
  done: { label: 'Completed', pill: 'bg-emerald-50 text-emerald-600', dot: 'bg-emerald-500', card: 'border-emerald-200 bg-emerald-50/50', node: 'border-emerald-500 bg-emerald-500', text: 'text-emerald-600' },
  live: { label: 'Processing', pill: 'bg-blue-50 text-blue-600', dot: 'bg-blue-500', card: 'border-blue-300 bg-blue-50/60 ring-1 ring-blue-200', node: 'border-blue-500 bg-blue-500', text: 'text-blue-600' },
  fail: { label: 'Rejected', pill: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500', card: 'border-rose-200 bg-rose-50/50', node: 'border-rose-500 bg-rose-500', text: 'text-rose-600' },
  pend: { label: 'Awaiting', pill: 'bg-gray-100 text-gray-500', dot: 'bg-gray-400', card: 'border-gray-200 bg-gray-50 opacity-70', node: 'border-gray-300 bg-gray-300', text: 'text-gray-500' },
}
