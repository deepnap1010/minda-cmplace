// Minda_frontend/src/cng/pages/CngHistory.jsx
import { useEffect, useMemo, useState } from 'react'
import { Search, RefreshCw, Loader2, X, Cylinder, Cpu, ChevronRight, CheckCircle2, ShieldCheck, AlertTriangle, TriangleAlert, Clock, Boxes, FileSpreadsheet, FileText, Ban } from 'lucide-react'
import { STAGES, TOTAL_STAGES } from '../data/stages'
import { alertFor } from '../data/alertBands'
import { cylState, clearedCount, progressPct } from '../lib/status'
import { useCngCylinders, useCngTrace, useCngMachines, useCngMachineReadings, useCngStages, downloadCngHistory } from '../hooks/useCng'
import { useDebounce } from '../../hooks/useDebounce'
import Pagination from '../../Components/Pagination/Pagination'
import NoDataFound from '../../Components/NoDataFound/NoDataFound'

const LIMIT = 8
const STATUS_FILTERS = [
  { v: '', label: 'All results' },
  { v: 'live', label: 'In process' },
  { v: 'pass', label: 'Accepted' },
  { v: 'fail', label: 'Rejected' },
]

export default function CngHistory() {
  // Traceability exports. Two reports, because they answer different questions:
  // "what happened to this pipe" and "what did this machine run". Excel is the
  // analysis artefact; the PDF is for reading and signing, and is row-capped.
  const [dl, setDl] = useState('')
  const pull = async (kind, format) => {
    setDl(`${kind}-${format}`)
    try {
      await downloadCngHistory(kind, format)
    } catch (e) {
      // A blob response can't be read as JSON, so surface something honest
      // rather than the empty object an axios error gives here.
      alert(e?.response?.status === 403 ? 'You are not allowed to download this report.' : 'Could not download the report.')
    } finally {
      setDl('')
    }
  }
  // Subscribe to the line so this page re-renders once it loads. lib/status.js
  // (progressPct, currentStageLabel, clearedCount) reads the STAGES cache in
  // data/stages.js synchronously — without this subscription the page would keep
  // rendering against the 5 seed stages and, e.g., divide progress by the wrong
  // total the moment the admin appends a stage.
  useCngStages()
  const [tab, setTab] = useState('pipe') // pipe | machine

  return (
    <div className="min-h-full bg-gray-50">
      <div className="mx-auto max-w-full px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">History &amp; Analytics</h1>
            <p className="mt-1 text-sm text-gray-500">Full genealogy per cylinder and time-series per machine.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Downloads follow the tab you are looking at, so there is no second
                place to state which report you want. */}
            <button
              onClick={() => pull(tab, 'xlsx')}
              disabled={!!dl}
              title="Full data — filter and pivot it in Excel"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] font-medium text-emerald-700 shadow-sm transition hover:bg-emerald-100 disabled:opacity-50"
            >
              {dl === `${tab}-xlsx` ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={14} />
              )}
              Excel
            </button>
            <button
              onClick={() => pull(tab, 'pdf')}
              disabled={!!dl}
              title="Printable summary — capped at 1500 rows"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] font-medium text-rose-700 shadow-sm transition hover:bg-rose-100 disabled:opacity-50"
            >
              {dl === `${tab}-pdf` ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
              PDF
            </button>

            {/* toggle */}
            <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
              <TabBtn active={tab === 'pipe'} onClick={() => setTab('pipe')} icon={Cylinder}>Pipe History</TabBtn>
              <TabBtn active={tab === 'machine'} onClick={() => setTab('machine')} icon={Cpu}>Machine History</TabBtn>
            </div>
          </div>
        </div>

        {tab === 'pipe' ? <PipeHistory /> : <MachineHistory />}
      </div>
    </div>
  )
}

function TabBtn({ active, onClick, icon: Icon, children }) {
  return (
    <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${active ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-500 hover:bg-gray-100'}`}>
      <Icon size={15} /> {children}
    </button>
  )
}

/* ============================ PIPE HISTORY ============================ */
function PipeHistory() {
  const [searchInput, setSearchInput] = useState('')
  const { value: search } = useDebounce(searchInput, 500)
  const [status, setStatus] = useState('')
  const [alertsOnly, setAlertsOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => { setPage(1) }, [search, status, alertsOnly])

  const query = useCngCylinders({ search, status, page, limit: LIMIT, alertsOnly })
  const resp = query.data || { data: [], pagination: {}, summary: {} }
  const rows = resp.data
  const pagination = resp.pagination
  const summary = resp.summary || {}

  // a fuller list for the dropdown
  const allQuery = useCngCylinders({ limit: 200 })
  const allCyls = allQuery.data?.data || []
  const selected = allCyls.find((c) => c.id === selectedId) || null

  const cards = useMemo(() => ([
    { l: 'Total cylinders', v: summary.total ?? 0, cls: 'border-slate-100 bg-slate-50/60', vCls: 'text-slate-700' },
    { l: 'In process', v: summary.live ?? 0, cls: 'border-blue-100 bg-blue-50/60', vCls: 'text-blue-600' },
    { l: 'Accepted', v: summary.pass ?? 0, cls: 'border-emerald-100 bg-emerald-50/60', vCls: 'text-emerald-600' },
    { l: 'With alerts', v: summary.alerted ?? 0, cls: 'border-rose-100 bg-rose-50/60', vCls: 'text-rose-600' },
  ]), [summary])

  const handleRefresh = async () => {
    setRefreshing(true)
    try { await query.refetch() } finally { setTimeout(() => setRefreshing(false), 400) }
  }
  const hasFilter = searchInput || status || alertsOnly

  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.l} className={`rounded-xl border px-4 py-3 shadow-sm ${c.cls}`}>
            <p className="text-xs font-medium text-gray-600">{c.l}</p>
            <p className={`mt-1 text-2xl font-semibold ${c.vCls}`}>{c.v}</p>
          </div>
        ))}
      </div>

      {/* pipe picker */}
      <div className="mt-5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-700"><Cylinder size={16} className="text-blue-500" /> Trace a cylinder</div>
          <select
            value={selectedId || ''}
            onChange={(e) => setSelectedId(e.target.value || null)}
            className="h-9 min-w-[240px] rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Select a Pipe ID…</option>
            {allCyls.map((c) => (
              <option key={c.id} value={c.id}>{c.id} — {c.status === 'pass' ? 'Accepted' : c.status === 'fail' ? 'Rejected' : 'In process'}</option>
            ))}
          </select>
          {selectedId && <button onClick={() => setSelectedId(null)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-sm text-gray-600 hover:bg-gray-50"><X size={14} /> Clear</button>}
        </div>
        {selected && <PipeTimeline cyl={selected} />}
      </div>

      {/* filters + table */}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-500">Search</label>
          <div className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
            <Search size={15} className="text-gray-400" />
            <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="ID, batch, model…" className="h-full w-56 bg-transparent text-sm outline-none placeholder:text-gray-400" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-500">Result</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-44 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
            {STATUS_FILTERS.map((f) => <option key={f.v} value={f.v}>{f.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-500">Machine alerts</label>
          <button
            onClick={() => setAlertsOnly((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${alertsOnly ? 'border-rose-300 bg-rose-600 text-white shadow-sm' : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
          >
            <TriangleAlert size={14} /> Alerts only{summary.alerted != null ? ` (${summary.alerted})` : ''}
          </button>
        </div>
        {hasFilter && <button onClick={() => { setSearchInput(''); setStatus(''); setAlertsOnly(false) }} className="inline-flex h-9 items-center gap-1.5 self-end rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-600 hover:bg-gray-50"><X size={14} /> Reset</button>}
        <button onClick={handleRefresh} disabled={query.isLoading} className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50">
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="mt-3 rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">All cylinders</h2>
            <p className="text-xs text-gray-500">{pagination.total ?? 0} record{(pagination.total ?? 0) === 1 ? '' : 's'}{hasFilter ? ' · filtered' : ''}</p>
          </div>
          {query.isFetching && !query.isLoading && <Loader2 size={16} className="animate-spin text-gray-400" />}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>{['Pipe ID', 'Model', 'Heat No', 'Progress', 'Result', 'Alerts', ''].map((h) => <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {query.isLoading ? (
                <tr><td colSpan={7} className="py-12 text-center text-sm text-gray-500"><Loader2 size={22} className="mx-auto mb-2 animate-spin text-gray-400" />Loading…</td></tr>
              ) : rows.length === 0 ? (
                <NoDataFound colSpan={7} title="No cylinders found" subtitle={hasFilter ? 'No cylinders match your filters.' : 'No cylinders have run yet.'} />
              ) : rows.map((c) => {
                const done = clearedCount(c), pct = progressPct(c)
                const tone = c.status === 'pass' ? 'bg-emerald-50 text-emerald-600' : c.status === 'fail' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'
                const dot = c.status === 'pass' ? 'bg-emerald-500' : c.status === 'fail' ? 'bg-rose-500' : 'bg-blue-500'
                const label = c.status === 'pass' ? 'Accepted' : c.status === 'fail' ? 'Rejected' : 'In process'
                return (
                  <tr key={c.id} onClick={() => setSelectedId(c.id)} className={`cursor-pointer hover:bg-blue-50/40 ${selectedId === c.id ? 'bg-blue-50/60' : c.hasAlert ? 'bg-rose-50/30' : ''}`}>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-gray-800">{c.id}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-gray-700">{c.model ? `${c.model} L` : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-gray-500">{c.heat || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-block h-1.5 w-24 overflow-hidden rounded-full bg-gray-100"><span className={`block h-full rounded-full ${c.status === 'fail' ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: pct + '%' }} /></span>
                        <span className="font-mono text-[11px] text-gray-500">{done}/{TOTAL_STAGES}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{label}</span></td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {c.hasAlert ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600" title={c.lastAlertAt ? `Last alert ${fmtTime(c.lastAlertAt)}` : ''}>
                          <TriangleAlert size={12} /> {c.alertCount || 1}{c.lastAlertAt ? <span className="font-normal text-rose-400"> · {fmtTime(c.lastAlertAt)}</span> : null}
                        </span>
                      ) : (
                        <span className="text-[11px] text-gray-300">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right"><ChevronRight size={15} className="text-gray-300" /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      {!query.isLoading && rows.length > 0 && <Pagination page={page} setPage={setPage} hasNextpage={page < (pagination.totalPages || 1)} />}
    </>
  )
}

// normalise a stage value ([v,unit] | {value,unit} | scalar) -> [value, unit]
function fmtVal(raw) {
  if (Array.isArray(raw)) return [raw[0], raw[1] && raw[1] !== '-' ? raw[1] : '']
  if (raw && typeof raw === 'object') return [raw.value ?? '', raw.unit ?? '']
  return [raw, '']
}

function PipeTimeline({ cyl }) {
  const trace = useCngTrace(cyl.id)
  const stageData = trace.data?.stageData || {}
  // What actually happened at each stage — status, who ran it, and (for a failed
  // stage) why. Previously the UI inferred a stage's state from the cylinder's
  // overall status, which can show that a pipe failed but never where or why.
  const stageMeta = trace.data?.stageMeta || {}
  const entries = STAGES.map((s, i) => ({ i, s, vals: stageData[i + 1], meta: stageMeta[i + 1] || null, state: cylState(cyl, i) }))
    .filter((e) => e.vals || e.state !== 'pend')

  const pct = progressPct(cyl)
  const st = cyl.status === 'pass'
    ? { label: 'Accepted', ring: 'ring-emerald-200', cls: 'bg-emerald-50 text-emerald-700', bar: 'bg-emerald-500' }
    : cyl.status === 'fail'
      ? { label: 'Rejected', ring: 'ring-rose-200', cls: 'bg-rose-50 text-rose-700', bar: 'bg-rose-500' }
      : { label: 'In process', ring: 'ring-blue-200', cls: 'bg-blue-50 text-blue-700', bar: 'bg-blue-500' }

  return (
    <div className="mt-4 border-t border-gray-100 pt-4">
      {/* summary header */}
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-gray-100 bg-gradient-to-br from-slate-50 to-white p-4 shadow-sm">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm"><Cylinder size={22} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[15px] font-bold text-gray-900">{cyl.id}</span>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${st.cls} ${st.ring}`}>{st.label}</span>
          </div>
          <div className="mt-0.5 text-xs text-gray-500">{cyl.model ? `${cyl.model} L` : '—'} · Heat {cyl.heat || '—'}</div>
        </div>
        <div className="min-w-[170px] flex-1 sm:flex-none">
          <div className="mb-1 flex items-center justify-between text-[11px] text-gray-500">
            <span>Progress</span>
            <span className="font-mono font-semibold text-gray-700">{clearedCount(cyl)}/{TOTAL_STAGES} stages</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gray-100"><div className={`h-full rounded-full transition-all ${st.bar}`} style={{ width: pct + '%' }} /></div>
        </div>
      </div>

      {trace.isLoading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-500"><Loader2 size={16} className="animate-spin" /> Loading trace…</div>
      ) : (
        <ol className="relative ml-3 space-y-3 border-l-2 border-gray-100">
          {entries.map((e) => {
            const done = e.state === 'done', live = e.state === 'live', fail = e.state === 'fail'
            const dotCls = done ? 'bg-emerald-500' : live ? 'bg-blue-500' : fail ? 'bg-rose-500' : 'bg-gray-300'
            const DotIcon = done ? CheckCircle2 : fail ? X : live ? Loader2 : null
            const vals = e.vals ? Object.entries(e.vals).filter(([k]) => !k.startsWith('__')) : []
            const alertLog = Array.isArray(e.vals?.__alertLog) ? e.vals.__alertLog : []
            return (
              <li key={e.i} className="relative pl-6">
                <span className={`absolute -left-[11px] top-3 flex h-5 w-5 items-center justify-center rounded-full text-white ring-4 ring-white ${dotCls} ${live ? 'animate-pulse' : ''}`}>
                  {DotIcon && <DotIcon size={11} className={live ? 'animate-spin' : ''} />}
                </span>
                <div className={`rounded-xl border p-3 shadow-sm ${fail || alertLog.length ? 'border-rose-200 bg-rose-50/30' : 'border-gray-100 bg-white'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-gray-300">S{e.i + 1}</span>
                    <span className="text-sm font-semibold text-gray-800">{e.s.n}</span>
                    {e.s.mc && <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">{e.s.mc}</span>}
                    {e.s.gate && (
                      <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${fail ? 'bg-rose-50 text-rose-600' : done ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                        {fail ? <AlertTriangle size={10} /> : done ? <CheckCircle2 size={10} /> : <ShieldCheck size={10} />} GATE
                      </span>
                    )}
                    {alertLog.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-rose-600" title="Machine alerts recorded at this stage">
                        <TriangleAlert size={10} /> {alertLog.length} ALERT{alertLog.length > 1 ? 'S' : ''}
                      </span>
                    )}
                    {live && <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" /> processing</span>}
                  </div>
                  {/* Why it was rejected. The reason lives under a `__reason`
                      key inside the stage's values, which the measurement grid
                      below filters out — so without this the trace showed a red
                      cross and nothing else, on exactly the pipe someone opened
                      the trace to understand. */}
                  {e.meta?.reason && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-2">
                      <Ban size={13} className="mt-0.5 shrink-0 text-rose-500" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-500">Rejected</div>
                        <div className="text-[12.5px] text-gray-800">{e.meta.reason}</div>
                        {(e.meta.operator || e.meta.completedAt) && (
                          <div className="mt-0.5 text-[10.5px] text-gray-500">
                            {e.meta.operator ? `by ${e.meta.operator}` : ''}
                            {e.meta.operator && e.meta.completedAt ? ' · ' : ''}
                            {e.meta.completedAt ? new Date(e.meta.completedAt).toLocaleString('en-GB') : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {vals.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                      {vals.map(([k, raw]) => {
                        const [value, unit] = fmtVal(raw)
                        const al = alertFor(k, value) // out-of-band reading captured on the pipe
                        const accent = /peak|first|chuck|avg/i.test(k) // derived metrics stand out
                        return (
                          <div key={k} className={`rounded-lg border px-2.5 py-1.5 ${al ? 'border-rose-200 bg-rose-50' : accent ? 'border-blue-100 bg-blue-50/50' : 'border-gray-100 bg-gray-50/70'}`}>
                            <div className={`flex items-center gap-1 truncate text-[9px] font-medium uppercase tracking-wide ${al ? 'text-rose-500' : 'text-gray-400'}`} title={k}>
                              {al && <TriangleAlert size={9} className="shrink-0" />}<span className="truncate">{k}</span>
                            </div>
                            <div className={`mt-0.5 font-mono text-[13px] font-semibold ${al ? 'text-rose-700' : 'text-gray-800'}`}>{value}{unit && <span className="ml-0.5 text-[9px] font-normal text-gray-400">{unit}</span>}</div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {alertLog.length > 0 && (
                    <div className="mt-2.5 space-y-1 border-t border-rose-100 pt-2">
                      {alertLog.slice(-5).reverse().map((a, ai) => (
                        <div key={ai} className="flex items-center gap-1.5 text-[11px] text-rose-600">
                          <TriangleAlert size={11} className="shrink-0" />
                          <span className="font-medium">{a.message}</span>
                          {a.at && <span className="ml-auto shrink-0 font-mono text-[10px] text-rose-400">{fmtTime(a.at)}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

/* ============================ MACHINE HISTORY ============================ */
function MachineHistory() {
  const machinesQuery = useCngMachines()
  const machines = machinesQuery.data?.data || []
  const [machineId, setMachineId] = useState('')
  const [alertsOnly, setAlertsOnly] = useState(false)
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!machineId && machines.length) setMachineId(machines[0].id)
  }, [machines, machineId])
  useEffect(() => { setPage(1) }, [machineId, alertsOnly]) // back to page 1 on machine/filter change

  const machine = machines.find((m) => m.id === machineId) || null
  const readingsQuery = useCngMachineReadings(machineId, { limit: 20, page, alertsOnly })
  const resp = readingsQuery.data || { data: [], pagination: {} }
  const readings = resp.data
  const pagination = resp.pagination || {}
  const alertTotal = resp.alertTotal ?? 0

  return (
    <div className="mt-5">
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-700"><Cpu size={16} className="text-blue-500" /> Machine</div>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="h-9 min-w-[280px] rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500">
            {!machines.length && <option value="">No machines yet</option>}
            {machines.map((m) => <option key={m.id} value={m.id}>{m.id} — {m.name || m.stage || 'machine'}</option>)}
          </select>
          <button
            onClick={() => setAlertsOnly((v) => !v)}
            disabled={!machineId}
            className={`ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition disabled:opacity-50 ${alertsOnly ? 'border-rose-300 bg-rose-600 text-white shadow-sm' : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
          >
            <TriangleAlert size={14} /> Alerts only ({alertTotal})
          </button>
        </div>

        {machine && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MStat icon={Cpu} label="Machine" value={machine.name || machine.id} />
            <MStat icon={Boxes} label="Stage" value={machine.stage || '—'} />
            <MStat icon={Cylinder} label="On now" value={machine.current || '—'} mono />
            <MStat icon={TriangleAlert} label="Alert readings" value={alertTotal} tone={alertTotal ? 'text-rose-600' : ''} />
          </div>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-800">
            Reading history {machine ? `· ${machine.id}` : ''}
            {alertsOnly && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600"><TriangleAlert size={11} /> alerts only</span>}
          </h2>
          {readingsQuery.isFetching && <Loader2 size={15} className="animate-spin text-gray-400" />}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>{['Time', 'Pipe ID', 'Stage', 'Alert', 'Captured values'].map((h) => <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {readingsQuery.isLoading ? (
                <tr><td colSpan={5} className="py-12 text-center text-sm text-gray-500"><Loader2 size={22} className="mx-auto mb-2 animate-spin text-gray-400" />Loading readings…</td></tr>
              ) : readings.length === 0 ? (
                <NoDataFound colSpan={5} title={alertsOnly ? 'No alert readings' : 'No readings yet'} subtitle={alertsOnly ? 'This machine has no out-of-band readings.' : "This machine hasn't reported any readings."} />
              ) : readings.map((r) => {
                const alerts = Array.isArray(r.alerts) ? r.alerts : []
                return (
                  <tr key={r.id} className={r.hasAlert ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-gray-50'}>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-gray-500">{fmtTime(r.recordedAt)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-gray-800">{r.pipeId || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-gray-600">{r.stageNo ? `S${r.stageNo} · ${r.stageName || ''}` : '—'}</td>
                    <td className="px-4 py-2.5">
                      {r.hasAlert ? (
                        <div className="flex flex-wrap gap-1">
                          {alerts.map((a, ai) => (
                            <span key={ai} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${a.level === 'high' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`} title={a.message}>
                              <TriangleAlert size={10} /> {a.reading} {a.level === 'high' ? '↑' : '↓'}{a.value}
                            </span>
                          ))}
                          {!alerts.length && <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700"><TriangleAlert size={10} /> alert</span>}
                        </div>
                      ) : (
                        <span className="text-[11px] text-gray-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-gray-500">
                        {Object.entries(r.values || {}).filter(([k]) => !k.startsWith('__')).slice(0, 4).map(([k, arr]) => {
                          const val = Array.isArray(arr) ? arr[0] : arr && typeof arr === 'object' ? arr.value : arr
                          // only highlight a value red when this reading is a real alert
                          // (recorded while processing) — not for idle out-of-band readings
                          const al = r.hasAlert ? alertFor(k, val) : null
                          return (
                            <span key={k}>
                              <span className={al ? 'font-semibold text-rose-500' : 'text-gray-400'}>{k}</span>{' '}
                              <span className={`font-mono font-medium ${al ? 'text-rose-700' : 'text-gray-700'}`}>{Array.isArray(arr) ? `${arr[0]}${arr[1] && arr[1] !== '-' ? ' ' + arr[1] : ''}` : String(val)}</span>
                            </span>
                          )
                        })}
                        {!Object.keys(r.values || {}).length && <span className="text-gray-300">—</span>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {!readingsQuery.isLoading && readings.length > 0 && (
        <Pagination page={page} setPage={setPage} hasNextpage={page < (pagination.totalPages || 1)} />
      )}
    </div>
  )
}

function MStat({ icon: Icon, label, value, mono, tone }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50/50 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500"><Icon size={13} className="text-gray-400" /> {label}</div>
      <div className={`mt-0.5 truncate text-sm font-semibold ${tone || 'text-gray-800'} ${mono ? 'font-mono' : ''}`}>{value}</div>
    </div>
  )
}

function fmtTime(ts) {
  if (!ts) return '—'
  const d = new Date(ts)
  return d.toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}