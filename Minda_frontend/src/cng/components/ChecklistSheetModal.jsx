// Minda_frontend/src/cng/components/ChecklistSheetModal.jsx
import { useState } from "react";
import { X, ClipboardList, Loader2, Download, ChevronDown, ChevronRight, CheckCircle2, XCircle } from "lucide-react";
import { useCngChecklists, downloadChecklistSheet } from "../hooks/useCng";

// The shift-start checklist submissions, in the browser — the SAME rows the
// .xlsx export contains, from the same server-side builder, so the screen and
// the sheet can never tell different stories. Download stays one click away.
export default function ChecklistSheetModal({ onClose }) {
  const q = useCngChecklists();
  const rows = q.data?.data || [];
  const [open, setOpen] = useState(null); // row id whose items are expanded
  const [downloading, setDownloading] = useState(false);

  const doDownload = async () => {
    setDownloading(true);
    try {
      await downloadChecklistSheet();
    } finally {
      setDownloading(false);
    }
  };

  // Render one item's answer exactly the way the sheet does: numbers with their
  // unit, yes/no as True/False, and a loud flag when it was out of spec.
  const answer = (it) =>
    it.type === "number" ? `${it.value ?? "—"}${it.unit ? " " + it.unit : ""}` : it.answer ? "True" : "False";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* header */}
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ClipboardList size={17} />
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">Checklist submissions</h2>
              <p className="text-[11.5px] text-gray-500">
                Shift-start machine validation · same rows as the Excel sheet
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={doDownload}
              disabled={downloading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} .xlsx
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* body */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {q.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-[13px] text-gray-500">
              <Loader2 size={15} className="animate-spin" /> Loading…
            </div>
          ) : rows.length === 0 ? (
            <p className="py-14 text-center text-[13px] text-gray-500">
              No checklist submissions yet — operators fill one at the start of their shift.
            </p>
          ) : (
            <table className="w-full text-left text-[12.5px]">
              <thead className="sticky top-0 bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Submitted at</th>
                  <th className="px-3 py-2.5 font-semibold">Operator</th>
                  <th className="px-3 py-2.5 font-semibold">Stage</th>
                  <th className="px-3 py-2.5 font-semibold">Shift</th>
                  <th className="px-3 py-2.5 font-semibold">Result</th>
                  <th className="px-3 py-2.5 font-semibold">Items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => {
                  const expanded = open === r.id;
                  const bad = (r.items || []).filter((it) => it.ok === false).length;
                  return [
                    <tr key={r.id} className="hover:bg-gray-50/70">
                      <td className="whitespace-nowrap px-4 py-2.5 text-gray-700">
                        {r.submittedAt ? new Date(r.submittedAt).toLocaleString("en-IN") : "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-medium text-gray-800">{r.operator || "—"}</span>
                        {r.empCode && <span className="ml-1.5 text-[11px] text-gray-400">{r.empCode}</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-gray-600">
                        {r.stageNo ? `S${r.stageNo} · ${r.stageName}` : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-gray-600">{r.shift || "—"}</td>
                      <td className="px-3 py-2.5">
                        {r.passed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 size={11} /> PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                            <XCircle size={11} /> FAIL
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => setOpen(expanded ? null : r.id)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold text-indigo-600 hover:bg-indigo-50"
                        >
                          {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                          {(r.items || []).length} item{(r.items || []).length === 1 ? "" : "s"}
                          {bad > 0 && (
                            <span className="rounded bg-rose-100 px-1.5 text-[10px] font-bold text-rose-700">
                              {bad} out of spec
                            </span>
                          )}
                        </button>
                      </td>
                    </tr>,
                    expanded && (
                      <tr key={r.id + "-items"} className="bg-indigo-50/30">
                        <td colSpan={6} className="px-6 py-2.5">
                          <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                            {(r.items || []).map((it, i) => (
                              <li key={i} className="flex items-baseline justify-between gap-3 text-[12px]">
                                <span className="text-gray-600">{it.label}</span>
                                <span
                                  className={`font-mono font-semibold ${
                                    it.ok === false ? "text-rose-600" : "text-gray-800"
                                  }`}
                                >
                                  {answer(it)}
                                  {it.ok === false && " ⚠"}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}