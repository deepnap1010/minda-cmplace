# CNG PROCESS — frontend module

Self-contained feature module for **CNG cylinder tracking & process automation**,
added into the MINDA platform. Mirrors the backend module at
`Minda_backend/src/cng`. Everything CNG-specific lives under this folder; the host
app only references it through the 3 integration points below.

```
src/cng/
├── README.md            ← you are here
├── routes.jsx           ← the module's own route list (mounted by the host)
├── pages/               ← the 4 route screens
│   ├── CngDashboard.jsx        line KPIs · stage occupancy · recent activity
│   ├── CngLiveProcessing.jsx   Pipe Cutting form + per-station console
│   ├── CngMachines.jsx         per-machine live/last readings + current pipe
│   └── CngHistory.jsx          pipe genealogy + per-machine time-series
├── components/          ← MachineModal, Gauge
├── hooks/               ← useCng.js (queries + operator-flow mutations)
├── data/
│   └── stages.js               the 5 stages + CUTTING_FORM config
└── lib/                 ← status.js, format.js
```

## Integration points (outside this folder — host-owned)

| File | What it adds |
| --- | --- |
| `src/routes/AppRoute.jsx` | imports `cngRoutes` and mounts them under the protected layout |
| `src/config/permissions.js` | the `CNG_PROCESS` permission group |
| `src/Components/Sidebar.jsx` | the `CNG_PROCESS` sidebar menu |

## The line (5 stages)

Pipe Cutting → Bottom Spinning → Bottom Milling → Cyl. Sr. No. Marking → Neck
Spinning. (Stages after Neck Spinning were removed.)

**Bottom Spinning** and **Neck Spinning** are IoT machine stations (live gauges);
the other three are **manual** operator stations (no machine).

## Workflow

1. **Pipe Cutting (Stage 1)** — the operator fills the cut form (heat number,
   Length A/B/C, Thickness A/B/C, taper, diameter, **material size** [dropdown],
   **model**, shift, line, machine, optional operator) and submits. The **Pipe ID
   is composed automatically** as `Pipecutting<machine>-<model>-<serial>` (e.g.
   `Pipecutting1-60-V40958`). The litre **model** picks the serial prefix —
   **60 L → V**, **55 L → TK**, **65 L → C** — over one global auto-incrementing
   number (so the queue stays FIFO across models). The **Heat Number is sticky**:
   it survives form submit and page reload (persisted in `localStorage`; the
   operator can still edit it). **Submitting completes the cut and sends the pipe
   straight to Bottom Spinning's queue** — there is no Done/Reject at Pipe Cutting
   (the cut is recorded as stage-1 done, with the measurements, for history). The
   table below the form is a read-only **"Recently cut"** log.
2. **Each downstream station** (Bottom Spinning … Neck Spinning) — cut pipes pile
   into the station's **queue** (the operator sees how many are waiting). The
   operator works **one pipe at a time, in FIFO order**: only the *head* (the
   earliest-cut pipe) can be started, and only when nothing else is running here.
   **Complete** hands it to the next station's queue; **Reject** (with a reason)
   halts it.
3. **Queues build up, flow never blocks:** completing a stage always moves the
   pipe into the next queue — Pipe Cutting never waits for a downstream station to
   clear. **Strict single-piece FIFO** at every station: *the pipe cut first is
   done first, then the second, then the third* (enforced server-side). Track any
   pipe by its ID.

## `cng_cylinder` schema

`pipe_id` · `serial_number` (V-part) · `model` (litre) · `machine` · `heat_no` ·
`length_a/b/c` · `thickness_a/b/c` · `taper` · `diameter` · `material_size` ·
`line` · `shift` · `assigned_operator` (optional) · `current_stage` · `status` ·
`fail_stage` · timestamps. (No quantity / grade / OD / wall / cut-length columns.)

## Backend API (`/api/v1/cng/*`)

- `GET  /cng/next-serial?model=60` — next serial to preview: returns the global
  `number`; the prefix follows the model (60→V, 55→TK, 65→C).
- `POST /cng/cylinders` — **Pipe Cutting entry**: body `{ heat, model*, machine, lengthA..C, thicknessA..C, taper, diameter, materialSize, line, shift, assignedOperator }` → composes the Pipe ID + cuts one pipe (`* = required`).
- `POST /cng/cylinders/:id/start` · `/complete` · `/reject` — operator actions
- `GET  /cng/stages/:n/queue` — pipes waiting at a station
- `GET  /cng/machines` · `/machines/:id/readings` · `/cylinders/:id/trace` · `/dashboard`
- `POST /cng/machines` · `POST /cng/ingest` — machine/SAP push (x-api-key)

## Changelog

- **v17 — Open, schema-free telemetry ingest → dynamic live readings (current)**
  - `POST /cng/ingest` is now **open (no `x-api-key`)** and accepts the PLC
    contract `{ machineId, machineName, stageNo, timestamp, data:{…} }`. The
    `data` object is **dynamic** — every key is stored verbatim (backend
    `ingestReading` now writes them to `machine.meta.lastValues` and sets the
    machine's name/stage), so the dashboards expose whatever the PLC sends.
  - `LiveReadings` rewritten to render **whatever keys the machine reports**
    (found by `stageNo`, not a hard-coded sensor list) as value + real-trend
    tiles, polling so PLC pushes surface within seconds.
  - (v15 lazy-route self-heal + v16 GSAP→CSS are in the code; changelog entries
    were lost in a revert.)
- **v14 — Station queue capped at 6, scrolls beyond**
  - The right-column **Queue** (shared `StationConsole`, so every stage) now
    shows ~6 cards (`max-height: 690px`) and **scrolls vertically** when more
    than 6 pipes are waiting. Tune the `maxHeight` to change how many show.
- **v13 — "In the line" rail removed · Recently-cut scrolls sideways**
  - Removed the bottom **"In the line"** strip (Pipe ID search + live-pipe list)
    from Live Processing; dropped its dead `query`/`matches`/`Search` code.
  - **Recently cut** now scrolls **horizontally** (`min-w-full` table, columns
    keep full width) as well as vertically.
- **v12 — Recently-cut panel moved · Pipe history removed**
  - The read-only **Recently cut** log moved out of the Pipe Cutting station into
    the **left column under the Process view** — a fixed-height (≤420px),
    **vertically scrollable** panel with a sticky header (last 50 cuts).
  - Removed the dated **Pipe history** block from Live Processing (the full
    History screen still covers pipe history). `PipeHistory.jsx` is now unused.
- **v11 — Pipe Cutting submits straight to Bottom Spinning**
  - Submitting the cut form now **completes Pipe Cutting on submit** and queues the
    pipe directly at Bottom Spinning — the Done/Reject step at Pipe Cutting is gone.
    The cut is still recorded (stage-1 done + measurements) for history/trace.
  - The Pipe Cutting table is now a read-only **"Recently cut"** log (with a
    "Now at" column). `cuttingEntry` returns `nextStage`; the seed advances pipes
    from stage 2.
- **v10 — Animated process view (GSAP)**
  - Under the pipeline, a **Process view** renders a 3D-shaded steel CNG cylinder
    performing the selected stage's real operation, driven by GSAP timelines
    (`components/StageAnimation.jsx`, new `gsap` dependency, no external assets):
    1 Pipe Cutting — a spinning saw plunges and the off-cut separates ·
    2 Bottom Spinning — a roller spins the closed bottom **dome** ·
    3 Bottom Milling — a caliper measures Ø with a dimension callout + pass check ·
    4 Marking — a marking head sweeps and reveals the serial number ·
    5 Neck Spinning — a roller forms the tapered **neck**.
  - Updates with the selected stage (click a node to switch the animation).
- **v9 — Machine last-values + dated pipe history**
  - The Bottom Spinning / Neck Spinning readings panel now shows the machine's
    **last reported values** on the gauges with a "last updated" time (machines
    polled every 6s, so real telemetry via `/cng/ingest` appears); it streams
    live while a pipe is running at the station.
  - New **Pipe history** block below the readings, filterable by **Today / Week /
    Month** or a **specific date** — backend `listCylinders` gains `from`/`to`
    (over the cut date) and cylinders now expose `createdAt` / `completedAt`.
- **v8 — Live Processing layout + animated line (reverted)**
  - A full-width top overview + enlarged animated stage nodes (spinning machines,
    a cutting-machine saw glyph, connector flow) were trialled, then **rolled back
    per request** to the original **two-column layout** (overview beside the
    station console) with the **compact static pipeline**. The v9 live-readings
    panel and pipe history were kept.
- **v7 — Pipe Cutting form: models, prefixes, sticky heat**
  - **Model** dropdown is now 60 L / 55 L / 65 L, and the model sets the Pipe ID
    serial prefix — **60→V, 55→TK, 65→C** — over one global number.
  - **Material Size** is a dropdown (316 X 6.5, 317 X 7.0, 356 X 7.3, 232 X 5.4,
    267 X 6.0, 267 X 8.3).
  - **Heat Number** persists across submit + page reload (`localStorage`);
    editable. On submit only the per-pipe measurements clear.
- **v6 — Live machine readings (radial + graph)**
  - Only **two stations have IoT machines**: Bottom Spinning (SP-01) and Neck
    Spinning (NS-01). Pipe Cutting, Bottom Milling and Marking are **manual** — no
    machine, no gauges (they no longer appear on the Machines page either).
  - Each machine station streams its 4 signals once/sec while a pipe runs, shown
    as separate tiles (semicircular **radial gauge** + live **area sparkline**,
    last 30s), one distinct CVD-safe hue each:
    - Bottom Spinning — SPG Chuck, IHF Temp, DA Gas, PNG Pressure
    - Neck Spinning — IHF Coil, O₂, SPG Chuck, PNG Pressure
  - New `components/LiveReadings.jsx` + `sensors` specs on the auto stages in
    `stages.js` (`{ key, label, min, max, base, unit, dec }`); idle state when no
    pipe is running. Backend `stageHasMachine()` guards machine rows/readings to
    auto stages only.
- **v5 — Queues + strict FIFO single-piece flow**
  - Removed the WIP-1 downstream block: cut pipes **flow ahead freely** and pile
    into each station's queue (with a live waiting count).
  - **Strict FIFO** at every station — only the earliest-cut pipe (the *head*)
    can start/advance, one at a time. Enforced in `startStage` / `completeStage`
    (`getStageQueue` returns `seq`; the UI shows #1 “Next up”, others “In queue”).
- **v4 — Pipe Cutting form + dynamic Pipe ID**
  - Removed the separate Register step; the cut form lives **at Pipe Cutting**.
  - Form matches the plant sheet: Serial Number (auto), Heat Number, Length &
    Thickness measured at **A/B/C**, Taper, Diameter, Material Size, and Model /
    Shift / Line / Machine selects. **Operator is optional.**
  - **Dynamic Pipe ID** `Pipecutting1-<model>-V<serial>` — static prefix, model
    from the dropdown, serial auto-incrementing (new `GET /cng/next-serial`).
  - `cng_cylinder` reworked to A/B/C measurements + `serial_number` / `model` /
    `machine`; dropped grade / OD / wall / cut-length / quantity. Tables recreated.
  - **Cutting Stage Data** table on the Pipe Cutting station (Done / Reject).
- **v3 — Register step + 5-stage line**
  - Line trimmed to 5 stages (ends at Neck Spinning).
  - New **Register / "New pipe cut"** step before Pipe Cutting with the rich form
    (material + dimensions + context), **quantity** (creates N pipes), and
    **assigned operator**.
  - **Pipe IDs are auto-minted** on commit (`JF-<line>-P####`) — no manual entry.
  - `cng_cylinder` schema cleaned: added material/dimension/operator fields,
    dropped `serial`/`model`; quantity is not persisted. Tables recreated + reseeded.
  - Live Processing pipeline is now a single row (Register + 5 stations).
- **v2 — Operator station console**
  - Replaced the auto-advance simulation with a manual per-station flow: click a
    stage → its queue → Enter-ID / Start / Complete / Reject (with reason).
  - Single-piece flow, WIP = 1 per station downstream.
- **v1 — Initial CNG module**
  - Dashboard, Live Processing (animated pipeline), Machines, History screens;
    React Query data layer; module route encapsulation (`routes.jsx`).
