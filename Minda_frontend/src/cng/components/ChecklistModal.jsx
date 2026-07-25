// Minda_frontend/src/cng/components/ChecklistModal.jsx
import { useMemo, useState } from 'react'
import { ShieldCheck, Check, X, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { checklistForStage } from '../data/checklists'
import { useCngChecklistTemplates, useSubmitCngChecklist } from '../hooks/useCng'

// Shift-start machine-validation gate. The operator must answer every checkpoint
// (True/False, or a numeric reading within its allowed range) before they can
// work this shift. Mandatory — there is no dismiss; only "Submit check" closes it.
//
// props: { stageNo, stageName, shift, onSubmitted() }
export default function ChecklistModal({ stageNo, stageName, shift, onSubmitted }) {
  // The form the ADMIN configured for this stage. data/checklists.js stays as the
  // offline fallback for the moment before the query resolves — the server sends
  // those same built-ins for any stage nobody has customised, so the operator
  // never sees a different form than the one their answers are scored against.
  const tplQ = useCngChecklistTemplates(stageNo)
  const checkpoints = useMemo(() => {
    const fromServer = tplQ.data?.data?.stages?.find((t) => Number(t.stageNo) === Number(stageNo))?.items
    return fromServer?.length ? fromServer : checklistForStage(stageNo)
  }, [tplQ.data, stageNo])
  const submitMut = useSubmitCngChecklist()

  // answers[label] = true | false (bool)  |  '' | '<number>' (numeric, as typed)
  //
  // Keyed by LABEL rather than position: the checkpoint list now arrives from a
  // query, so it can change shape under a half-filled modal (admin edits the
  // form, or the fallback is replaced by the server's). With index keys an answer
  // would silently move to a different checkpoint; with labels it either matches
  // the question the operator read or it doesn't count at all. Labels are also
  // exactly what the server re-scores against.
  const [answers, setAnswers] = useState({})
  const setAt = (label, v) => setAnswers((a) => ({ ...a, [label]: v }))

  const unanswered = checkpoints.reduce((acc, cp) => {
    const v = answers[cp.label]
    if (cp.type === 'number') return acc + (v === '' || v == null ? 1 : 0)
    return acc + (v === true || v === false ? 0 : 1)
  }, 0)

  const inRange = (cp, v) => {
    const n = Number(v)
    if (!Number.isFinite(n)) return false
    if (cp.min != null && n < cp.min) return false
    if (cp.max != null && n > cp.max) return false
    return true
  }

  const errMsg = submitMut.error?.response?.data?.message || (submitMut.isError ? 'Could not submit the checklist.' : null)

  function submit() {
    if (unanswered > 0 || submitMut.isPending) return
    const items = checkpoints.map((cp) => {
      const v = answers[cp.label]
      if (cp.type === 'number') {
        return { label: cp.label, type: 'number', value: Number(v), unit: cp.unit || null, min: cp.min ?? null, max: cp.max ?? null, ok: inRange(cp, v) }
      }
      return { label: cp.label, type: 'bool', answer: v === true }
    })
    submitMut.mutate({ stageNo, items }, { onSuccess: () => onSubmitted?.() })
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* green header */}
        <div className="flex items-start gap-3 bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-4 text-white">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <ShieldCheck size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold leading-tight">Validate machine &amp; sign in</h2>
            <p className="mt-0.5 text-[12.5px] text-emerald-50">
              {stageName || `Stage ${stageNo}`} · Stage {stageNo}{shift ? ` · Shift ${shift}` : ''}
            </p>
          </div>
        </div>

        {/* intro strip */}
        <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-5 py-2.5 text-[12px] font-medium text-amber-800">
          <AlertTriangle size={14} className="shrink-0" />
          Complete this machine validation to start your shift. It is mandatory — you can't proceed until it's submitted.
        </div>

        {/* checkpoints */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          <ol className="divide-y divide-gray-100">
            {checkpoints.map((cp, i) => {
              const v = answers[cp.label]
              const numBad = cp.type === 'number' && v !== '' && v != null && !inRange(cp, v)
              return (
                <li key={i} className="flex items-start gap-3 py-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium leading-snug text-gray-800">{cp.label}</div>
                    {cp.type === 'number' && (
                      <div className="mt-0.5 text-[11px] text-gray-400">
                        Allowed {cp.min}{cp.max != null ? `–${cp.max}` : '+'}{cp.unit ? ` ${cp.unit}` : ''}
                      </div>
                    )}
                  </div>

                  {cp.type === 'number' ? (
                    <div className="flex shrink-0 flex-col items-end">
                      <div className={`flex items-center gap-1 rounded-lg border bg-gray-50 px-2 ${numBad ? 'border-rose-300 ring-1 ring-rose-200' : v !== '' && v != null ? 'border-emerald-300' : 'border-gray-200'}`}>
                        <input
                          value={v ?? ''}
                          onChange={(e) => setAt(cp.label, e.target.value)}
                          inputMode="decimal"
                          placeholder="value"
                          className="h-9 w-20 bg-transparent text-right text-sm outline-none"
                        />
                        {cp.unit && <span className="pr-1 text-[11px] font-medium text-gray-400">{cp.unit}</span>}
                      </div>
                      {numBad && <span className="mt-0.5 text-[10px] font-semibold text-rose-500">out of spec</span>}
                    </div>
                  ) : (
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAt(cp.label, true)}
                        className={`inline-flex h-9 items-center gap-1 rounded-lg border px-3 text-[12px] font-semibold transition ${v === true ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm' : 'border-gray-200 bg-white text-gray-500 hover:border-emerald-300 hover:text-emerald-600'}`}
                      >
                        <Check size={14} /> True
                      </button>
                      <button
                        type="button"
                        onClick={() => setAt(cp.label, false)}
                        className={`inline-flex h-9 items-center gap-1 rounded-lg border px-3 text-[12px] font-semibold transition ${v === false ? 'border-rose-500 bg-rose-500 text-white shadow-sm' : 'border-gray-200 bg-white text-gray-500 hover:border-rose-300 hover:text-rose-600'}`}
                      >
                        <X size={14} /> False
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </div>

        {/* footer */}
        <div className="border-t border-gray-100 px-5 py-3.5">
          {errMsg && <div className="mb-2.5 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700"><AlertTriangle size={14} /> {errMsg}</div>}
          <div className="flex items-center justify-between gap-3">
            <span className={`text-[12.5px] font-medium ${unanswered > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {unanswered > 0
                ? `${unanswered} checkpoint${unanswered > 1 ? 's' : ''} unanswered`
                : 'All checkpoints answered'}
            </span>
            <button
              type="button"
              onClick={submit}
              disabled={unanswered > 0 || submitMut.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-emerald-700 hover:to-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {submitMut.isPending ? <><Loader2 size={16} className="animate-spin" /> Submitting…</> : <><CheckCircle2 size={16} /> Submit check</>}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}