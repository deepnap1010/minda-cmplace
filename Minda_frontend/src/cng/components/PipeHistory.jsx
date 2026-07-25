import { useMemo, useState } from 'react'
import { History, Loader2, Cylinder, CalendarDays } from 'lucide-react'
import { useCngCylinders } from '../hooks/useCng'

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

// Turn a filter choice into an ISO {from, to} window over the cut date.
function computeRange(filter, pickDate) {
  const now = new Date()
  if (filter === 'date' && pickDate) {
    const from = startOfDay(new Date(`${pickDate}T00:00:00`))
    const to = new Date(from); to.setDate(to.getDate() + 1)
    return { from: from.toISOString(), to: to.toISOString(), label: pickDate }
  }
  if (filter === 'week') { const from = startOfDay(now); from.setDate(from.getDate() - 6); return { from: from.toISOString(), to: now.toISOString(), label: 'Last 7 days' } }
  if (filter === 'month') { const from = startOfDay(now); from.setDate(from.getDate() - 29); return { from: from.toISOString(), to: now.toISOString(), label: 'Last 30 days' } }
  const from = startOfDay(now); return { from: from.toISOString(), to: now.toISOString(), label: 'Today' }
}

const fmtDT = (ts) => (ts ? new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
const statusTone = (s) =>
  s === 'pass' ? { t: 'Accepted', c: 'bg-emerald-50 text-emerald-600', d: 'bg-emerald-500' }
    : s === 'fail' ? { t: 'Rejected', c: 'bg-rose-50 text-rose-600', d: 'bg-rose-500' }
      : { t: 'In process', c: 'bg-blue-50 text-blue-600', d: 'bg-blue-500' }

const TABS = [{ k: 'today', label: 'Today' }, { k: 'week', label: 'Week' }, { k: 'month', label: 'Month' }]

export default function PipeHistory() {
  const [filter, setFilter] = useState('today')
  const [pickDate, setPickDate] = useState('')
  const { from, to, label } = useMemo(() => computeRange(filter, pickDate), [filter, pickDate])
  const q = useCngCylinders({ from, to, limit: 100 })
  const pipes = q.data?.data || []

  return (
    <div className="mt-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <History size={16} className="text-blue-600" />
        <h2 className="text-sm font-semibold text-gray-800">Pipe history</h2>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">{label} · {pipes.length}</span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
            {TABS.map((t) => (
              <button key={t.k} onClick={() => { setFilter(t.k); setPickDate('') }}
                className={`rounded-md px-3 py-1 text-[12px] font-semibold transition ${filter === t.k ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                {t.label}
              </button>
            ))}
          </div>
          <label className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition ${filter === 'date' ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-500'}`}>
            <CalendarDays size={14} />
            <input type="date" value={pickDate} onChange={(e) => { setPickDate(e.target.value); setFilter(e.target.value ? 'date' : 'today') }}
              className="bg-transparent text-[12px] outline-none" />
          </label>
        </div>
      </div>

      {q.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-gray-400"><Loader2 size={16} className="animate-spin" /> Loading history…</div>
      ) : pipes.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-10 text-center text-sm text-gray-400">
          <Cylinder size={22} className="mx-auto mb-2 text-gray-300" /> No pipes cut in this period.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="min-w-full divide-y divide-gray-100 text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>{['Pipe ID', 'Model', 'Heat No', 'Status', 'Cut at'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {pipes.map((c) => {
                const tone = statusTone(c.status)
                return (
                  <tr key={c.id} className="hover:bg-blue-50/40">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-gray-800">{c.id}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-gray-600">{c.model ? `${c.model} L` : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-gray-500">{c.heat || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone.c}`}><span className={`h-1.5 w-1.5 rounded-full ${tone.d}`} />{tone.t}</span></td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-gray-500">{fmtDT(c.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
