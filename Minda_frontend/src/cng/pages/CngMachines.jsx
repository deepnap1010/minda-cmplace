import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RefreshCw, Loader2, TriangleAlert, Clock, ArrowRight, Cylinder,
  Scissors, RotateCw, Cog, Tag, RefreshCw as Refresh2, Flame, Gauge, Settings, Wrench,
  Droplets, Sparkles, Wind, Fan, CircleDot, CircleDashed, Waves, Stamp, Paintbrush, Radar, Package,
} from 'lucide-react'
import MachineModal from '../components/MachineModal'
import MachineConfigModal from '../components/MachineConfigModal'
import { useCngMachines } from '../hooks/useCng'
import { useLogin } from '../../hooks/useLogin'
import { STAGES } from '../data/stages'

const STAGE_ICON = [
  Scissors, RotateCw, Cog, Tag, Refresh2, Flame, Gauge, Scissors, Settings, Wrench,
  Droplets, Sparkles, Wind, Fan, CircleDot, CircleDashed, Waves, Stamp, Paintbrush, Radar, Package,
]

const STAT = {
  run: { label: 'Running', pill: 'bg-emerald-50 text-emerald-600', dot: 'bg-emerald-500', tile: 'bg-emerald-500 text-white', anim: true },
  idle: { label: 'Idle', pill: 'bg-gray-100 text-gray-500', dot: 'bg-gray-400', tile: 'bg-gray-100 text-gray-500' },
  offline: { label: 'Offline', pill: 'bg-gray-100 text-gray-500', dot: 'bg-gray-300', tile: 'bg-gray-100 text-gray-400' },
  err: { label: 'Error', pill: 'bg-rose-50 text-rose-600', dot: 'bg-rose-500', tile: 'bg-rose-500 text-white', anim: true },
}

/* ---------------- helpers ---------------- */
function fmtNum(v) {
  if (typeof v !== 'number') return v
  const a = Math.abs(v)
  if (a < 10 && v % 1 !== 0) return v.toFixed(2)
  if (a < 100 && v % 1 !== 0) return v.toFixed(1)
  return Math.round(v).toString()
}
function stageIndexOf(m) {
  if (m.stageNo) return m.stageNo - 1
  const i = STAGES.findIndex((s) => s.n === m.stage)
  return i >= 0 ? i : 0
}
// The readings to show = exactly what the machine last reported (real telemetry
// from /cng/ingest). No simulation: a machine that hasn't reported shows nothing
// rather than fake nominal values that appear to "change" on their own.
function readingsFor(m) {
  const lv = m.lastValues
  if (!lv || !Object.keys(lv).length) return []
  const val = (v) => (typeof v === 'number' ? fmtNum(v) : v)
  return Object.entries(lv)
    .filter(([l]) => !String(l).startsWith('__')) // hide internal keys
    .map(([l, raw]) => {
      if (Array.isArray(raw)) return [l, val(raw[0]), raw[1] && raw[1] !== '-' ? raw[1] : '']
      if (raw && typeof raw === 'object') return [l, val(raw.value), raw.unit ?? '']
      return [l, val(raw), '']
    })
}
function statusOf(m) {
  if (m.stat === 'run') return 'run'
  if (m.stat === 'err') return 'err'
  const stale = !m.lastSeen || Date.now() - new Date(m.lastSeen).getTime() > 10 * 60 * 1000
  return stale ? 'offline' : 'idle'
}
function relTime(ts) {
  if (!ts) return '—'
  const diff = Date.now() - new Date(ts).getTime()
  const m = Math.round(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export default function CngMachines() {
  const nav = useNavigate()
  const [active, setActive] = useState(null)
  const [manageOpen, setManageOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const { logedinUser } = useLogin()
  // Super admin (all plants) or a plant admin may manage the machine registry.
  const canManage = !!(logedinUser?.data?.is_admin || logedinUser?.data?.is_plant_admin)
  // poll so real telemetry surfaces within a few seconds (no fake jitter)
  const query = useCngMachines({ refetchInterval: 5000 })
  const data = query.data || { data: [], summary: {} }
  const machines = data.data
  const s = data.summary || {}
  const isLoading = query.isLoading

  const handleRefresh = async () => {
    setRefreshing(true)
    try { await query.refetch() } finally { setTimeout(() => setRefreshing(false), 400) }
  }

  const cards = [
    { l: 'Total machines', v: s.total ?? 0, cls: 'border-slate-100 bg-slate-50/60', vCls: 'text-slate-700' },
    { l: 'Running', v: s.running ?? 0, cls: 'border-emerald-100 bg-emerald-50/60', vCls: 'text-emerald-600' },
    { l: 'Offline', v: s.offline ?? 0, cls: 'border-gray-100 bg-gray-50/60', vCls: 'text-gray-500' },
    { l: 'In error', v: s.error ?? 0, cls: 'border-rose-100 bg-rose-50/60', vCls: 'text-rose-600' },
  ]

  return (
    <div className="min-h-full bg-gray-50">
      <div className="mx-auto max-w-full px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">CNG Machines</h1>
            <p className="mt-1 text-sm text-gray-500">Live readings + the cylinder each machine is working on. Idle machines show their last reading.</p>
          </div>
          <div className="flex items-center gap-2">
            {canManage && (
              <button onClick={() => setManageOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-700 shadow-sm transition hover:bg-teal-100">
                <Settings size={16} /> Manage machines
              </button>
            )}
            <button onClick={handleRefresh} disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-50">
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((c) => (
            <div key={c.l} className={`rounded-xl border px-4 py-3 shadow-sm ${c.cls}`}>
              <p className="text-xs font-medium text-gray-600">{c.l}</p>
              <p className={`mt-1 text-2xl font-semibold ${c.vCls}`}>{c.v}</p>
            </div>
          ))}
        </div>

        {isLoading ? (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-gray-100 bg-white py-16 text-gray-500">
            <Loader2 size={22} className="animate-spin" /> Loading machines…
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {machines.map((m) => (
              <MachineCard key={m.id} m={m} onOpen={() => setActive(m)} onPipe={(id) => nav(`/cng/live?id=${encodeURIComponent(id)}`)} />
            ))}
            {!machines.length && (
              <div className="col-span-full rounded-xl border border-gray-100 bg-white py-14 text-center text-sm text-gray-400">
                No machines registered yet. They appear as cylinders flow through the line.
              </div>
            )}
          </div>
        )}
      </div>

      {active && <MachineModal machine={active} onClose={() => setActive(null)} onOpenCylinder={(id) => nav(`/cng/live?id=${encodeURIComponent(id)}`)} />}
      {manageOpen && <MachineConfigModal onClose={() => setManageOpen(false)} />}
    </div>
  )
}

function MachineCard({ m, onOpen, onPipe }) {
  const key = statusOf(m)
  const st = STAT[key]
  const running = key === 'run'
  const idx = stageIndexOf(m)
  const Icon = STAGE_ICON[idx] || CircleDot
  const reads = readingsFor(m)
  const primary = reads[0]
  const rest = reads.slice(1)
  const pv = primary ? parseFloat(primary[1]) : NaN
  const fill = isNaN(pv) ? 55 : Math.max(28, Math.min(92, 30 + (Math.abs(Math.round(pv)) % 62)))

  return (
    <div onClick={onOpen} className="cursor-pointer rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-gray-200 hover:shadow-md">
      {/* header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${st.tile}`}><Icon size={18} strokeWidth={2.1} /></div>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-gray-900">{m.name || m.id}</div>
            <div className="truncate font-mono text-[11px] text-gray-400">{m.id} · {m.stage || '—'}</div>
          </div>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${st.pill}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${st.dot} ${st.anim ? 'animate-pulse' : ''}`} /> {st.label}
        </span>
      </div>

      {/* present / last cylinder */}
      {running && m.current ? (
        <div onClick={(e) => { e.stopPropagation(); onPipe(m.current) }} className="mt-3 flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 transition hover:bg-emerald-50">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> In process</span>
          <span className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-emerald-700"><Cylinder size={12} /> {m.current}</span>
        </div>
      ) : (
        <div className="mt-3 flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-gray-400"><span className="h-1.5 w-1.5 rounded-full bg-gray-300" /> No cylinder in process</span>
          {m.last && <span className="font-mono text-gray-500">last: {m.last.split('-').pop()}</span>}
        </div>
      )}

      {/* no simulation — show a clear empty state until the machine reports */}
      {reads.length === 0 && (
        <div className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/50 px-3.5 py-4 text-center text-[11px] text-gray-400">
          No readings reported yet
        </div>
      )}

      {/* featured reading */}
      {primary && (
        <div className="mt-3 rounded-xl bg-gray-50 px-3.5 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{primary[0]}</span>
            <span className="text-[9.5px] font-medium text-gray-400">{running ? 'live' : 'last value'}</span>
          </div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className={`font-mono text-3xl font-bold tabular-nums ${key === 'err' ? 'text-rose-600' : running ? 'text-gray-900' : 'text-gray-500'}`}>{primary[1]}</span>
            <span className="text-xs text-gray-400">{primary[2]}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
            <div className={`h-full rounded-full transition-all duration-500 ${running ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gray-300'}`} style={{ width: fill + '%' }} />
          </div>
        </div>
      )}

      {/* reading tiles */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {rest.map((r, i) => (
          <div key={i} className="rounded-lg border border-gray-100 px-2.5 py-1.5">
            <div className="truncate text-[9px] font-medium uppercase tracking-wide text-gray-400">{r[0]}</div>
            <div className={`mt-0.5 truncate font-mono text-[13px] font-semibold tabular-nums ${running ? 'text-gray-800' : 'text-gray-500'}`}>{r[1]}<span className="ml-0.5 text-[9px] font-normal text-gray-400">{r[2]}</span></div>
          </div>
        ))}
        <div className="rounded-lg border border-gray-100 px-2.5 py-1.5">
          <div className="truncate text-[9px] font-medium uppercase tracking-wide text-gray-400">Today</div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-gray-700">{m.today ?? '—'}</div>
        </div>
      </div>

      {m.stat === 'err' && m.err && (
        <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-600"><TriangleAlert size={13} /> {m.err}</div>
      )}

      {/* footer */}
      <div className="mt-3 flex items-center justify-between border-t border-gray-50 pt-2.5 text-[10.5px] text-gray-400">
        <span className="inline-flex items-center gap-1">
          <Clock size={11} /> {running ? <span className="font-medium text-emerald-600">updating live</span> : <>Last updated {relTime(m.lastSeen)}</>}
        </span>
        <span className="inline-flex items-center gap-0.5 font-medium text-emerald-600">Open <ArrowRight size={11} /></span>
      </div>
    </div>
  )
}
