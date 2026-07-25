// Minda_frontend/src/cng/pages/CngDashboard.jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { CircleCheck, Flame, TriangleAlert, Cpu, RefreshCw, Loader2, FileSpreadsheet, Hash, GitBranch, Workflow, Users, Clock, ClipboardList, Ban } from 'lucide-react'
import { TOTAL_STAGES } from '../data/stages'
import { pad2 } from '../lib/format'
import { useCngDashboard, downloadChecklistSheet } from '../hooks/useCng'
import { useLogin } from '../../hooks/useLogin'
import SerialConfigModal from '../components/SerialConfigModal'
import LineConfigModal from '../components/LineConfigModal'
import StageConfigModal from '../components/StageConfigModal'
import OperatorAssignModal from '../components/OperatorAssignModal'
import ChecklistSheetModal from '../components/ChecklistSheetModal'
import ShiftConfigModal from '../components/ShiftConfigModal'
import ChecklistFormModal from '../components/ChecklistFormModal'
import ReasonConfigModal from '../components/ReasonConfigModal'

const KPI_META = [
  { key: 'clearedToday', l: 'Cleared today', icon: CircleCheck, tone: 'text-emerald-600 bg-emerald-50', sub: 'since midnight', subCls: 'text-gray-400' },
  { key: 'inProcess', l: 'In process now', icon: Flame, tone: 'text-blue-600 bg-blue-50', sub: `across ${TOTAL_STAGES} stations`, subCls: 'text-gray-400' },
  { key: 'rejectedToday', l: 'Rejected today', icon: TriangleAlert, tone: 'text-rose-600 bg-rose-50', sub: 'since midnight', subCls: 'text-gray-400' },
  { key: 'machinesOnline', l: 'Machines online', icon: Cpu, tone: 'text-indigo-600 bg-indigo-50', sub: 'reporting live', subCls: 'text-gray-400' },
]

export default function CngDashboard() {
  const nav = useNavigate()
  const [refreshing, setRefreshing] = useState(false)
  const query = useCngDashboard()
  const data = query.data || { kpis: {}, occupancy: [], feed: [] }
  const isLoading = query.isLoading

  // Only admins may pull the machine-validation checklist sheet.
  const { logedinUser } = useLogin()
  // Super admin (all plants) or a plant admin (their plant only) may download.
  // A plant admin needs BOTH the flag and a plant: the server resolves their
  // scope as (is_plant_admin && employee_plant), so a plant admin with no plant
  // assigned is refused by every write. Showing the buttons anyway produced the
  // worst version of that — every action visible, every action 403, and nothing
  // saying why. Mirror the server's rule so the UI and the API agree.
  const me = logedinUser?.data
  const canDownloadChecklists = !!(me?.is_admin || (me?.is_plant_admin && me?.employee_plant))
  const canSetSerials = canDownloadChecklists // super admin or plant admin (with a plant)
  const [downloading, setDownloading] = useState(false)
  const [serialOpen, setSerialOpen] = useState(false)
  const [linesOpen, setLinesOpen] = useState(false)
  const [stagesOpen, setStagesOpen] = useState(false)
  const [operatorsOpen, setOperatorsOpen] = useState(false)
  const [checklistsOpen, setChecklistsOpen] = useState(false)
  const [shiftsOpen, setShiftsOpen] = useState(false)
  const [formsOpen, setFormsOpen] = useState(false)
  const [reasonsOpen, setReasonsOpen] = useState(false)

  const handleRefresh = async () => {
    setRefreshing(true)
    try { await query.refetch() } finally { setTimeout(() => setRefreshing(false), 400) }
  }

  const handleDownloadChecklists = async () => {
    setDownloading(true)
    try {
      await downloadChecklistSheet()
      toast.success('Checklist sheet downloaded')
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not download the checklist sheet')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="min-h-full bg-gray-50">
      <div className="mx-auto max-w-full px-4 py-5 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Jay Fe Cylinders — Live Overview</h1>
            <p className="mt-1 text-sm text-gray-500">Live production overview · updates as machines report</p>
          </div>
          <div className="flex items-center gap-2">
            {canSetSerials && (
              <button
                onClick={() => setStagesOpen(true)}
                title="Manage the line: stages, their type (manual/PLC), operator forms & process view"
                className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 shadow-sm transition hover:bg-indigo-100"
              >
                <Workflow size={16} /> Stages
              </button>
            )}
            {canSetSerials && (
              <button
                onClick={() => setOperatorsOpen(true)}
                title="Assign an employee their line and the machines on it — scope plus station in one place"
                className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm font-medium text-violet-700 shadow-sm transition hover:bg-violet-100"
              >
                <Users size={16} /> Operators
              </button>
            )}
            {canSetSerials && (
              <button
                onClick={() => setLinesOpen(true)}
                title="Manage production lines (Suzuki, Tata…)"
                className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 shadow-sm transition hover:bg-indigo-100"
              >
                <GitBranch size={16} /> Lines
              </button>
            )}
            {canSetSerials && (
              <button
                onClick={() => setReasonsOpen(true)}
                title="Set the pause / reject reasons operators pick from"
                className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 shadow-sm transition hover:bg-rose-100"
              >
                <Ban size={16} /> Reasons
              </button>
            )}
            {canSetSerials && (
              <button
                onClick={() => setFormsOpen(true)}
                title="Build each station's shift-start validation form — checkpoints, number fields, min/max"
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 shadow-sm transition hover:bg-emerald-100"
              >
                <ClipboardList size={16} /> Checklist forms
              </button>
            )}
            {canSetSerials && (
              <button
                onClick={() => setShiftsOpen(true)}
                title="Set the plant's shift timings — the operator's shift is auto-selected from these"
                className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700 shadow-sm transition hover:bg-amber-100"
              >
                <Clock size={16} /> Shift timings
              </button>
            )}
            {canSetSerials && (
              <button
                onClick={() => setSerialOpen(true)}
                title="Set the next pipe serial number per model"
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 shadow-sm transition hover:bg-blue-100"
              >
                <Hash size={16} /> Serial No.
              </button>
            )}
            {canDownloadChecklists && (
              <button
                onClick={() => setChecklistsOpen(true)}
                title="View shift-start checklist submissions (and download the .xlsx)"
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 shadow-sm transition hover:bg-emerald-100"
              >
                <FileSpreadsheet size={16} /> Checklist sheet
              </button>
            )}
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-gray-100 bg-white py-16 text-gray-500">
            <Loader2 size={22} className="animate-spin" /> Loading overview…
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {KPI_META.map((k) => {
                const I = k.icon
                return (
                  <div key={k.l} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-medium text-gray-500">{k.l}</p>
                        <p className="mt-2 text-3xl font-semibold text-gray-900">{data.kpis[k.key] ?? '—'}</p>
                        <p className={`mt-1 text-[11px] ${k.subCls}`}>{k.sub}</p>
                      </div>
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${k.tone}`}><I size={18} /></div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
              <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-gray-800">Stage occupancy</h2>
                    <p className="text-xs text-gray-500">Cylinders currently at each station</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-600">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" /> Live
                  </span>
                </div>
                {data.occupancy.map((o, i) => (
                  <div key={i} onClick={() => o[4] && nav(`/cng/live?id=${encodeURIComponent(o[4])}`)} className={`-mx-2 flex items-center gap-3 rounded-lg border-b border-gray-50 px-2 py-3 last:border-0 ${o[4] ? 'cursor-pointer hover:bg-gray-50' : ''}`}>
                    <div className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[11px] font-semibold ${o[3] === 'fail' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'}`}>{pad2(o[0] + 1)}</div>
                    <div className="flex-1">
                      <div className="text-[13px] font-medium text-gray-800">{o[1]}</div>
                      <div className="font-mono text-[11px] text-gray-400">{o[2]}</div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${o[3] === 'fail' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${o[3] === 'fail' ? 'bg-rose-500' : 'bg-blue-500'}`} /> {o[3] === 'fail' ? 'Reject' : 'Processing'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
                <h2 className="mb-3 text-sm font-semibold text-gray-800">Recent activity</h2>
                {data.feed.map((f, i) => (
                  <div key={i} onClick={() => f[5] && nav(`/cng/live?id=${encodeURIComponent(f[5])}`)} className={`-mx-2 flex items-center gap-3 rounded-lg border-b border-gray-50 px-2 py-3 last:border-0 ${f[5] ? 'cursor-pointer hover:bg-gray-50' : ''}`}>
                    <span className={`h-2 w-2 rounded-full ${f[3] === 'fail' ? 'bg-rose-500' : f[3] === 'live' ? 'bg-blue-500' : 'bg-emerald-500'}`} />
                    <div className="flex-1 text-[12.5px] text-gray-700"><span className="font-mono">{f[0]}</span> <span className="text-gray-400">{f[1]} at</span> {f[2]}</div>
                    <span className="font-mono text-[11px] text-gray-400">{f[4]}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {serialOpen && <SerialConfigModal onClose={() => setSerialOpen(false)} />}
      {linesOpen && <LineConfigModal onClose={() => setLinesOpen(false)} />}
      {stagesOpen && <StageConfigModal onClose={() => setStagesOpen(false)} />}
      {shiftsOpen && <ShiftConfigModal onClose={() => setShiftsOpen(false)} />}
      {formsOpen && <ChecklistFormModal onClose={() => setFormsOpen(false)} />}
      {reasonsOpen && <ReasonConfigModal onClose={() => setReasonsOpen(false)} />}
      {operatorsOpen && <OperatorAssignModal onClose={() => setOperatorsOpen(false)} />}
      {checklistsOpen && <ChecklistSheetModal onClose={() => setChecklistsOpen(false)} />}
    </div>
  )
}