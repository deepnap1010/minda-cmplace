// Minda_frontend/src/cng/components/ReasonConfigModal.jsx
import { useState } from "react";
import { X, Ban, Loader2, AlertTriangle, Trash2, Plus, Pause, Eye, EyeOff } from "lucide-react";
import {
  useCngAllReasons,
  useSaveCngReason,
  useDeleteCngReason,
  useCngStages,
} from "../hooks/useCng";

// The reasons an operator picks when rejecting a pipe or pausing work.
//
// These were free text. That reads as flexible and behaves as a data leak: the
// same fault arrives as "crack", "cracked", "crk" and "CRACK ", so nobody can
// count how often it actually happens — which is the only reason to record it.
//
// A reason can be pinned to one stage or left global. Failure modes are
// station-specific (a bad cut at Pipe Cutting has nothing to do with thread
// damage at Neck Spinning), and a dropdown of twenty irrelevant options gets
// clicked through without reading.
export default function ReasonConfigModal({ onClose }) {
  const listQ = useCngAllReasons();
  const stagesQ = useCngStages();
  const save = useSaveCngReason();
  const del = useDeleteCngReason();

  const [kind, setKind] = useState("reject");
  const [draft, setDraft] = useState({ text: "", stageNo: "" });
  const [err, setErr] = useState("");

  const all = listQ.data?.reasons || [];
  const defaults = listQ.data?.defaults || {};
  const stages = stagesQ.data?.data || [];
  const mine = all.filter((r) => r.kind === kind);

  const stageName = (n) =>
    stages.find((s) => Number(s.stageNo) === Number(n))?.name || `Stage ${n}`;

  const add = () => {
    const text = draft.text.trim();
    if (!text) return;
    setErr("");
    save.mutate(
      { kind, text, stageNo: draft.stageNo || null, active: true, sortOrder: mine.length },
      {
        onSuccess: () => setDraft({ text: "", stageNo: "" }),
        onError: (e) => setErr(e?.response?.data?.message || "Could not save that reason."),
      },
    );
  };

  const toggle = (r) => {
    setErr("");
    save.mutate(
      { id: r.id, kind: r.kind, text: r.text, stageNo: r.stageNo, active: !r.active, sortOrder: r.sortOrder },
      { onError: (e) => setErr(e?.response?.data?.message || "Could not update that reason.") },
    );
  };

  const remove = (r) => {
    if (!window.confirm(`Delete "${r.text}"? Pipes already rejected with it keep their record.`)) return;
    setErr("");
    del.mutate(r.id, { onError: (e) => setErr(e?.response?.data?.message || "Could not delete.") });
  };

  const inp =
    "h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-[13px] outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500";
  const isReject = kind === "reject";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Ban size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Pause &amp; reject reasons</h2>
              <p className="text-[11px] text-rose-100">
                What the operator can pick — so the same fault is always recorded the same way
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {listQ.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <>
              {/* kind tabs */}
              <div className="mb-4 flex gap-1.5">
                {[
                  { k: "reject", label: "Reject", icon: <Ban size={13} /> },
                  { k: "pause", label: "Pause", icon: <Pause size={13} /> },
                ].map((tab) => (
                  <button
                    key={tab.k}
                    onClick={() => setKind(tab.k)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition ${
                      kind === tab.k ? "bg-rose-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {tab.icon} {tab.label}
                  </button>
                ))}
              </div>

              {/* add */}
              <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={draft.text}
                    onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                    onKeyDown={(e) => e.key === "Enter" && add()}
                    placeholder={isReject ? "e.g. Surface crack" : "e.g. Tool change"}
                    className={`${inp} min-w-[200px] flex-1`}
                  />
                  <select
                    value={draft.stageNo}
                    onChange={(e) => setDraft((d) => ({ ...d, stageNo: e.target.value }))}
                    className={`${inp} min-w-[160px]`}
                  >
                    <option value="">Every stage</option>
                    {stages.map((st) => (
                      <option key={st.stageNo} value={st.stageNo}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={add}
                    disabled={save.isPending || !draft.text.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {save.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Add
                  </button>
                </div>
              </div>

              {err && (
                <div className="mb-3 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              {mine.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                  <p className="mb-2 text-[12.5px] font-medium text-gray-600">
                    Nothing set — operators currently see these built-in options:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(defaults[kind] || []).map((d) => (
                      <span
                        key={d}
                        className="rounded-full bg-white px-2.5 py-1 text-[11.5px] text-gray-600 ring-1 ring-gray-200"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[10.5px] text-gray-500">
                    Add one above and the built-ins are replaced by your list.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {mine.map((r) => (
                    <div
                      key={r.id}
                      className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 ${
                        r.active ? "border-gray-200 bg-white" : "border-gray-100 bg-gray-50 opacity-60"
                      }`}
                    >
                      <span className="text-[13px] font-medium text-gray-800">{r.text}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          r.stageNo == null ? "bg-gray-100 text-gray-500" : "bg-violet-50 text-violet-700"
                        }`}
                      >
                        {r.stageNo == null ? "every stage" : stageName(r.stageNo)}
                      </span>
                      {!r.active && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-700">
                          hidden
                        </span>
                      )}
                      <div className="ml-auto flex gap-1">
                        <button
                          onClick={() => toggle(r)}
                          disabled={save.isPending}
                          title={r.active ? "Hide from the operator" : "Show again"}
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40"
                        >
                          {r.active ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          onClick={() => remove(r)}
                          disabled={del.isPending}
                          title="Delete"
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-3 text-[10.5px] leading-relaxed text-gray-500">
                Hiding a reason keeps it out of the operator&apos;s dropdown without touching the pipes
                already recorded against it. The operator always also gets an <b>Other</b> box — without
                it they would pick the nearest wrong reason just to move on, which damages the counts
                more than a typed answer does.
              </p>
            </>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-gray-100 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-3.5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}