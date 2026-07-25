// Minda_frontend/src/cng/pages/CngLiveProcessing.jsx
import { useState, useMemo, useEffect, useRef, createElement } from "react";
import { useSearchParams } from "react-router-dom";
import { useLogin } from "../../hooks/useLogin";
import { cngAllowedStages } from "../../utils/auth";
import {
  Cylinder,
  X,
  Play,
  Gauge,
  CheckCircle2,
  Cpu,
  HardHat,
  Scissors,
  Loader2,
  AlertTriangle,
  Ban,
  ClipboardList,
  CornerDownRight,
  ChevronRight,
  RotateCw,
  RefreshCw,
  Cog,
  Tag,
  CircleDot,
  Hash,
  ShieldCheck,
  Flame,
  Wrench,
  Hand,
  Eye,
  Download,
  Pause as PauseIcon,
} from "lucide-react";
import { STAGES, TOTAL_STAGES, CUTTING_FORM } from "../data/stages";
import {
  useCngCylinders,
  useCngStageHistory,
  useCngStageQueue,
  useCngNextSerial,
  useCngSerialConfig,
  useCngLines,
  useCngMachines,
  useCngStages,
  useClaimQueue,
  usePauseStage,
  useResumeStage,
  useReleaseQueue,
  useMyAssignment,
  useCngReasons,
  useSwitchCngOperation,
  useStartPipe,
  useStartStage,
  useCompleteStage,
  useRejectStage,
  useCngChecklistStatus,
  useCngBladeStatus,
  useLogBladeChange,
  downloadBladeChecksheet,
  useCngCurrentShift,
} from "../hooks/useCng";
import { forLine, activeLineNames } from "../lib/lines";
import { ago } from "../lib/format";

// The spinning operations = the auto (machine) stages. A spinning machine can be
// switched between them (Bottom Spinning ↔ Neck Spinning) to share the load.
// The line is served by GET /cng/stages now, so NOTHING here may derive from
// STAGES eagerly — a module-scope const evaluates once at import, while the cache
// still holds the seed, and would freeze the line at 5 stages forever. (That is
// exactly why a newly added stage 6 showed on the dashboard but not here.)
// These read lazily on each call, so they follow the live binding in data/stages.js.
const autoStageNos = () => STAGES.map((s, i) => (s.type === "auto" ? i + 1 : null)).filter(Boolean);
const stageShortName = (no) => STAGES[no - 1]?.n?.trim() || `Stage ${no}`;
import LiveReadings from "../components/LiveReadings";
import StageAnimation from "../components/StageAnimation";
import ChecklistModal from "../components/ChecklistModal";

// Icons come from cng_stage.icon_key. The old positional array only had 5 entries,
// so any stage the admin added fell off the end.
const ICON_BY_KEY = {
  scissors: Scissors,
  "rotate-cw": RotateCw,
  cog: Cog,
  tag: Tag,
  "refresh-cw": RefreshCw,
  flame: Flame,
  gauge: Gauge,
  wrench: Wrench,
};
// Line names are compared case-insensitively and trimmed. The registry has been
// filled by different people over time, so the SAME line exists as "Line 1" on
// the pipes and "LINE 1" on the machines. SQL Server's default collation is
// case-insensitive, so the server matched them and these JS comparisons did not —
// the mismatch showed up as a station with no machines, a blade banner that
// vanished, or a queue that filtered everything out, with nothing explaining why.
const sameLine = (a, b) =>
  String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

const stageIcon = (no) => ICON_BY_KEY[STAGES[no - 1]?.icon] || CircleDot;
// Stage glyph. stageIcon() is a lookup into a static map, not a component
// factory, but assigning its result to a capitalized local and rendering it as
// JSX reads to react-hooks/static-components like a component built during
// render. Declaring this at module scope and resolving through createElement
// says what is actually happening and keeps the rule satisfied.
const StageGlyph = ({ stageNo, ...props }) => createElement(stageIcon(stageNo), props);

/* ------- pipeline geometry (single row, however many stages there are) ------ */
// Computed per render from the live stage count — POS used to be a module-scope
// Array.from({ length: TOTAL_STAGES }), frozen at import.
const VB_W = 1000,
  VB_H = 150,
  PADX = 78,
  Y = 56;
// n = 1 would divide by zero; a single node just sits at the left pad.
const nodeX = (i, n) => (n <= 1 ? PADX : PADX + i * ((VB_W - 2 * PADX) / (n - 1)));
const posFor = (n) =>
  Array.from({ length: n }, (_, i) => ({
    xp: (nodeX(i, n) / VB_W) * 100,
    yp: (Y / VB_H) * 100,
    x: nodeX(i, n),
  }));
const STYLES = `@keyframes cngpulse{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:0;transform:scale(1.9)}}`;

// preview the composed Pipe ID for the form: Pipecutting1-60-V40959
const machineSlug = (m) =>
  `Pipecutting${(String(m || "").match(/(\d+)/) || [])[1] || "1"}`;
const trip = (p, keys) =>
  keys
    .map((k) => p[k])
    .filter((v) => v != null)
    .join(" / ");

// Heat number persists across submits + page reloads (operator can still edit it).
const HEAT_KEY = "cng_cut_heat";
const readHeat = () => {
  try {
    return localStorage.getItem(HEAT_KEY) || "";
  } catch {
    return "";
  }
};
const saveHeat = (v) => {
  try {
    localStorage.setItem(HEAT_KEY, v);
  } catch {
    /* ignore */
  }
};

export default function CngLiveProcessing() {
  const [params, setParams] = useSearchParams();
  // Subscribe to the line. The hook also mirrors it into the data/stages.js cache,
  // which is what the lazy helpers here (stageIcon, autoStageNos, stageShortName)
  // and lib/status.js read. Without this subscription nothing would re-render when
  // the line loads and the page would sit on the 5 seed stages.
  const stagesQ = useCngStages();
  const line = stagesQ.data?.data || [];
  const listQuery = useCngCylinders({ limit: 200 });
  const cylinders = listQuery.data?.data || [];
  const [stageNo, setStageNo] = useState(() => {
    const s = Number(params.get("stage"));
    return Number.isInteger(s) && s >= 1 && s <= STAGES.length ? s : 1;
  });
  // Did the URL name a stage? That is an explicit choice — a bookmark, or the
  // "go to my station" link — and it must win over the auto-landing below.
  const askedForStage = useRef(Number.isInteger(Number(params.get("stage"))));
  // Auto-landing happens once. Without the latch, every refetch of the
  // assignment query would yank an operator who had deliberately navigated to
  // another station back to their own, mid-task.
  const landed = useRef(false);
  const [reject, setReject] = useState(null);
  // The machine the operator picked at the station — drives which machine's
  // gauges LiveReadings draws. Reset on stage change, otherwise switching
  // stations would keep pinning the gauges to the previous stage's machine.
  const [liveMachine, setLiveMachine] = useState(null);
  useEffect(() => {
    setLiveMachine(null);
  }, [stageNo]);

  // RBAC: a role scoped to one station ("/cng/live/N") may only operate that
  // stage. `allowed` = "all" | [stageNo…]; restricted when it's a subset.
  // Where the logged-in person is planned (admin's Operators matrix) + who they
  // are. Powers the "your station" banner here, the machine pre-select in
  // StageStation, and the operator pre-fill in CuttingForm — one cached query.
  const myQ = useMyAssignment();
  const myAssigns = myQ.data?.assignments || [];
  const myShift = myQ.data?.me?.shift || null;
  // Open on the operator's OWN station. Landing on stage 1 and offering a "go to
  // my station" link made every operator start each shift one click away from
  // their work, at a station that isn't theirs — and for a scoped operator that
  // first screen is read-only, so it looks like the app is broken. Their station
  // is knowable, so the console opens there.
  useEffect(() => {
    if (landed.current || askedForStage.current) return;
    const mine = myQ.data?.assignments || [];
    if (!mine.length) return;
    landed.current = true;
    const first = mine.map((a) => a.stageNo).filter((n) => n != null).sort((a, b) => a - b)[0];
    if (first && first !== stageNo) setStageNo(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myQ.data]);

  const { logedinUser } = useLogin();
  // OPERABLE = role grants ∪ assigned machines' stages — the same union the
  // server enforces (userOperableStages). An assignment is a per-user grant:
  // the admin standing you at a machine is what opens that stage for you, with
  // the role untouched. 'all' (admin / "/cng/live") short-circuits.
  const allowed = useMemo(() => {
    const base = cngAllowedStages(logedinUser?.data);
    if (base === "all") return "all";
    const mine = (myQ.data?.assignments || [])
      .map((a) => a.stageNo)
      .filter((n) => n != null);
    return [...new Set([...(Array.isArray(base) ? base : []), ...mine])].sort((a, b) => a - b);
  }, [logedinUser?.data, myQ.data]);
  // FAIL-CLOSED. `allowed` is 'all' (admin / "/cng/live" grant) or an array of
  // stage numbers — and an EMPTY array must mean "no station at all", not
  // "every station". The old `allowed.length > 0` test made a missing/empty
  // grant open the whole line: exactly the person the RBAC knows least about
  // got the most access. In doubt, the lock wins.
  const restricted = allowed !== "all";
  const stageOk = (n) => allowed === "all" || (Array.isArray(allowed) && allowed.includes(n));
  const noStationAccess = restricted && Array.isArray(allowed) && allowed.length === 0;

  const selectStage = (n) => {
    // Every stage is VIEWABLE — an operator needs to see what is coming down the
    // line and what is backed up behind them. Only OPERATING is gated: a station
    // that isn't theirs opens read-only (see `readOnly` below). Blocking the click
    // outright hid the line from the people running it.
    setStageNo(n);
    const next = new URLSearchParams(params);
    next.set("stage", String(n));
    setParams(next, { replace: true });
  };

  // Once permissions resolve, snap to an allowed stage if the current one isn't.
  useEffect(() => {
    // `allowed` is 'all' or an array now; only snap when there IS somewhere to
    // snap to — with zero grants, allowed[0] is undefined and selectStage(undefined)
    // would park the console on a stage that doesn't exist.
    if (Array.isArray(allowed) && allowed.length > 0 && !allowed.includes(stageNo)) selectStage(allowed[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restricted, allowed]);

  const occupancy = useMemo(() => {
    const c = Array(STAGES.length).fill(0);
    for (const cyl of cylinders)
      if (cyl.status === "live") c[cyl.done] = (c[cyl.done] || 0) + 1;
    return c;
  }, [cylinders]);

  const liveCount = cylinders.filter((c) => c.status === "live").length;

  // Shift-start machine validation. A single-stage operator must pass their
  // machine checklist before the station is usable — once per shift. Admins and
  // supervisors are never gated (status.required is false for them).
  const checkStatus = useCngChecklistStatus();
  const gate = checkStatus.data;
  if (gate?.required) {
    return (
      <div className="min-h-full bg-gray-50">
        <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-semibold text-gray-900">
            Live Processing
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-gray-500">
            <ShieldCheck size={15} className="text-emerald-600" />
            Complete your shift-start machine validation to begin working this
            shift.
          </p>
        </div>
        <ChecklistModal
          stageNo={gate.stageNo}
          stageName={gate.stageName}
          shift={gate.shift}
          onSubmitted={() => checkStatus.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-gray-50">
      <style>{STYLES}</style>
      <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
        <div className="mb-4">
          <h1 className="text-2xl font-semibold text-gray-900">
            Live Processing
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Cut pipes at Pipe Cutting and send them ahead freely — each station
            queues them and works{" "}
            <span className="font-medium text-gray-600">
              one at a time, oldest first
            </span>
            .
          </p>
        </div>

        {noStationAccess ? (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] font-medium text-rose-700">
            <HardHat size={15} className="shrink-0" />
            Your role has no station permission — ask the admin to grant /cng/live (all
            stations) or /cng/live/N in User Role. Every station is locked until then.
          </div>
        ) : restricted && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-[12.5px] font-medium text-blue-700">
            <HardHat size={15} className="shrink-0" />
            You're assigned to{" "}
            {allowed
              .map((n) => `Stage ${n} · ${STAGES[n - 1]?.n}`)
              .join(", ")}{" "}
            — other stations are locked for your role.
          </div>
        )}

        {/* Planning banner: the admin assigned this person a machine. One tap
            takes them there; it never blocks working elsewhere (records are
            stamped from the session either way). */}
        {myAssigns.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-[12.5px] font-medium text-violet-800">
            <HardHat size={15} className="shrink-0" />
            <span>
              Your station{myAssigns.length > 1 ? "s" : ""}:{" "}
              {myAssigns
                .map((a) => `${a.machineName} (Stage ${a.stageNo ?? "?"}${a.line ? ` · ${a.line}` : ""})`)
                .join(", ")}
              {myShift ? <span className="text-violet-600/80"> · shift {myShift}</span> : null}
            </span>
            {myAssigns[0]?.stageNo && myAssigns[0].stageNo !== stageNo && (
              <button
                onClick={() => selectStage(myAssigns[0].stageNo)}
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-violet-700"
              >
                Go to my station →
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_460px]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="mb-2 flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold text-gray-800">
                  Line overview
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-600">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />{" "}
                  {liveCount} in the line
                </span>
              </div>
              <Pipeline
                occupancy={occupancy}
                selected={stageNo}
                onSelect={selectStage}
                canSelect={stageOk}
              />
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-gray-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Has
                  pipes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />{" "}
                  Empty
                </span>
                <span className="ml-auto text-gray-400">
                  Click a stage to operate it
                </span>
              </div>
              <StageAnimation
                stageNo={stageNo}
                animationKey={line.find((x) => x.stageNo === stageNo)?.animationKey || null}
                title={stageShortName(stageNo)}
              />
            </div>
            {/* Live gauges now sit directly under the process-view animation so
                the operator sees the machine's real-time readings without
                scrolling. Follows the machine the operator picked; without a
                pick it falls back to the first AUTO machine at the stage (and
                renders nothing for a manual one). */}
            <LiveReadings stageNo={stageNo} machineId={liveMachine} />
          </div>

          <StationConsole
            stageNo={stageNo}
            onReject={(pipeId) => setReject({ pipeId, stageNo })}
            onMachineChange={setLiveMachine}
            readOnly={!stageOk(stageNo)}
          />
        </div>

        {/* Recently-cleared history runs full width along the bottom (where the
            gauges used to live). */}
        <RecentlyCut stageNo={stageNo} />
      </div>

      {reject && (
        <RejectModal
          pipeId={reject.pipeId}
          stageNo={reject.stageNo}
          onClose={() => setReject(null)}
        />
      )}
    </div>
  );
}

/* ============================ pipeline row ============================ */
function Pipeline({ occupancy, selected, onSelect, canSelect }) {
  // Geometry follows the live line — a stage the admin appends gets a node.
  const POS = posFor(STAGES.length);
  const basePts = POS.map((p) => `${p.x},${Y}`).join(" ");
  return (
    <div
      className="relative w-full"
      style={{ aspectRatio: `${VB_W} / ${VB_H}` }}
    >
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <polyline
          points={basePts}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {STAGES.map((stg, idx) => {
        const stageNo = idx + 1;
        const count = occupancy[idx] || 0;
        const isSel = stageNo === selected;
        const active = count > 0;
        const locked = canSelect && !canSelect(stageNo);
        return (
          <button
            key={stageNo}
            onClick={() => onSelect(stageNo)}
            style={{ left: POS[idx].xp + "%", top: POS[idx].yp + "%" }}
            className={`group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none ${locked ? "opacity-60" : ""}`}
            title={
              locked
                ? `Stage ${stageNo} · ${stg.n} — view only (not your station)`
                : `Stage ${stageNo} · ${stg.n}`
            }
          >
            <span className="relative flex flex-col items-center">
              {count > 0 && (
                <span
                  className="absolute top-0.5 h-10 w-10 rounded-full bg-blue-400"
                  style={{ animation: "cngpulse 1.8s ease-out infinite" }}
                />
              )}
              <span
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 shadow-sm transition-transform ${active ? "border-blue-700 bg-blue-600 text-white" : "border-gray-300 bg-white text-gray-400"} ${isSel ? "scale-110 ring-2 ring-gray-900 ring-offset-2" : "group-hover:scale-110"}`}
              >
                <StageGlyph stageNo={stageNo} size={16} strokeWidth={2.2} />
                <span
                  className={`absolute -left-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[8.5px] font-extrabold shadow ring-1 ${active ? "text-blue-600 ring-blue-200" : "text-gray-400 ring-gray-200"}`}
                >
                  {stageNo}
                </span>
                {count > 0 && (
                  <span className="absolute -bottom-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-white ring-2 ring-white">
                    {count}
                  </span>
                )}
              </span>
              <span
                className={`mt-2 max-w-[90px] text-center text-[9.5px] font-semibold leading-tight ${active ? "text-blue-700" : "text-gray-400"}`}
              >
                {stg.n}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================ station console ============================ */
function StationConsole({ stageNo, onReject, onMachineChange, readOnly = false }) {
  const s = STAGES[stageNo - 1];
  const isCutting = stageNo === 1;
  return (
    <div className="flex flex-col rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-gray-100 p-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
          <StageGlyph stageNo={stageNo} size={20} strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-gray-400">
            Station · Stage {stageNo}/{TOTAL_STAGES}
          </div>
          <h2 className="truncate text-lg font-semibold leading-tight text-gray-900">
            {s.n}
          </h2>
          <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-gray-500">
            {s.type === "auto" ? (
              <>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-gray-700">
                  <Gauge size={11} className="text-gray-400" />
                  {s.mc}
                </span>
                <span className="truncate">{s.mn}</span>
              </>
            ) : (
              <span className="truncate">Manual station · operator entry</span>
            )}
            <span
              className={`ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold ${s.type === "auto" ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-700"}`}
            >
              {s.type === "auto" ? (
                <>
                  <Cpu size={9} /> IoT
                </>
              ) : (
                <>
                  <HardHat size={9} /> MANUAL
                </>
              )}
            </span>
          </div>
        </div>
      </div>
      <div className="p-4">
        {readOnly && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
            <Eye size={14} className="mt-0.5 shrink-0 text-slate-400" />
            <span>
              <b>View only</b> — this isn&apos;t your station. You can watch the queue and
              readings here; starting, completing and rejecting stay with its operator.
            </span>
          </div>
        )}
        {isCutting ? (
          readOnly ? null : <CuttingForm />
        ) : (
          <StageStation stageNo={stageNo} onReject={onReject} onMachineChange={onMachineChange} readOnly={readOnly} />
        )}
      </div>
    </div>
  );
}

/* ---------------- Recently-cut log (read-only, scrollable) ---------------- */
// Cutting completes on submit and the pipe goes straight to Bottom Spinning, so
// this is just a record of what was cut. Fixed height, scrolls vertically.
// Pipes that PASSED the current stage — this station's own recently-cleared
// list (last 5), not the whole line. Click a row to see the values that pipe
// recorded HERE (IHF Peak, SPG Chuck, averages, any operator entries). This is
// the per-stage history: at Bottom Spinning you see Bottom Spinning results, at
// Neck Spinning you see Neck Spinning results.
function RecentlyCut({ stageNo }) {
  const q = useCngStageHistory(stageNo, { limit: 5 });
  const pipes = q.data?.data || [];
  const [open, setOpen] = useState(null); // pipeId whose recorded values are shown
  const stageName = stageShortName(stageNo);

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <ClipboardList size={15} className="text-blue-600" />
        <h2 className="text-[15px] font-semibold text-gray-900">
          Recently cleared · {stageName}
        </h2>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 font-mono text-[10px] text-gray-500">
          last {pipes.length}
        </span>
      </div>

      {q.isLoading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      ) : pipes.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-8 text-center text-sm text-gray-400">
          <CornerDownRight size={20} className="mx-auto mb-1.5 text-gray-300" />{" "}
          No pipes have passed {stageName} yet.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {pipes.map((p) => {
            const isOpen = open === p.pipeId;
            const entries = Object.entries(p.recorded || {});
            return (
              <div
                key={p.pipeId}
                className="overflow-hidden rounded-xl border border-gray-100"
              >
                <button
                  onClick={() => setOpen(isOpen ? null : p.pipeId)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-gray-50"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-[12px] font-semibold text-gray-800">
                      {p.pipeId}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-gray-500">
                      {p.model && <span>{p.model}</span>}
                      {p.line && <span>· {p.line}</span>}
                      {p.heat && <span>· Heat {p.heat}</span>}
                      {p.operatorId && (
                        <span className="inline-flex items-center gap-0.5">
                          · <HardHat size={9} /> {p.operatorId}
                        </span>
                      )}
                      {p.completedAt && (
                        <span>· {relClearedTime(p.completedAt)}</span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    size={15}
                    className={`shrink-0 text-gray-400 transition-transform ${isOpen ? "rotate-90" : ""}`}
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-gray-100 bg-gray-50/60 px-3 py-3">
                    {entries.length === 0 ? (
                      <p className="text-[11px] text-gray-400">
                        No values were recorded for this pipe at {stageName}.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {entries.map(([label, val]) => {
                          const v = Array.isArray(val) ? val[0] : val;
                          const unit = Array.isArray(val) ? val[1] || "" : "";
                          return (
                            <div
                              key={label}
                              className="rounded-lg border border-gray-100 bg-white px-2.5 py-1.5"
                            >
                              <div className="truncate text-[9.5px] font-medium uppercase tracking-wide text-gray-400">
                                {label}
                              </div>
                              <div className="mt-0.5 font-mono text-[13px] font-semibold text-gray-800">
                                {v}
                                {unit ? (
                                  <span className="ml-0.5 text-[10px] font-normal text-gray-400">
                                    {unit}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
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

// Short "time ago" for the cleared list (e.g. "3m ago", "just now").
function relClearedTime(iso) {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return "just now";
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// Pipe Cutting form validation — every field is mandatory with a sane value.
// Length/Thickness (A/B/C) and Diameter must be numbers > 0; Taper >= 0;
// Heat + Operator non-empty; the dropdowns always carry a value (defensive).
// One value against a {min,max}. Both bounds independently optional; a blank
// value is the "required" check's problem, not this one.
// Mirrors checkRange() in cng.service.js — the server refuses the same values on
// submit, so this is the operator's warning, not the rule. If you change the
// comparison here, change it there.
function rangeErr(label, raw, range, unit = "") {
  if (!range || typeof range !== "object") return null;
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return null;
  const b = (x) => (x == null || String(x).trim() === "" || !Number.isFinite(Number(x)) ? null : Number(x));
  const lo = b(range.min);
  const hi = b(range.max);
  const u = unit ? ` ${unit}` : "";
  if (lo != null && n < lo) return `${label} must be at least ${lo}${u}`;
  if (hi != null && n > hi) return `${label} must be at most ${hi}${u}`;
  return null;
}

// `limits` = the selected model's cut ranges (cng_serial_config.limits). A model
// with none set is unchecked and everything passes, so limits can be rolled out
// one model at a time without stopping the line.
function validateCut(v, limits = {}) {
  const e = {};
  const num = (k, label, allowZero = false) => {
    const raw = String(v[k] ?? "").trim();
    if (!raw) {
      e[k] = `${label} is required`;
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      e[k] = `${label} must be a number`;
      return;
    }
    if (allowZero ? n < 0 : n <= 0)
      e[k] = `${label} must be ${allowZero ? "0 or more" : "greater than 0"}`;
  };
  // Range checks, layered on AFTER the required/number checks below so a blank
  // field reads "is required" rather than "must be at least 1200".
  const range = (k, label, r, unit) => {
    if (e[k]) return; // already has a more basic problem
    const msg = rangeErr(label, v[k], r, unit);
    if (msg) e[k] = msg;
  };
  const heat = String(v.heat ?? "").trim();
  if (!heat) e.heat = "Heat number is required";
  else if (!/^[A-Za-z0-9-]{2,20}$/.test(heat))
    e.heat = "Use 2–20 letters/digits";
  ["lengthA", "lengthB", "lengthC"].forEach((k) =>
    num(k, `Length ${k.slice(-1)}`),
  );
  ["thicknessA", "thicknessB", "thicknessC"].forEach((k) =>
    num(k, `Thickness ${k.slice(-1)}`),
  );
  num("taper", "Taper", true);
  num("diameter", "Diameter");

  // Per-model limits. Length/thickness are three readings of ONE dimension, so
  // all three points are checked against the same range.
  ["lengthA", "lengthB", "lengthC"].forEach((k) =>
    range(k, `Length ${k.slice(-1)}`, limits.length, "mm"),
  );
  ["thicknessA", "thicknessB", "thicknessC"].forEach((k) =>
    range(k, `Thickness ${k.slice(-1)}`, limits.thickness, "mm"),
  );
  range("taper", "Taper", limits.taper);
  range("diameter", "Diameter", limits.diameter, "mm");

  // Operator is optional — no validation on assignedOperator.
  ["model", "machine", "materialSize", "shift", "line"].forEach((k) => {
    if (!String(v[k] ?? "").trim()) e[k] = "Required";
  });
  return e;
}

function CuttingForm() {
  const myQ = useMyAssignment();
  // "Assign to operator" pre-fills with the LOGGED-IN person — the label and
  // the stamped operator_id then name the same human, which is the simplest
  // story a record can tell. Falls back to user_id because the seeded admin
  // has no full_name (a blank greeting was the tell). Fills once, only into an
  // empty field: anything the operator types stands.
  const prefilledOp = useRef(false);
  useEffect(() => {
    const me = myQ.data?.me;
    const nm = me?.fullName || me?.userId;
    if (!nm || prefilledOp.current) return;
    prefilledOp.current = true;
    setVals((s0) => (s0.assignedOperator ? s0 : { ...s0, assignedOperator: nm }));
  }, [myQ.data]);
  const startMut = useStartPipe();
  const [vals, setVals] = useState(() => ({
    heat: readHeat(),
    model: CUTTING_FORM.models[0].value,
    machine: CUTTING_FORM.machines[0],
    lengthA: "",
    lengthB: "",
    lengthC: "",
    thicknessA: "",
    thicknessB: "",
    thicknessC: "",
    taper: "",
    diameter: "",
    materialSize: CUTTING_FORM.materialSizes[0],
    shift: CUTTING_FORM.shifts[0],
    line: CUTTING_FORM.lines[0],
    assignedOperator: "",
  }));
  const [done, setDone] = useState(null);
  const [errors, setErrors] = useState({});
  // per-model serial preview (each model has its own sequence)
  const nextSerial = useCngNextSerial(vals.model);
  const set = (k, v) => {
    setVals((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e)); // clear a field's error as it's edited
  };
  const setHeat = (v) => {
    set("heat", v);
    saveHeat(v);
  }; // keep heat across reload + submit
  // Models / lines / machines all come from the server registries (plant-admin
  // managed); fall back to the built-in lists while loading / if none configured.
  const serialCfgQ = useCngSerialConfig();
  const linesQ = useCngLines();
  const machinesQ = useCngMachines();
  // Lines: the admin-defined active lines, else the built-in fallback.
  const lineNames = activeLineNames(linesQ.data?.data);
  const lines = lineNames.length ? lineNames : CUTTING_FORM.lines;
  // Use the server registry once it has loaded (even if empty → no models to cut).
  // Fall back to the built-in list only while the request is still in flight.
  const cfgRows = serialCfgQ.data?.data;
  const allModels = Array.isArray(cfgRows)
    ? cfgRows.map((r) => ({
        value: r.model,
        label: `${r.model} L`,
        prefix: r.prefix,
        line: r.line ?? null,
        // Per-model cut limits. Carried through so the operator sees the range
        // before submitting — the server re-checks on cut, this is not the rule.
        limits: r.limits || {},
        // Admin-managed material sizes for this model. The server already
        // substitutes the plant defaults for a model with no list of its own, so
        // whatever arrives here is exactly what it will accept on submit.
        materialSizes: r.materialSizes || [],
      }))
    : CUTTING_FORM.models;
  // Only the models for the selected line (shared models show under every line).
  const models = forLine(allModels, vals.line);
  // Pipe-Cutting (stage 1) machines from the registry, scoped to the selected
  // line; fall back to the built-in list if none is registered.
  const machineRows = (machinesQ.data?.data || []).filter((m) => m.stageNo === 1);
  const lineMachines = forLine(machineRows, vals.line).map((m) => m.name || m.id);
  const machines = lineMachines.length ? lineMachines : CUTTING_FORM.machines;
  // if the selected line disappeared from the registry, snap to the first one
  useEffect(() => {
    if (lines.length && !lines.includes(vals.line)) {
      setVals((s) => ({ ...s, line: lines[0] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesQ.data]);
  // Keep the selected model valid for the selected line — and CLEAR it when the
  // line has none.
  //
  // This was guarded by `models.length &&`, so a line with no eligible models left
  // the previous line's model selected. The dropdown rendered blank (no matching
  // <option>) while vals.model still held it, validateCut saw a non-empty model
  // and passed, and the operator could cut a model-60 pipe on a line model 60 is
  // not configured for — burning that model's serial, with the UI showing nothing.
  // Line-scoping models is pointless if switching away silently keeps the old one.
  useEffect(() => {
    if (!models.some((m) => m.value === vals.model)) {
      setVals((s) => ({ ...s, model: models[0]?.value ?? "" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialCfgQ.data, vals.line]);
  // keep the machine valid for the current line
  useEffect(() => {
    if (machines.length && !machines.includes(vals.machine)) {
      setVals((s) => ({ ...s, machine: machines[0] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machinesQ.data, vals.line]);
  // The registry row for the selected model. The built-in list is a fallback for
  // the in-flight request ONLY — allModels already returns [] once the registry has
  // loaded and holds nothing for this line. Falling through to CUTTING_FORM.models[0]
  // here re-introduced a phantom: with no eligible models the form still previewed
  // "Pipecutting01-60-V4005" using the hardcoded 60/V, so a station with nothing to
  // cut looked ready to cut.
  const modelCfg = models.find((m) => m.value === vals.model) || models[0] || null;
  const noModels = !modelCfg;
  // Material sizes come from the model's registry row (admin-managed). The
  // built-in list is only an offline fallback for the moment before the registry
  // loads — the server sends the plant defaults for any model without its own
  // list, and re-checks the submitted value, so this can never widen what is
  // actually allowed.
  const materialSizes = modelCfg?.materialSizes?.length
    ? modelCfg.materialSizes
    : CUTTING_FORM.materialSizes;
  // Switching model can strand a size the new model doesn't offer; snap to its
  // first, so the operator never submits a value the server will refuse.
  useEffect(() => {
    if (materialSizes.length && !materialSizes.includes(vals.materialSize)) {
      setVals((v) => ({ ...v, materialSize: materialSizes[0] }));
    }
  }, [materialSizes, vals.materialSize]);
  // serial = the model's own next number + its prefix (both from the registry)
  const serial =
    nextSerial.data?.serialNumber ||
    (nextSerial.data?.number != null ? `${modelCfg?.prefix ?? ""}${nextSerial.data.number}` : "…");
  const errMsg =
    startMut.error?.response?.data?.message ||
    (startMut.isError ? "Could not cut the pipe." : null);
  // With no model for this line there is no Pipe ID to preview — say so, rather
  // than compose one out of a stale model and a hardcoded prefix.
  const previewId = noModels ? "—" : `${machineSlug(vals.machine)}-${vals.model}-${serial}`;
  const hasErrors = Object.values(errors).some(Boolean);

  // Pipe Cutting blade life — tracked per line. The banner turns red at the
  // limit; the operator's confirmation is saved (with their name) and lands on
  // the .xlsx checksheet. Scoped to the line currently selected in the form.
  const bladeQ = useCngBladeStatus(vals.line);
  const bladeMut = useLogBladeChange();
  const blade = (bladeQ.data?.data || []).find((b) => sameLine(b.line, vals.line)) || null;
  const [bladeMsg, setBladeMsg] = useState("");
  const [sheetBusy, setSheetBusy] = useState(false);
  function changeBlade() {
    if (!vals.line) return;
    const note = window.prompt(
      `Confirm blade changed on ${vals.line}? Add a remark (optional) — it is saved with your name on the checksheet:`,
    );
    if (note === null) return; // cancelled
    setBladeMsg("");
    bladeMut.mutate(
      { line: vals.line, note },
      {
        onSuccess: () => setBladeMsg(`Blade change recorded for ${vals.line}.`),
        onError: (e) =>
          setBladeMsg(e?.response?.data?.message || "Could not record the blade change."),
      },
    );
  }
  async function downloadSheet() {
    setSheetBusy(true);
    try {
      await downloadBladeChecksheet();
    } catch {
      setBladeMsg("Could not download the checksheet.");
    } finally {
      setSheetBusy(false);
    }
  }

  // Auto-select the shift the company's configured timing says is live right now.
  // Options come from the plant's shift setup (falls back to the built-in A/B/C
  // while it loads / if none is configured). The selection rolls over at shift
  // boundaries (the query polls) and stops auto-syncing once the operator picks a
  // shift by hand, so a deliberate choice is never overwritten.
  const shiftQ = useCngCurrentShift();
  const shiftNames = shiftQ.data?.names?.length ? shiftQ.data.names : CUTTING_FORM.shifts;
  const currentShift = shiftQ.data?.current || null;
  const shiftTouched = useRef(false);
  useEffect(() => {
    if (shiftTouched.current) return;
    if (currentShift && vals.shift !== currentShift) {
      setVals((s) => ({ ...s, shift: currentShift }));
    } else if (shiftNames.length && !shiftNames.includes(vals.shift)) {
      // Selected shift isn't one the plant runs (e.g. a stale default) — snap to
      // the live shift, or the first configured one.
      setVals((s) => ({ ...s, shift: currentShift || shiftNames[0] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentShift, shiftQ.data]);

  function submit(e) {
    e.preventDefault();
    const eMap = validateCut(vals, modelCfg?.limits || {});
    if (Object.values(eMap).some(Boolean)) {
      setErrors(eMap);
      return;
    } // block until valid
    setErrors({});
    const body = {};
    for (const [k, v] of Object.entries(vals))
      if (v !== "" && v != null) body[k] = v;
    startMut.mutate(body, {
      onSuccess: (data) => {
        setDone(data);
        // reset the per-pipe measurements only — heat/model/context stay for the next cut
        setVals((s) => ({
          ...s,
          lengthA: "",
          lengthB: "",
          lengthC: "",
          thicknessA: "",
          thicknessB: "",
          thicknessC: "",
          taper: "",
          diameter: "",
        }));
      },
    });
  }

  const box =
    "h-10 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";
  const lbl = "mb-1 block text-xs font-medium text-gray-600";
  // red border + ring when a field has an error
  const fieldCls = (k) =>
    errors[k]
      ? box.replace("border-gray-200", "border-rose-400") +
        " ring-1 ring-rose-300"
      : box;
  const errText = (k) =>
    errors[k] ? (
      <p className="mt-1 text-[11px] font-medium text-rose-500">{errors[k]}</p>
    ) : null;

  return (
    <form onSubmit={submit}>
      {/* Pipe Cutting blade life — per line. Prompts a change at the limit; the
          operator's confirmation is saved with their name and lands on the .xlsx
          checksheet. Always visible so the count is never a surprise. */}
      {blade && (
        <div
          className={`mb-3 rounded-lg border px-3 py-2 ${
            blade.due
              ? "border-rose-300 bg-rose-50"
              : blade.remaining <= 20
                ? "border-amber-300 bg-amber-50"
                : "border-gray-200 bg-gray-50"
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Scissors
              size={15}
              className={
                blade.due
                  ? "text-rose-600"
                  : blade.remaining <= 20
                    ? "text-amber-600"
                    : "text-gray-500"
              }
            />
            <span
              className={`text-[12.5px] font-semibold ${
                blade.due
                  ? "text-rose-800"
                  : blade.remaining <= 20
                    ? "text-amber-800"
                    : "text-gray-700"
              }`}
            >
              {blade.due
                ? `Change the blade — ${vals.line}`
                : blade.remaining <= 20
                  ? `Blade change due soon — ${vals.line}`
                  : `Blade — ${vals.line}`}
            </span>
            <span className="text-[11.5px] text-gray-600">
              {blade.cutsSinceChange}/{blade.bladeLife} pipes on this blade
              {blade.due && blade.overBy > 0 ? ` · ${blade.overBy} over the limit` : ""}
              {!blade.due ? ` · ${blade.remaining} to go` : ""}
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={downloadSheet}
                disabled={sheetBusy}
                title="Download the blade-change checksheet (.xlsx)"
                className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {sheetBusy ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />} Checksheet
              </button>
              <button
                type="button"
                onClick={changeBlade}
                disabled={bladeMut.isPending}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50 ${
                  blade.due ? "bg-rose-600 hover:bg-rose-700" : "bg-gray-800 hover:bg-gray-900"
                }`}
              >
                {bladeMut.isPending ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Wrench size={12} />
                )}{" "}
                Mark blade changed
              </button>
            </div>
          </div>
          {(blade.lastChangedAt || bladeMsg) && (
            <p className="mt-1 text-[10.5px] text-gray-500">
              {blade.lastChangedAt
                ? `Last changed ${ago(blade.lastChangedAt)}${blade.lastChangedBy ? ` by ${blade.lastChangedBy}` : ""} · now on blade #${blade.currentBladeNo}`
                : ""}
              {bladeMsg ? (
                <span className="font-medium text-emerald-700">{blade.lastChangedAt ? "  ·  " : ""}{bladeMsg}</span>
              ) : null}
            </p>
          )}
        </div>
      )}
      {done && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-700">
          <CheckCircle2 size={15} /> Pipe cut —{" "}
          <span className="font-mono">{done.pipeId}</span> sent to{" "}
          {done.nextStage || "Bottom Spinning"}.
        </div>
      )}
      {errMsg && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
          <AlertTriangle size={15} /> {errMsg}
        </div>
      )}
      {hasErrors && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-700">
          <AlertTriangle size={15} /> Please fill every field with a valid
          value.
        </div>
      )}

      {/* Pipe ID preview */}
      <div className="mb-3 flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-700">
          <Hash size={13} /> Pipe ID (auto)
        </div>
        <div className="font-mono text-[13px] font-bold text-blue-800">
          {previewId}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={lbl}>Serial Number</label>
          <input
            value={serial}
            readOnly
            className={`${box} bg-gray-100 font-mono text-gray-500`}
          />
        </div>
        <div>
          <label className={lbl}>
            Heat Number <span className="text-rose-500">*</span>{" "}
            <span className="text-gray-400">(kept)</span>
          </label>
          <input
            value={vals.heat}
            onChange={(e) => setHeat(e.target.value)}
            placeholder="e.g. 749335"
            className={fieldCls("heat")}
          />
          {errText("heat")}
        </div>
      </div>

      {/* triple measurements */}
      {CUTTING_FORM.triples.map((t) => {
        const rowErr = t.keys.map((k) => errors[k]).find(Boolean);
        return (
          <div key={t.key} className="mt-3">
            <label className={lbl}>
              {t.label} <span className="text-gray-400">(A / B / C)</span>{" "}
              <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {t.keys.map((k, i) => (
                <input
                  key={k}
                  value={vals[k]}
                  onChange={(e) => set(k, e.target.value)}
                  placeholder={["A", "B", "C"][i]}
                  inputMode="decimal"
                  className={fieldCls(k)}
                />
              ))}
            </div>
            {rowErr && (
              <p className="mt-1 text-[11px] font-medium text-rose-500">
                {rowErr}
              </p>
            )}
          </div>
        );
      })}

      <div className="mt-3 grid grid-cols-3 gap-3">
        {CUTTING_FORM.singles.map((f) => (
          <div key={f.key}>
            <label className={lbl}>
              {f.label} <span className="text-rose-500">*</span>
              {f.unit ? (
                <span className="text-gray-400"> ({f.unit})</span>
              ) : null}
            </label>
            <input
              value={vals[f.key]}
              onChange={(e) => set(f.key, e.target.value)}
              placeholder={f.placeholder}
              inputMode={f.type === "number" ? "decimal" : "text"}
              className={fieldCls(f.key)}
            />
            {errText(f.key)}
          </div>
        ))}
        <div>
          <label className={lbl}>Material Size</label>
          <select
            value={vals.materialSize}
            onChange={(e) => set("materialSize", e.target.value)}
            className={box}
          >
            {materialSizes.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label className={lbl}>
            Select Model <span className="text-rose-500">*</span>
          </label>
          <select
            value={vals.model}
            onChange={(e) => set("model", e.target.value)}
            className={box}
          >
            {models.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={lbl}>
            Select Shift
            {/* Silent automation reads as a broken feature. The badge says which
                state we are in: picked from the plant's clock, or the operator's
                own override — so "it didn't work" and "I changed it" are never
                the same picture. */}
            {currentShift && vals.shift === currentShift && !shiftTouched.current ? (
              <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                auto · live now
              </span>
            ) : shiftTouched.current ? (
              <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                set by you
              </span>
            ) : null}
          </label>
          <select
            value={vals.shift}
            onChange={(e) => {
              shiftTouched.current = true; // operator override — stop auto-syncing
              set("shift", e.target.value);
            }}
            className={box}
          >
            {shiftNames.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={lbl}>Select Line</label>
          <select
            value={vals.line}
            onChange={(e) => set("line", e.target.value)}
            className={box}
          >
            {lines.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={lbl}>Select Machine</label>
          <select
            value={vals.machine}
            onChange={(e) => set("machine", e.target.value)}
            className={box}
          >
            {machines.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3">
        <label className={lbl}>
          Assign to operator <span className="text-gray-400">(optional)</span>
        </label>
        <input
          value={vals.assignedOperator}
          onChange={(e) => set("assignedOperator", e.target.value)}
          placeholder="Operator name"
          className={box}
        />
      </div>

      {/* No model configured for this line = nothing legitimate to cut. Say why,
          instead of leaving the operator with a blank dropdown and a live button. */}
      {noModels && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-800">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            No pipe model is set up for <b>{vals.line || "this line"}</b>. Add one, or move an
            existing model to this line, in <b>Cng dashboard → Serial No.</b>
          </span>
        </div>
      )}
      <button
        type="submit"
        disabled={startMut.isPending || noModels}
        title={noModels ? `No model is configured for ${vals.line || "this line"}` : ""}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-blue-700 hover:to-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {startMut.isPending ? (
          <>
            <Loader2 size={16} className="animate-spin" /> Cutting…
          </>
        ) : (
          <>
            <Scissors size={15} /> Submit &amp; cut pipe
          </>
        )}
      </button>
    </form>
  );
}

/* ---------------- station queue + start / complete / reject (stages 2-5) ---------------- */
// Empty selection = today's behaviour exactly (strict global FIFO). Picking a
// Line/Model narrows the queue to that "lane" and lets the operator work its head
// even if an older pipe of another model sits ahead globally. Machine/Shift/Serial
// are additional station selectors (Serial = pick which pipe to start).
const EMPTY_SEL = { line: "", model: "", machine: "", shift: "", serial: "" };

function StageStation({ stageNo, onReject, onMachineChange, readOnly = false }) {
  const q = useCngStageQueue(stageNo); // full station queue (filter client-side for full visibility)
  const pipes = q.data?.data || [];
  const startMut = useStartStage();
  const [entry, setEntry] = useState("");
  const [entryErr, setEntryErr] = useState("");

  // Switching stations must not carry the previous one's state over. StageStation
  // is not re-keyed on stageNo, so React reuses the instance and everything here
  // survives the switch — which is why stage 2 could sit there showing "Pipe
  // ... is not waiting at stage 5", an error raised at a station the operator had
  // already left. The pipe entry and its error are about one pipe at one stage, so
  // both are meaningless afterwards; the chosen machine and serial are
  // stage-specific too (a machine at stage 5 isn't standing at stage 2, and acting
  // on a stale one would just earn a refusal from the server). Line/model/shift are
  // lane filters that mean the same thing everywhere, so they stay.
  useEffect(() => {
    setEntry("");
    setEntryErr("");
    setSel((s0) => ({ ...s0, machine: "", serial: "" }));
  }, [stageNo]);
  const [sel, setSel] = useState(EMPTY_SEL);
  const [bring, setBring] = useState("");
  const [parkedOpen, setParkedOpen] = useState(false); // parked pipes fold away by default // machine to borrow from the sibling spinning op

  // dropdown sources (all admin-managed registries; graceful when empty)
  const linesQ = useCngLines();
  const machinesQ = useCngMachines();
  const myQ = useMyAssignment();
  // If the admin planned me on a machine AT THIS STAGE and I haven't picked one,
  // pick it for me (and its line, if I haven't filtered). Functional setSel so a
  // machine the operator chose by hand is never overridden — this only fills
  // silence. Re-runs per stage because the stage switch clears the machine.
  useEffect(() => {
    const all = machinesQ.data?.data || []; // rows carry the business key as `id`
    const here = all.filter((m) => m.stageNo === stageNo);
    // 1st choice: the machine the admin planned for ME (assignment).
    const mine = (myQ.data?.assignments || []).find((a) => a.stageNo === stageNo);
    let target =
      mine && here.some((m) => m.id === mine.machineId)
        ? { machine: mine.machineId, line: mine.line || "" }
        : null;
    // 2nd choice: a single-machine stage picks itself. Assignment only carries
    // NEW information when a stage has several machines ("which one is
    // yours?"); where there is exactly one, making the operator state the
    // obvious is ceremony, so the console states it for them. Multi-machine
    // stages with no assignment still ask — there the answer matters.
    if (!target && here.length === 1) {
      target = { machine: here[0].id, line: here[0].line || "" };
    }
    if (!target) return;
    setSel((s0) => (s0.machine ? s0 : { ...s0, machine: target.machine, line: s0.line || target.line }));
  }, [stageNo, myQ.data, machinesQ.data]);
  const serialCfgQ = useCngSerialConfig();
  const switchOp = useSwitchCngOperation();
  const lineNames = activeLineNames(linesQ.data?.data);
  const modelRows = serialCfgQ.data?.data || [];
  const modelOpts = forLine(modelRows, sel.line).map((r) => r.model);
  const allMachines = machinesQ.data?.data || [];
  const stageMachines = forLine(allMachines.filter((m) => m.stageNo === stageNo), sel.line);
  // spinning-operation sharing: this stage's machines + the sibling operation's
  const autoNos = autoStageNos();
  const isSpinning = autoNos.includes(stageNo);
  const siblingNo = autoNos.find((n) => n !== stageNo);
  const releaseMut = useReleaseQueue();
  const hereMachines = allMachines.filter((m) => m.stageNo === stageNo);
  const siblingMachines = siblingNo ? allMachines.filter((m) => m.stageNo === siblingNo) : [];
  // shift options: whatever the waiting pipes actually carry, else the defaults
  const shiftOpts = Array.from(new Set(pipes.map((p) => p.shift).filter(Boolean)));
  const shifts = shiftOpts.length ? shiftOpts : CUTTING_FORM.shifts;

  const setS = (k, v) =>
    setSel((s) => {
      const next = { ...s, [k]: v };
      if (k === "line") next.model = ""; // a line change resets the model choice
      // Tell the page which machine to draw gauges for (auto machines only —
      // LiveReadings renders nothing for a manual one).
      if (k === "machine") onMachineChange?.(v || null);
      return next;
    });
  const laneActive = !!(sel.line || sel.model);
  const anyFilter = laneActive || !!sel.shift;

  // A pipe matches the current line/model/shift selection. In-progress pipes are
  // always kept visible so the running pipe can be completed even under a filter.
  const matchesSel = (p) =>
    (!sel.line || !p.line || sameLine(p.line, sel.line)) &&
    (!sel.model || p.model === sel.model) &&
    (!sel.shift || p.shift === sel.shift);
  const visibleAll = pipes.filter((p) => p.status === "in-progress" || matchesSel(p));
  // Paused pipes are PARKED, not queued: the server already skips them when
  // picking the next job (machineHead's NOT_AVAILABLE), so showing them at the
  // top of the running order — wearing "In queue · #1" badges — was a lie that
  // buried the actionable pipe under a wall of amber. They live in their own
  // collapsible section; the running queue below stays clean. On Resume a pipe
  // rejoins at its true FIFO place — usually the head, since a paused pipe is
  // almost always the oldest — so resuming brings it straight to the machine.
  // Parked pipes are surfaced regardless of the line/model/shift selectors AND
  // regardless of whether anything is in the running queue — a pipe paused at
  // this station is physically stuck here and must always stay resumable. Tying
  // it to the filtered `visibleAll` meant it vanished the moment it was the only
  // pipe, or the moment its line didn't match the active filter. The running
  // queue below stays scoped to the selectors; only the parked section is
  // station-wide.
  const parked = pipes.filter((p) => p.status === "paused");
  const visible = visibleAll.filter((p) => p.status !== "paused");
  // "busy" is per bound-machine when one is chosen (two converted machines can run
  // concurrently); otherwise station-wide (single physical machine).
  const anyBusy = sel.machine
    ? pipes.some((x) => x.status === "in-progress" && x.machineId === sel.machine)
    : pipes.some((x) => x.status === "in-progress");
  // The startable head, mirroring machineHead() in cng.service.js EXACTLY: my
  // claimed pipes first, else the earliest unclaimed one, in both cases skipping
  // pipes that aren't available.
  //
  // Keep NOT_AVAILABLE identical to the server's list. Every time these two have
  // drifted apart it has cost a working feature: first the UI skipped in-progress
  // pipes while the server didn't, so a second machine could never start anything;
  // then the server learned to skip paused pipes and this line didn't, so pausing
  // a pipe left the next one stuck on "Waiting in queue" — the exact thing pausing
  // is for. A comment saying "keep these in sync" is not a mechanism; if you touch
  // one, open the other.
  const NOT_AVAILABLE = ["in-progress", "paused"];
  const freeVisible = visible.filter((p) => !NOT_AVAILABLE.includes(p.status));
  const myFree = sel.machine ? freeVisible.filter((p) => p.machineId === sel.machine) : [];
  const headId = (myFree[0] || freeVisible.find((p) => !p.claimed) || {}).pipeId;
  // line/model drive the lane; machineId binds the pipe to a specific machine.
  const laneSel = { line: sel.line, model: sel.model, machineId: sel.machine };
  // Claiming only makes sense once a second machine shares the station and the
  // operator has said which one is theirs — otherwise there is nothing to divide.
  const canClaim = !!sel.machine && hereMachines.length > 1;
  // With two machines on a stage the server can't guess which one you're on, so a
  // bare "Auto" start is refused ("pick which one you're starting on"). Gate Start
  // until a machine is chosen — the same precondition the claim workflow already
  // has — instead of letting the operator click straight into that error.
  const needsMachine = hereMachines.length > 1 && !sel.machine;
  // A parked pipe is easy to forget — it sits in the queue but is never offered
  // as the next job, so nothing prompts the operator about it. Surface the count.
  const pausedCount = pipes.filter((x) => x.status === "paused").length;
  const myClaims = sel.machine
    ? pipes.filter((x) => x.machineId === sel.machine && x.status !== "in-progress").length
    : 0;

  // Bring a machine from the sibling spinning operation to this one, or send a
  // converted machine back to its home operation.
  const switchErr = switchOp.error?.response?.data?.message;
  const doBring = () => {
    if (!bring) return;
    switchOp.mutate({ machineId: bring, toStageNo: stageNo }, { onSuccess: () => setBring("") });
  };
  const sendBack = (m) => {
    const to = m.homeStageNo || siblingNo;
    if (!to) return;
    switchOp.mutate({ machineId: m.id, toStageNo: to });
  };

  function startById(e) {
    e.preventDefault();
    const id = entry.trim();
    if (!id) return;
    setEntryErr("");
    // Explicit out-of-order start: when the entered pipe is the one chosen in the
    // Serial picker, the operator is deliberately starting THAT specific pipe, so
    // the server skips the FIFO ordering (`pick`). The rest of the queue is left
    // exactly as it was. A hand-typed / scanned pipe that doesn't match the
    // selected serial still follows the normal queue order.
    const pick =
      !!sel.serial && visible.some((p) => p.pipeId === id && p.serialNumber === sel.serial);
    startMut.mutate(
      { pipeId: id, stageNo, ...laneSel, pick },
      {
        onSuccess: () => {
          setEntry("");
          setSel((s) => ({ ...s, serial: "" })); // one-shot pick — reset the picker
        },
        onError: (err) =>
          setEntryErr(
            err?.response?.data?.message ||
              "That pipe is not waiting at this station.",
          ),
      },
    );
  }

  const selBox =
    "h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-[12.5px] outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";
  const selLbl = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400";

  return (
    <div>
      {/* per-stage selectors: Line · Model · Machine · Shift · Serial */}
      <div className="mb-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
            <Cog size={13} /> Station selectors
          </span>
          {anyFilter && (
            <button
              onClick={() => setSel(EMPTY_SEL)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-2.5 sm:grid-cols-3">
          <div className="min-w-0">
            <label className={selLbl}>Line</label>
            <select value={sel.line} onChange={(e) => setS("line", e.target.value)} className={selBox}>
              <option value="">All lines</option>
              {lineNames.map((ln) => (
                <option key={ln} value={ln}>{ln}</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className={selLbl}>Model</label>
            <select value={sel.model} onChange={(e) => setS("model", e.target.value)} className={selBox}>
              <option value="">All models</option>
              {modelOpts.map((m) => (
                <option key={m} value={m}>{m} L</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className={selLbl}>Machine</label>
            <select value={sel.machine} onChange={(e) => setS("machine", e.target.value)} className={selBox}>
              <option value="">Auto</option>
              {stageMachines.map((m) => (
                <option key={m.id} value={m.id}>{m.name || m.id}</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className={selLbl}>Shift</label>
            <select value={sel.shift} onChange={(e) => setS("shift", e.target.value)} className={selBox}>
              <option value="">All shifts</option>
              {shifts.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className={selLbl}>Serial</label>
            <select
              value={sel.serial}
              onChange={(e) => {
                const serial = e.target.value;
                setS("serial", serial);
                const hit = visible.find((p) => p.serialNumber === serial);
                if (hit) setEntry(hit.pipeId); // pick a pipe to start by its serial
              }}
              className={selBox}
            >
              <option value="">Pick serial</option>
              {visible.filter((p) => p.status !== "in-progress").map((p) => (
                <option key={p.pipeId} value={p.serialNumber}>{p.serialNumber}</option>
              ))}
            </select>
          </div>
        </div>
        {laneActive && (
          <p className="mt-2 flex items-center gap-1 text-[10.5px] text-blue-600">
            <CircleDot size={11} /> Lane view — you can work this {sel.model ? `${sel.model} L ` : ""}
            {sel.line ? `${sel.line} ` : ""}pipe next, ahead of other models in the global queue.
          </p>
        )}
        {sel.serial && (
          <p className="mt-2 flex items-center gap-1 text-[10.5px] text-amber-600">
            <CircleDot size={11} /> Picked serial {sel.serial} — <b className="mx-0.5">Start</b> runs this
            pipe now, out of queue order. Everything else in the queue stays as it is.
          </p>
        )}
      </div>

      {/* spinning-operation sharing: this operation's machines + borrow from the sibling */}
      {isSpinning && (
        <div className="mb-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-500">
            <RotateCw size={13} /> Spinning machines on this operation
          </div>
          {hereMachines.length === 0 ? (
            <p className="text-[12px] text-gray-500">
              No machines here yet.{" "}
              {allMachines.length === 0
                ? "Define your spinning machines in Machines → Manage machines (or they self-register from the PLC)."
                : "Bring one over below to start dividing the queue."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {hereMachines.map((m) => {
                const running = m.stat === "run" && m.current;
                const converted = m.stageLocked;
                return (
                  <span
                    key={m.id}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11.5px] ${converted ? "border-amber-200 bg-amber-50 text-amber-800" : "border-gray-200 bg-white text-gray-700"}`}
                    title={m.current ? `Running ${m.current}` : m.stat}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${running ? "animate-pulse bg-emerald-500" : "bg-gray-300"}`} />
                    <span className="font-semibold">{m.name || m.id}</span>
                    {converted && <span className="text-[10px]">borrowed</span>}
                    {converted && (
                      <button
                        onClick={() => sendBack(m)}
                        disabled={switchOp.isPending || !!m.current}
                        title={m.current ? "Finish its pipe first" : `Send back to ${stageShortName(m.homeStageNo || siblingNo)}`}
                        className="ml-0.5 rounded px-1 text-[10.5px] font-semibold text-indigo-600 hover:bg-indigo-100 disabled:opacity-40"
                      >
                        ↩ back
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          )}

          {/* borrow a machine from the sibling spinning operation to help here */}
          {siblingMachines.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-gray-500">
                Need more? Bring a {siblingNo ? stageShortName(siblingNo) : ""} machine here:
              </span>
              <select
                value={bring}
                onChange={(e) => setBring(e.target.value)}
                className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-[12px] outline-none focus:border-indigo-500"
              >
                <option value="">Select machine…</option>
                {siblingMachines.map((m) => (
                  <option key={m.id} value={m.id} disabled={!!m.current}>
                    {m.name || m.id}{m.current ? " (busy)" : ""}
                  </option>
                ))}
              </select>
              <button
                onClick={doBring}
                disabled={switchOp.isPending || !bring}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11.5px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                <RotateCw size={12} /> Bring here
              </button>
            </div>
          )}
          {switchErr && (
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-rose-600">
              <AlertTriangle size={12} /> {switchErr}
            </div>
          )}
          {hereMachines.length > 1 && (
            <p className="mt-2 text-[10.5px] text-indigo-600">
              {hereMachines.length} machines on this operation — pick yours in the <b>Machine</b> selector above; the queue divides between them in order.
            </p>
          )}
        </div>
      )}

      {/* Start box — only for the operator whose station this is. In view-only
          mode the queue below still renders, because seeing what is backed up at
          the next station is the whole point of letting people look. */}
      {!readOnly && (
        <form onSubmit={startById} className="mb-3">
          <label className="mb-1 block text-xs font-semibold text-gray-600">
            Enter the Pipe ID at your station to start work
          </label>
          <div className="flex gap-2">
            <input
              value={entry}
              onChange={(e) => {
                setEntry(e.target.value);
                setEntryErr("");
              }}
              placeholder="Scan / type Pipe ID…"
              className="h-10 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 font-mono text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 placeholder:font-sans"
            />
            <button
              type="submit"
              disabled={startMut.isPending || !entry.trim() || needsMachine}
              title={needsMachine ? "Pick your machine in the Machine selector above" : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50"
            >
              {startMut.isPending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Play size={14} />
              )}{" "}
              Start
            </button>
          </div>
          {needsMachine && !entryErr && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-amber-600">
              <AlertTriangle size={12} /> Two machines on this stage — pick yours in the <b className="mx-0.5">Machine</b> selector above to start.
            </div>
          )}
          {entryErr && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-rose-600">
              <AlertTriangle size={12} /> {entryErr}
            </div>
          )}
        </form>
      )}

      <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
        <ClipboardList size={13} /> Queue · oldest first{" "}
        <span className="rounded-full bg-gray-100 px-1.5 py-0.5 font-mono text-gray-500">
          {visible.length}
        </span>
        {anyFilter && (
          <span className="rounded-full bg-blue-50 px-1.5 py-0.5 font-mono text-blue-500">
            filtered of {pipes.length}
          </span>
        )}
      </div>
      {q.isLoading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> Loading queue…
        </div>
      ) : visible.length === 0 && parked.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-8 text-center text-sm text-gray-400">
          <CornerDownRight size={20} className="mx-auto mb-1.5 text-gray-300" />{" "}
          {anyFilter ? "No pipes match these selectors." : "No pipes waiting here yet."}
        </div>
      ) : (
        <>
        {/* My slice of a shared station's backlog, with a way to hand it back. */}
        {canClaim && myClaims > 0 && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5">
            <Hand size={12} className="shrink-0 text-violet-600" />
            <span className="text-[11.5px] font-semibold text-violet-800">
              {myClaims} pipe{myClaims > 1 ? "s" : ""} claimed for {sel.machine}
            </span>
            <button
              onClick={() => releaseMut.mutate({ stageNo, machineId: sel.machine })}
              disabled={releaseMut.isPending}
              title="Hand back everything you haven't started yet"
              className="ml-auto inline-flex h-7 items-center rounded-md border border-violet-300 bg-white px-2 text-[11px] font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-40"
            >
              Release
            </button>
          </div>
        )}
        {parked.length > 0 && (
          <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50/60">
            <button
              onClick={() => setParkedOpen((v) => !v)}
              className="flex w-full items-center gap-2 px-3 py-2 text-[12px] font-semibold text-amber-800"
            >
              <PauseIcon size={13} />
              Parked · {parked.length} paused pipe{parked.length > 1 ? "s" : ""}
              <span className="font-normal text-amber-700/70">— not in the running order</span>
              <span className="ml-auto">{parkedOpen ? "▾" : "▸"}</span>
            </button>
            {parkedOpen && (
              <div className="space-y-2 px-2 pb-2">
                {parked.map((p) => (
                  <QueueRow
                    key={p.pipeId}
                    p={p}
                    stageNo={stageNo}
                    onReject={onReject}
                    isHead={false}
                    readOnly={readOnly}
                    seq={null}
                    anyBusy={anyBusy}
                    selection={laneSel}
                    canClaim={canClaim}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        {visible.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-6 text-center text-[13px] text-gray-400">
            <CornerDownRight size={18} className="mx-auto mb-1 text-gray-300" />{" "}
            {anyFilter
              ? "Nothing in the running order for these selectors — resume the parked pipe above to continue."
              : "Nothing in the running order — resume the parked pipe above to continue."}
          </div>
        ) : (
          <div
            className="space-y-2 overflow-y-auto pr-1"
            style={{ maxHeight: 690 }}
          >
            {visible.map((p, i) => (
              <QueueRow
                key={p.pipeId}
                p={p}
                stageNo={stageNo}
                onReject={onReject}
                isHead={p.pipeId === headId}
                seq={p.seq ?? i + 1}
                anyBusy={anyBusy}
                selection={laneSel}
                canClaim={canClaim}
                needsMachine={needsMachine}
                readOnly={readOnly}
              />
            ))}
          </div>
        )}
        </>
      )}
    </div>
  );
}

function QueueRow({ p, stageNo, onReject, isHead, seq, anyBusy, selection = {}, canClaim = false, needsMachine = false, readOnly = false }) {
  const startMut = useStartStage();
  const completeMut = useCompleteStage();
  const claimMut = useClaimQueue();
  const pauseMut = usePauseStage();
  const resumeMut = useResumeStage();
  // Parked mid-operation: still this station's pipe, just not the next job.
  const isPaused = p.status === "paused";
  const [err, setErr] = useState("");
  const [fv, setFv] = useState({}); // operator-typed values for a MANUAL machine
  const inProgress = p.status === "in-progress";
  // FIFO single-piece: only the (lane) head may start, and not while the machine
  // is busy. `selection` carries the line/model lane so the server validates the
  // right head (lane head when a selection is active, global head otherwise).
  // Also blocked while a machine choice is still pending on a multi-machine stage
  // (needsMachine) — the server would refuse a bare "Auto" start anyway, so gate
  // the button instead of surfacing that error after the click.
  // View-only: another operator owns this station, so nothing here is actionable.
  const canStart = isHead && !anyBusy && !needsMachine && !readOnly;

  // Which machine is this pipe on? Once started the server records it on the
  // stage record (p.machineId); before that it's whatever the operator picked.
  // React Query dedupes this against the parent's identical query — no extra call.
  const machinesQ = useCngMachines();
  const boundId = p.machineId || selection.machineId || null;
  const machine = boundId ? (machinesQ.data?.data || []).find((m) => m.id === boundId) : null;
  const isManual = !!machine && (machine.type ?? "auto") === "man";
  // A manual machine's form is defined per machine by the admin (Machines →
  // Manage machines). An auto machine has none — its values arrive from the PLC.
  const formFields = isManual ? machine.formFields || [] : [];
  const missing = formFields.filter((f) => f.required && String(fv[f.key] ?? "").trim() === "");
  const outOfRange = formFields.filter((f) => {
    const n = parseFloat(fv[f.key]);
    if (Number.isNaN(n)) return false;
    return (f.min != null && n < f.min) || (f.max != null && n > f.max);
  });

  const start = () => {
    setErr("");
    startMut.mutate(
      { pipeId: p.pipeId, stageNo, ...selection },
      {
        onError: (e) =>
          setErr(e?.response?.data?.message || "Could not start work."),
      },
    );
  };
  const complete = () => {
    setErr("");
    if (missing.length) {
      setErr(`Fill in: ${missing.map((f) => f.label).join(", ")}`);
      return;
    }
    // Out-of-range values used to be computed, drawn in red, and then submitted
    // anyway — `outOfRange` was never checked here, and completeStage never looked
    // at min/max either, so the limits an admin set in Manage stages guarded
    // nothing at all. The server refuses these now; this stops the operator before
    // the round-trip and names every bad field at once.
    if (outOfRange.length) {
      setErr(
        `Out of range: ${outOfRange
          .map((f) => `${f.label} must be ${f.min != null ? `at least ${f.min}` : ""}${f.min != null && f.max != null ? " and " : ""}${f.max != null ? `at most ${f.max}` : ""}${f.unit ? ` ${f.unit}` : ""}`)
          .join("; ")}`,
      );
      return;
    }
    // AUTO machine: no fake completion values — the real readings + derived
    // metrics (IHF peak, SPG first-above-900, averages) are already recorded from
    // the live telemetry, so we send {}.
    // MANUAL machine: the operator's entries ARE the reading. Shipped in the
    // codebase's { label: [value, unit] } shape so they render identically to
    // PLC values everywhere (stage record, machine card, history).
    const values = {};
    for (const f of formFields) {
      const raw = String(fv[f.key] ?? "").trim();
      if (raw === "") continue;
      values[f.label] = [raw, f.unit || ""];
    }
    completeMut.mutate(
      { pipeId: p.pipeId, stageNo, values, ...selection },
      {
        onSuccess: () => setFv({}),
        onError: (e) =>
          setErr(e?.response?.data?.message || "Could not complete."),
      },
    );
  };

  const badge = inProgress
    ? {
        txt: "In progress",
        cls: "bg-blue-100 text-blue-700",
        dot: "animate-pulse bg-blue-500",
      }
    : isHead
      ? {
          txt: "Next up",
          cls: "bg-amber-100 text-amber-700",
          dot: "bg-amber-500",
        }
      : seq == null
        ? {
            // A parked (paused) row has no place in the running order — a queue
            // number here would be the exact lie the Parked section removes.
            txt: "Parked",
            cls: "bg-amber-100 text-amber-700",
            dot: "bg-amber-500",
          }
        : {
            txt: `In queue · #${seq}`,
            cls: "bg-gray-100 text-gray-500",
            dot: "bg-gray-400",
          };

  return (
    <div
      className={`rounded-xl border p-3 ${isPaused ? "border-amber-300 bg-amber-50/70" : inProgress ? "border-blue-200 bg-blue-50/40" : isHead ? "border-amber-200 bg-amber-50/30" : "border-gray-100 bg-white"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${isPaused ? "bg-amber-600 text-white" : inProgress ? "bg-blue-500 text-white" : isHead ? "bg-amber-500 text-white" : "bg-gray-200 text-gray-500"}`}
          >
            {seq}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Cylinder
                size={15}
                className={inProgress ? "text-blue-600" : "text-gray-400"}
              />
              <span className="truncate font-mono text-[13px] font-semibold text-gray-800">
                {p.pipeId}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-gray-400">
              {p.model && <span>{p.model} L</span>}
              {p.heat && <span>· Heat {p.heat}</span>}
              {/* The pipe's birth label from the cut form — it travels with the
                  pipe to every stage, so name it for what it is. Who worked THIS
                  stage is the stamped id beside it. */}
              {p.assignedOperator && <span>· 👷 cut: {p.assignedOperator}</span>}
              {p.operatorId && <span>· by {p.operatorId}</span>}
              {/* Why it's parked, and since when — visible without opening anything */}
              {isPaused && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  <PauseIcon size={9} /> PAUSED
                  {p.pausedAt ? ` · ${ago(p.pausedAt)}` : ""}
                </span>
              )}
              {isPaused && p.pauseNote && (
                <span className="italic text-amber-700" title={p.pauseNote}>
                  &ldquo;{p.pauseNote}&rdquo;
                </span>
              )}
              {/* Who this pipe belongs to once the queue has been split */}
              {p.claimed && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    p.machineId === selection.machineId
                      ? "bg-violet-100 text-violet-700"
                      : "bg-gray-100 text-gray-500"
                  }`}
                  title={`Claimed by machine ${p.machineId}`}
                >
                  <Hand size={9} />
                  {p.machineId === selection.machineId ? "Yours" : p.machineId}
                </span>
              )}
            </div>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${badge.cls}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />{" "}
          {badge.txt}
        </span>
      </div>

      {/* live operator alerts (IHF / SPG Chuck out of range) */}
      {p.alerts?.length > 0 && (
        <div className="mt-2 space-y-1">
          {p.alerts.map((a, i) => (
            <div
              key={i}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${a.level === "high" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}
            >
              <AlertTriangle size={13} className="shrink-0" /> {a.message}
            </div>
          ))}
        </div>
      )}

      {/* derived values captured for this pipe (peak / first-above-900 / averages) */}
      {inProgress && p.metrics && Object.keys(p.metrics).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(p.metrics).map(([label, val]) => (
            <span
              key={label}
              className="inline-flex items-center gap-1 rounded-md bg-gray-50 px-2 py-1 text-[10.5px] text-gray-600"
            >
              <span className="text-gray-400">{label}</span>
              <span className="font-mono font-semibold text-gray-800">
                {Array.isArray(val) ? val[0] : String(val)}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* MANUAL machine: the operator form the admin defined for this machine.
          Auto machines never reach here — their values stream in from the PLC. */}
      {inProgress && formFields.length > 0 && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/50 p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5">
            <HardHat size={12} className="text-amber-600" />
            <span className="text-[11px] font-semibold text-amber-800">
              Enter readings — {machine?.name || machine?.id}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {formFields.map((f) => {
              const bad = outOfRange.some((o) => o.key === f.key);
              const need = missing.some((m) => m.key === f.key);
              return (
                <div key={f.key}>
                  <label className="mb-0.5 block text-[10px] font-semibold text-gray-500">
                    {f.label}
                    {f.unit ? <span className="text-gray-400"> ({f.unit})</span> : null}
                    {f.required ? <span className="text-rose-500"> *</span> : null}
                  </label>
                  <input
                    value={fv[f.key] ?? ""}
                    onChange={(e) => setFv((s) => ({ ...s, [f.key]: e.target.value }))}
                    inputMode="decimal"
                    placeholder={
                      f.min != null && f.max != null ? `${f.min} – ${f.max}` : "—"
                    }
                    className={`h-8 w-full rounded-lg border bg-white px-2 font-mono text-[12.5px] outline-none focus:ring-1 ${
                      bad || need
                        ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500"
                        : "border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                    }`}
                  />
                  {bad && (
                    <span className="mt-0.5 block text-[9.5px] font-semibold text-rose-600">
                      outside {f.min ?? "−∞"}–{f.max ?? "∞"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {outOfRange.length > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-700">
              <AlertTriangle size={11} /> Out of range — recorded anyway; reject the pipe if it is a real defect.
            </div>
          )}
        </div>
      )}

      {/* Split the backlog: take this pipe and everything behind it for my machine.
          Only offered on a pending, unclaimed pipe when a second machine is at the
          station — the whole point of converting one in is to share the queue. */}
      {canClaim && !inProgress && !p.claimed && (
        <button
          onClick={() =>
            claimMut.mutate({
              stageNo,
              machineId: selection.machineId,
              fromPipeId: p.pipeId,
              line: selection.line || "",
              model: selection.model || "",
            })
          }
          disabled={claimMut.isPending}
          title={`Claim ${p.pipeId} and every unclaimed pipe behind it for ${selection.machineId}`}
          className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded-lg border border-violet-200 bg-violet-50 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-40"
        >
          <Hand size={11} /> Claim from here
        </button>
      )}

      {/* Actions belong to the station's own operator. A viewer from another stage
          sees the pipe, its metrics and its state — but nothing they can press. */}
      {readOnly ? (
        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11.5px] text-slate-500">
          <Eye size={12} /> {isPaused ? "Paused" : inProgress ? "In progress" : "Waiting"} · handled by this station&apos;s operator
        </div>
      ) : (
      <div className="mt-2.5 flex gap-2">
        {isPaused ? (
          <button
            onClick={() => resumeMut.mutate({ stageNo, pipeId: p.pipeId })}
            disabled={resumeMut.isPending}
            title="Pick this pipe back up. The record logs when work restarted."
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-[12.5px] font-semibold text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            {resumeMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} />} Resume
          </button>
        ) : !inProgress ? (
          <button
            onClick={start}
            disabled={startMut.isPending || !canStart}
            title={
              canStart
                ? ""
                : needsMachine
                  ? "Pick your machine in the Machine selector above"
                  : anyBusy
                    ? "Finish the running pipe first"
                    : "An earlier pipe is ahead in the queue"
            }
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-[12.5px] font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {startMut.isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Play size={13} />
            )}{" "}
            {canStart ? "Start work" : needsMachine ? "Pick a machine first" : "Waiting in queue"}
          </button>
        ) : (
          <>
            <button
              onClick={complete}
              disabled={completeMut.isPending}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-[12.5px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {completeMut.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}{" "}
              {stageNo === TOTAL_STAGES ? "Complete & finish" : "Complete"}
            </button>
            {/* Park it: the pipe keeps its place in this station's queue and its
                machine, but stops being the next job so the operator can move on. */}
            <button
              onClick={() => {
                const note = window.prompt(`Pause ${p.pipeId}? Reason (optional) — it goes on the pipe's record:`);
                if (note === null) return; // cancelled
                pauseMut.mutate({ stageNo, pipeId: p.pipeId, note });
              }}
              disabled={pauseMut.isPending}
              title="Park this pipe and move on to the next one"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-white px-3 py-2 text-[12.5px] font-semibold text-amber-600 transition hover:bg-amber-50 disabled:opacity-50"
            >
              {pauseMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <PauseIcon size={14} />}
            </button>
            <button
              onClick={() => onReject(p.pipeId)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-[12.5px] font-semibold text-rose-600 transition hover:bg-rose-50"
            >
              <Ban size={14} /> Reject
            </button>
          </>
        )}
      </div>
      )}
      {err && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-rose-600">
          <AlertTriangle size={12} /> {err}
        </div>
      )}
    </div>
  );
}

/* ---------------- reject modal ---------------- */
function RejectModal({ pipeId, stageNo, onClose }) {
  const rejectMut = useRejectStage();
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const stage = STAGES[stageNo - 1];
  // The admin's list for THIS station. Free text was the old behaviour and it
  // made rejections uncountable — the same fault recorded four different ways.
  const reasonsQ = useCngReasons("reject", stageNo);
  const reasons = reasonsQ.data?.reasons || [];
  // "Other" is deliberate, not a loophole. Without it an operator whose fault
  // isn't listed picks the nearest wrong one just to get the pipe out of the
  // way, which corrupts the counts far worse than a free-text row does — and
  // the odd "Other" entry is itself the signal that the list needs a new reason.
  const OTHER = "__other__";
  const finalReason = reason === OTHER ? other.trim() : reason.trim();

  function submit(e) {
    e.preventDefault();
    if (!finalReason) return;
    rejectMut.mutate(
      { pipeId, stageNo, reason: finalReason },
      { onSuccess: onClose },
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-rose-600 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Ban size={18} />
            <div>
              <h2 className="text-[15px] font-semibold">Reject pipe</h2>
              <p className="font-mono text-[11px] text-rose-100">
                {pipeId} · {stage?.n}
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
        <form onSubmit={submit} className="p-5">
          <label className="mb-1 block text-xs font-semibold text-gray-600">
            Reason for rejection <span className="text-rose-500">*</span>
          </label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            autoFocus
            className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400"
          >
            <option value="">Select a reason…</option>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
            <option value={OTHER}>Other — type it below</option>
          </select>
          {reason === OTHER && (
            <textarea
              value={other}
              onChange={(e) => setOther(e.target.value)}
              rows={2}
              autoFocus
              placeholder="Describe the fault"
              className="mt-2 w-full resize-none rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400"
            />
          )}
          <p className="mt-1.5 text-[11px] text-gray-400">
            The pipe is halted here and recorded as rejected with this reason.
          </p>
          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={rejectMut.isPending || !finalReason}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
            >
              {rejectMut.isPending ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Rejecting…
                </>
              ) : (
                <>
                  <Ban size={15} /> Confirm rejection
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}