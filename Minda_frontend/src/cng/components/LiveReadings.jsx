// Minda_frontend/src/cng/components/LiveReadings.jsx
import { Activity, Radio, TriangleAlert } from "lucide-react";
import { STAGES } from "../data/stages";
import { useCngMachines } from "../hooks/useCng";
import { RingGauge } from "./Gauge";
import { alertFor } from "../data/alertBands";

const ALERT_RED = "#e11d48"; // rose-600 — used for the gauge + accents when in alert

// Live telemetry panel for a station. Renders whatever the machine reports —
// the readings are DYNAMIC: every key the PLC posts to /cng/ingest is shown as
// a radial (speedometer-style) gauge. `stageNo` is 1-based.

// distinct hue per gauge (validated CVD-safe set; cycles if there are many)
const HUES = ["#2a78d6", "#eb6834", "#1baf7a", "#4a3aa7", "#0ea5e9", "#d946ef", "#f59e0b", "#0d9488"];
const LIVE_MS = 20000; // "streaming" if the machine reported within the last 20s

function relTime(ts) {
  if (!ts) return null;
  const m = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// A reading value can arrive as a scalar (220), a [value, unit] pair, or a
// { value, unit } object — normalise all three.
function norm(raw) {
  if (Array.isArray(raw)) return { value: raw[0], unit: raw[1] && raw[1] !== "-" ? String(raw[1]) : "" };
  if (raw && typeof raw === "object") return { value: raw.value ?? raw.v ?? "", unit: raw.unit ?? raw.u ?? "" };
  return { value: raw, unit: "" };
}
const toNum = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function fmt(v) {
  const n = toNum(v);
  if (n == null) return String(v ?? "—");
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(Math.abs(n) < 10 ? 2 : 1);
}

// Full-scale range for the gauge, by sensor kind (so the needle position is
// meaningful). Unknown channels auto-scale to ~1.5× the current value.
function gaugeRange(label, value) {
  const k = String(label).toLowerCase();
  if (k.includes("ihf")) return [0, 1400];
  if (k.includes("spg")) return [0, 1200];
  if (k.includes("o2")) return [0, 10];
  if (k.includes("gas") || k.includes("press") || k.includes("png")) return [0, 3];
  return [0, Math.max(1, (toNum(value) ?? 1) * 1.5)];
}

// Live PLC gauges for ONE machine.
//
// `machineId` (when the station has a Machine selector) pins the panel to exactly
// that machine. Without it we fall back to the first AUTO machine at the stage.
// Previously this did `machines.find(m => m.stageNo === stageNo)` with no type
// filter and no machineId, so on a stage with two machines it silently showed
// whichever happened to come back first — and on a mixed stage it could land on a
// manual machine that has no telemetry at all.
export default function LiveReadings({ stageNo, machineId = null }) {
  const stage = STAGES[stageNo - 1];

  // poll machines so PLC pushes surface within a few seconds
  const machinesQ = useCngMachines({ refetchInterval: 5000 });
  const machines = machinesQ.data?.data || [];
  const isAuto = (m) => (m.type ?? "auto") === "auto";
  const machine = machineId
    ? machines.find((m) => m.id === machineId) || null
    : machines.find((m) => m.stageNo === stageNo && isAuto(m)) ||
      (stage?.mc ? machines.find((m) => m.id === stage.mc) : null) ||
      null;

  const lastValues = machine?.lastValues || null;
  // Fixed operator-facing gauge order: IHF first, SPG Chuck second, then the rest
  // in the order the PLC posted them. Operators read these two constantly, so
  // pinning their positions stops the eye from hunting when the PLC's key order
  // differs between machines/stages. Matched by prefix so every stage lines up
  // the same way — ihf / ihf_temp / ihf_coil all rank 1st, spg_chuk / spg_chuck
  // 2nd. Array.sort is stable, so same-rank gauges keep their natural order.
  const gaugeRank = (label) => {
    const k = String(label).trim().toLowerCase();
    if (k.startsWith("ihf")) return 0;
    if (k.startsWith("spg")) return 1;
    return 2;
  };
  const readings = lastValues
    ? Object.keys(lastValues)
        .filter((k) => !k.startsWith("__")) // hide internal keys (e.g. __reason)
        // Hide control/flag channels that aren't real measurements — always 0/1,
        // pure gauge noise. Narrow, explicit list.
        .filter((k) => !["status", "result"].includes(String(k).trim().toLowerCase()))
        .map((label) => {
          const { value, unit } = norm(lastValues[label]);
          return { label, value, unit };
        })
        .sort((a, b) => gaugeRank(a.label) - gaugeRank(b.label))
    : [];

  const liveMs = machine?.lastSeen ? Date.now() - new Date(machine.lastSeen).getTime() : Infinity;
  const live = liveMs < LIVE_MS;

  // A manual machine never reports telemetry — its values are captured by the
  // operator form on Complete, so there are no gauges to draw here.
  if (machine && !isAuto(machine)) return null;
  // Nothing to show for a station that has never reported telemetry.
  if (!machine && stage?.type !== "auto") return null;

  const updated = relTime(machine?.lastSeen);

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Activity size={18} className="text-blue-600" />
        <h2 className="text-[15px] font-semibold text-gray-900">Live machine readings</h2>
        {(machine?.id || stage?.mc) && (
          <span className="rounded-md bg-gray-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-gray-600">
            {machine?.id || stage?.mc}
          </span>
        )}
        <span className="text-[12px] text-gray-400">{machine?.name || stage?.mn || stage?.n}</span>
        {live ? (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-600">
            <Radio size={12} className="animate-pulse" /> Streaming
            {machine?.current ? <> · <span className="font-mono">{machine.current}</span></> : null}
          </span>
        ) : (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-500">
            <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
            {readings.length ? `Last updated ${updated || "recently"}` : "Awaiting data"}
          </span>
        )}
      </div>

      {readings.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-8 text-center text-sm text-gray-400">
          Awaiting readings from the machine — values appear here as soon as the PLC posts to{" "}
          <span className="font-mono text-gray-500">/cng/ingest</span>.
        </p>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
          {readings.map((r, k) => {
            const baseColor = HUES[k % HUES.length];
            const num = toNum(r.value) ?? 0;
            const [lo, hi] = gaugeRange(r.label, r.value);
            const fraction = clamp((num - lo) / (hi - lo || 1), 0, 1);
            // Alert (red tile) ONLY while the machine is processing a pipe — idle
            // out-of-band readings are not alerts. machine.current = the pipe in work.
            const alert = machine?.current ? alertFor(r.label, r.value) : null;
            const color = alert ? ALERT_RED : baseColor;
            return (
              <div
                key={r.label}
                className={`rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md ${alert ? "border-rose-300 bg-rose-50/60 ring-1 ring-rose-200" : "border-gray-100 bg-white"}`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className={`flex min-w-0 items-center gap-1.5 text-[12px] font-semibold ${alert ? "text-rose-700" : "text-gray-700"}`}>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="truncate" title={r.label}>{r.label}</span>
                  </div>
                  {alert ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-white">
                      <TriangleAlert size={10} /> {alert.level === "high" ? "High" : "Low"}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded bg-gray-50 px-1.5 py-0.5 text-[9.5px] font-medium text-gray-400">
                      {r.unit || "—"}
                    </span>
                  )}
                </div>

                <RingGauge
                  fraction={fraction}
                  value={num}
                  color={color}
                  running={live}
                  size={134}
                  thickness={12}
                  format={fmt}
                  numClass={`font-mono text-[26px] font-bold leading-none tabular-nums ${alert ? "text-rose-700" : "text-gray-900"}`}
                >
                  {r.unit && <span className={`mt-0.5 text-[10px] font-medium ${alert ? "text-rose-400" : "text-gray-400"}`}>{r.unit}</span>}
                </RingGauge>

                <div className="-mt-2 flex justify-between px-6 font-mono text-[9px] text-gray-400">
                  <span>{lo}</span>
                  <span>{hi}</span>
                </div>

                {alert ? (
                  <div className="mt-1.5 flex items-center justify-center gap-1 text-center text-[9.5px] font-semibold text-rose-600">
                    <TriangleAlert size={10} className="shrink-0" /> {alert.message}
                  </div>
                ) : (
                  <div className="mt-1.5 flex items-center justify-center gap-1 text-[9px] font-medium text-gray-400">
                    {live ? (
                      <><span className="h-1 w-1 animate-pulse rounded-full" style={{ background: color }} /> live</>
                    ) : (
                      "last value"
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}