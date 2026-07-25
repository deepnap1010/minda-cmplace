// Minda_frontend/src/cng/components/OperatorLineModal.jsx
import { useState } from "react";
import { X, GitBranch, Loader2, AlertTriangle, Trash2, Plus, HardHat } from "lucide-react";
import {
  useCngLines,
  useCngOperators,
  useCngOperatorLines,
  useSetOperatorLine,
  useDeleteOperatorLine,
} from "../hooks/useCng";

// Which LINE each CNG operator is scoped to. The Employee module still owns the
// account — company, plant, shift and the role that grants stages. This owns the
// orthogonal axis the floor works by: once an operator has a line here, every CNG
// list they see (machines, queue, pipes, dashboard, the "Select line" dropdown)
// is filtered to it, and cutting/starting on another line is refused server-side.
//
// Scoping is OPT-IN: an operator with no row here keeps seeing everything, so
// this can be rolled out one operator at a time. Admins are always unscoped.
export default function OperatorLineModal({ onClose }) {
  const rowsQ = useCngOperatorLines();
  const linesQ = useCngLines();
  const operatorsQ = useCngOperators();
  const save = useSetOperatorLine();
  const del = useDeleteOperatorLine();

  const rows = rowsQ.data?.data || [];
  const lines = linesQ.data?.data || [];
  const operators = operatorsQ.data?.data || [];
  const [pick, setPick] = useState({ userId: "", line: "" });

  const add = () => {
    if (!pick.userId || !pick.line) return;
    save.mutate(pick, { onSuccess: () => setPick({ userId: "", line: "" }) });
  };

  const remove = (r) => {
    if (
      window.confirm(
        `Remove ${r.userName} from ${r.line}? If that is their only line, they go back to seeing every line.`,
      )
    ) {
      del.mutate({ userId: r.userId, line: r.line });
    }
  };

  // Group by operator so a multi-line operator reads as one person, not N rows.
  const byUser = new Map();
  for (const r of rows) {
    if (!byUser.has(r.userId)) byUser.set(r.userId, { ...r, lines: [] });
    byUser.get(r.userId).lines.push(r);
  }
  const grouped = [...byUser.values()];

  const errMsg = save.error?.response?.data?.message || del.error?.response?.data?.message;
  const loading = rowsQ.isLoading || linesQ.isLoading || operatorsQ.isLoading;
  const sel =
    "h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-teal-600 to-teal-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <GitBranch size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Operator lines</h2>
              <p className="text-[11px] text-teal-100">
                Scope an operator to a line — they then see only that line&apos;s work
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <>
              {/* add row */}
              <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Assign a line
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={pick.userId}
                    onChange={(e) => setPick((s) => ({ ...s, userId: e.target.value }))}
                    className={`${sel} min-w-[190px] flex-1`}
                  >
                    <option value="">Select operator…</option>
                    {operators.map((o) => (
                      <option key={o.userId} value={o.userId}>
                        {o.fullName} ({o.userId})
                      </option>
                    ))}
                  </select>
                  <select
                    value={pick.line}
                    onChange={(e) => setPick((s) => ({ ...s, line: e.target.value }))}
                    className={`${sel} min-w-[150px]`}
                  >
                    <option value="">Select line…</option>
                    {lines.map((l) => (
                      <option key={l.name} value={l.name}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={add}
                    disabled={save.isPending || !pick.userId || !pick.line}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {save.isPending ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Plus size={13} />
                    )}{" "}
                    Assign
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-gray-500">
                  An operator can hold more than one line. With no line assigned they see
                  every line — this is opt-in.
                </p>
              </div>

              {errMsg && (
                <div className="mb-3 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>{errMsg}</span>
                </div>
              )}

              {/* matrix */}
              {grouped.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-8 text-center text-sm text-gray-400">
                  No operator is scoped to a line yet — everyone sees every line.
                </div>
              ) : (
                <div className="space-y-2">
                  {grouped.map((g) => (
                    <div
                      key={g.userId}
                      className="rounded-xl border border-gray-200 bg-white px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <HardHat size={15} className="text-gray-400" />
                        <span className="text-[13px] font-semibold text-gray-800">
                          {g.userName}
                        </span>
                        <span className="font-mono text-[11px] text-gray-400">{g.userId}</span>
                        {g.shift && (
                          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10.5px] font-medium text-violet-600">
                            shift {g.shift}
                          </span>
                        )}
                        {!g.userExists && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-700">
                            employee removed
                          </span>
                        )}
                        {g.isAdmin && (
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10.5px] font-medium text-gray-500">
                            admin — always sees all lines
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {g.lines.map((r) => (
                          <span
                            key={r.id}
                            className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 py-0.5 pl-2.5 pr-1 text-[11.5px] font-medium text-teal-700"
                          >
                            {r.line}
                            <button
                              onClick={() => remove(r)}
                              title={`Remove ${r.userName} from ${r.line}`}
                              className="rounded-full p-0.5 text-teal-500 hover:bg-rose-100 hover:text-rose-600"
                            >
                              <Trash2 size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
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