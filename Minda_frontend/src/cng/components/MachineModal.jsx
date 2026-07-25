import { X, Cpu, Radio, TriangleAlert } from 'lucide-react'
import { useCngCylinders } from '../hooks/useCng'

const STAT = {
  run: { label: 'Running', pill: 'bg-emerald-50 text-emerald-600', dot: 'bg-emerald-500', hex: '#059669' },
  idle: { label: 'Idle', pill: 'bg-gray-100 text-gray-500', dot: 'bg-gray-400', hex: '#9ca3af' },
  err: { label: 'Error', pill: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500', hex: '#e11d48' },
}

export default function MachineModal({ machine: m, onClose, onOpenCylinder }) {
  const s = STAT[m.stat] || STAT.idle
  const { data } = useCngCylinders({ limit: 6 })
  const recent = data?.data || []

  // real telemetry the machine last reported (no simulation / no template)
  const readings = Object.entries(m.lastValues || {})
    .filter(([l]) => !String(l).startsWith('__'))
    .map(([l, raw]) => {
      if (Array.isArray(raw)) return [l, raw[0], raw[1] && raw[1] !== '-' ? raw[1] : '']
      if (raw && typeof raw === 'object') return [l, raw.value ?? '', raw.unit ?? '']
      return [l, raw, '']
    })

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div className="mt-10 w-full max-w-3xl rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-gray-600"><Cpu size={20} /></div>
          <div className="flex-1">
            <h3 className="text-[15px] font-semibold text-gray-900">{m.name}</h3>
            <p className="text-xs text-gray-400">{m.id} · {m.line} · used at {m.stage}</p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${s.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} /> {s.label}
          </span>
          <button onClick={onClose} className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200"><X size={16} /></button>
        </div>

        <div className="p-5">
          {m.stat === 'err' ? (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
              <TriangleAlert size={15} /> {m.err} — last defect on <span className="font-mono">{m.last}</span>
            </div>
          ) : (
            <div className="mb-4 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-600">
              <Radio size={14} /> Live readings — values update as the machine reports
            </div>
          )}

          {m.current ? (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" /> Now processing</span>
              <button onClick={() => onOpenCylinder?.(m.current)} className="ml-1 rounded-md bg-white px-2 py-0.5 font-mono text-[13px] font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50">{m.current}</button>
            </div>
          ) : (
            <div className="mb-4 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5 text-xs text-gray-400">No cylinder in process right now.</div>
          )}

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">Live readings</p>
              {readings.length ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {readings.map(([label, value, unit]) => (
                    <div key={label} className="rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5">
                      <div className="truncate text-[9.5px] font-medium uppercase tracking-wide text-gray-400" title={label}>{label}</div>
                      <div className="mt-0.5 font-mono text-[18px] font-bold tabular-nums text-gray-900">{value}<span className="ml-0.5 text-[10px] font-normal text-gray-400">{unit}</span></div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-gray-100 bg-gray-50 py-6 text-center text-[13px] text-gray-400">No readings reported yet.</p>
              )}
            </div>
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">Recent cylinders</p>
              <div className="overflow-hidden rounded-xl border border-gray-100">
                {recent.length ? recent.map((c) => {
                  const tone = c.status === 'pass' ? 'bg-emerald-50 text-emerald-600' : c.status === 'fail' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'
                  return (
                    <div key={c.id} onClick={() => onOpenCylinder?.(c.id)} className="flex cursor-pointer items-center justify-between border-b border-gray-50 px-3 py-2.5 last:border-0 hover:bg-gray-50">
                      <span className="font-mono text-[12px] text-gray-700">{c.id.split('-').pop()}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{c.status === 'pass' ? 'Pass' : c.status === 'fail' ? 'Fail' : 'Live'}</span>
                    </div>
                  )
                }) : <div className="px-3 py-4 text-center text-[12px] text-gray-400">No cylinders yet.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
