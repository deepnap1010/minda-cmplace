// Minda_frontend/src/cng/components/StageAnimation.jsx
import { useRef, useEffect } from 'react'
import gsap from 'gsap'
import { useCngStageQueue } from '../hooks/useCng'
import { TOTAL_STAGES } from '../data/stages'

// Animated "process view" for the selected stage — a 3D-shaded steel CNG
// cylinder undergoing the real operation at that station, driven by GSAP.
// Stage 1 cut · 2 bottom dome · 3 inspect · 4 mark · 5 neck.

// Captions keyed by animation, matching SCENES.
const CAPTIONS_BY_KEY = {
  cut: ['Pipe Cutting', 'Cutting the raw steel pipe to length'],
  spin: ['Bottom Spinning', 'Spinning the closed bottom dome'],
  mill: ['Bottom Milling', 'Inspecting shape, size & wall'],
  mark: ['Cyl. Sr. No. Marking', 'Marking the unique serial number'],
  neck: ['Neck Spinning', 'Spinning the neck at the top end'],
}

function Defs() {
  return (
    <defs>
      {/* cylindrical steel shading (light specular band down the middle) */}
      <linearGradient id="cngSteel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#8290a3" />
        <stop offset="0.2" stopColor="#e2e8f0" />
        <stop offset="0.44" stopColor="#f8fafc" />
        <stop offset="0.64" stopColor="#c4cedb" />
        <stop offset="1" stopColor="#586475" />
      </linearGradient>
      <radialGradient id="cngCap" cx="0.42" cy="0.36" r="0.85">
        <stop offset="0" stopColor="#f1f5f9" />
        <stop offset="1" stopColor="#7a8697" />
      </radialGradient>
    </defs>
  )
}
const svgCls = 'block w-full'
const svgStyle = { height: 150 } // shrunk from 220 so live gauges are visible up-front without scrolling

// left open bore (raw tube end)
const Bore = ({ cx }) => (<><ellipse cx={cx} cy="140" rx="12" ry="34" fill="#475569" /><ellipse cx={cx} cy="140" rx="7.5" ry="26" fill="#1e293b" /></>)
const Shadow = () => <ellipse cx="220" cy="206" rx="150" ry="12" fill="#0f172a" opacity="0.08" />

/* ---------------------------- 1 · Pipe Cutting ---------------------------- */
function CutScene() {
  const ref = useRef(null)
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to('.cng-saw', { rotation: 360, svgOrigin: '292 132', repeat: -1, duration: 1, ease: 'none' })
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.5 })
      tl.set('.cng-offcut', { x: 0, y: 0, opacity: 1 })
        .set('.cng-sawrig', { y: -86 })
        .set('.cng-cutface', { opacity: 0 })
        .to('.cng-sawrig', { y: -8, duration: 0.75, ease: 'power2.in' })
        .to('.cng-cutface', { opacity: 1, duration: 0.15 }, '-=0.12')
        .to('.cng-offcut', { x: 46, y: 12, opacity: 0, duration: 0.7, ease: 'power1.in' }, '+=0.05')
        .to('.cng-sawrig', { y: -86, duration: 0.5, ease: 'power2.out' }, '-=0.45')
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={ref}>
      <svg viewBox="0 0 440 240" className={svgCls} style={svgStyle}><Defs /><Shadow />
        {/* fixed pipe segment */}
        <rect x="58" y="106" width="234" height="68" fill="url(#cngSteel)" />
        <Bore cx="58" />
        <ellipse className="cng-cutface" cx="292" cy="140" rx="10" ry="34" fill="#334155" />
        {/* off-cut piece */}
        <g className="cng-offcut">
          <rect x="292" y="106" width="88" height="68" fill="url(#cngSteel)" />
          <ellipse cx="380" cy="140" rx="12" ry="34" fill="url(#cngCap)" />
          <ellipse cx="292" cy="140" rx="10" ry="34" fill="#334155" />
        </g>
        {/* saw rig (plunges) */}
        <g className="cng-sawrig">
          <rect x="288" y="-40" width="8" height="130" fill="#94a3b8" />
          <g className="cng-saw">
            <circle cx="292" cy="132" r="38" fill="none" stroke="#2563eb" strokeWidth="7" strokeDasharray="7 6" />
            <circle cx="292" cy="132" r="29" fill="#dbeafe" stroke="#60a5fa" strokeWidth="2" />
            <circle cx="292" cy="132" r="5" fill="#2563eb" />
          </g>
        </g>
      </svg>
    </div>
  )
}

/* --------------------------- 2 · Bottom Spinning -------------------------- */
function Chuck({ cx }) {
  return (
    <g className="cng-chuck">
      <circle cx={cx} cy="140" r="30" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" />
      {[0, 60, 120, 180, 240, 300].map((a) => <rect key={a} x={cx - 4} y="107" width="8" height="13" fill="#64748b" transform={`rotate(${a} ${cx} 140)`} />)}
      <circle cx={cx} cy="140" r="7" fill="#475569" />
    </g>
  )
}
function Roller() {
  return (
    <g className="cng-roller">
      <circle cx="394" cy="140" r="15" fill="#e2e8f0" stroke="#475569" strokeWidth="3" />
      <circle cx="394" cy="140" r="4" fill="#475569" />
    </g>
  )
}
function SpinScene() {
  const ref = useRef(null)
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to('.cng-chuck', { rotation: 360, svgOrigin: '72 140', repeat: -1, duration: 1.3, ease: 'none' })
      gsap.fromTo('.cng-spec', { x: 0 }, { x: 48, repeat: -1, yoyo: true, duration: 1, ease: 'sine.inOut' })
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.6 })
      tl.set('.cng-dome', { scaleX: 0, svgOrigin: '328 140' })
        .set('.cng-bore', { opacity: 1 })
        .set('.cng-roller', { x: 60, opacity: 0 })
        .to('.cng-roller', { x: 0, opacity: 1, duration: 0.5, ease: 'power2.out' })
        .to('.cng-bore', { opacity: 0, duration: 0.35 }, '-=0.1')
        .to('.cng-dome', { scaleX: 1, svgOrigin: '328 140', duration: 0.7, ease: 'power2.out' }, '-=0.25')
        .to('.cng-roller', { x: '-=3', duration: 0.1, yoyo: true, repeat: 4 }, '-=0.35')
        .to('.cng-roller', { x: 60, opacity: 0, duration: 0.4, ease: 'power1.in' }, '+=0.35')
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={ref}>
      <svg viewBox="0 0 440 240" className={svgCls} style={svgStyle}><Defs /><Shadow />
        <Chuck cx="72" />
        <rect x="72" y="106" width="256" height="68" fill="url(#cngSteel)" />
        <rect className="cng-spec" x="96" y="112" width="9" height="56" rx="4.5" fill="#ffffff" opacity="0.55" />
        <ellipse className="cng-bore" cx="328" cy="140" rx="11" ry="34" fill="#334155" />
        <path className="cng-dome" d="M328 106 Q362 140 328 174 Z" fill="url(#cngCap)" stroke="#94a3b8" strokeWidth="1" />
        <Roller />
      </svg>
    </div>
  )
}

/* --------------------------- 3 · Bottom Milling --------------------------- */
function MillScene({ pipe }) {
  const ref = useRef(null)
  // The pipe's ACTUAL bore, as recorded at Pipe Cutting (cng_cylinder.diameter).
  // This used to be a hardcoded "Ø 232" on every pipe at every plant — a made-up
  // measurement drawn on an inspection station, which is the one place a fabricated
  // number is least excusable.
  //
  // Deliberately NOT passed through fmt() from lib/format.js: that rounds anything
  // >= 100 to a whole number, so a 317.2 mm bore would render as 317. Rounding away
  // a tenth of a millimetre on an inspection callout defeats the point of showing it.
  //
  // diameter is FLOAT NULL — the cut form's "317.2" is only a placeholder, so an
  // operator can leave it blank. When there's no measurement the callout is not
  // drawn at all, rather than showing "Ø —" or a stand-in. GSAP no-ops on selectors
  // that match nothing, so the timeline below is unaffected.
  const dia = pipe?.diameter
  const hasDia = typeof dia === 'number' && Number.isFinite(dia) && dia > 0
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.cng-scan', { x: 0 }, { x: 250, repeat: -1, duration: 1.7, ease: 'none' })
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.5 })
      tl.set('.cng-jaw-t', { y: -46 }).set('.cng-jaw-b', { y: 46 }).set(['.cng-dim', '.cng-check'], { opacity: 0 }).set('.cng-check', { scale: 0, svgOrigin: '250 88' })
        .to('.cng-jaw-t', { y: 0, duration: 0.6, ease: 'power2.out' })
        .to('.cng-jaw-b', { y: 0, duration: 0.6, ease: 'power2.out' }, '<')
        .to('.cng-dim', { opacity: 1, duration: 0.3 })
        .to('.cng-check', { opacity: 1, scale: 1, svgOrigin: '250 88', duration: 0.4, ease: 'back.out(2)' }, '+=0.1')
        .to({}, { duration: 0.5 })
        .to('.cng-jaw-t', { y: -46, duration: 0.5 }).to('.cng-jaw-b', { y: 46, duration: 0.5 }, '<')
        .to(['.cng-dim', '.cng-check'], { opacity: 0, duration: 0.3 }, '<')
    }, ref)
    return () => ctx.revert()
  }, [hasDia])
  return (
    <div ref={ref}>
      <svg viewBox="0 0 440 240" className={svgCls} style={svgStyle}><Defs /><Shadow />
        <rect x="72" y="106" width="256" height="68" fill="url(#cngSteel)" />
        <path d="M328 106 Q360 140 328 174 Z" fill="url(#cngCap)" />
        <Bore cx="72" />
        <rect className="cng-scan" x="74" y="106" width="14" height="68" fill="#22d3ee" opacity="0.35" />
        {/* caliper jaws */}
        <g className="cng-jaw-t"><rect x="168" y="82" width="96" height="12" rx="3" fill="#334155" /><rect x="210" y="94" width="12" height="12" fill="#334155" /></g>
        <g className="cng-jaw-b"><rect x="168" y="186" width="96" height="12" rx="3" fill="#334155" /><rect x="210" y="174" width="12" height="12" fill="#334155" /></g>
        {/* Dimension callout — only when this pipe actually has a recorded bore. */}
        {hasDia && (
          <g className="cng-dim">
            <line x1="360" y1="106" x2="360" y2="174" stroke="#0ea5e9" strokeWidth="2" />
            <line x1="354" y1="106" x2="366" y2="106" stroke="#0ea5e9" strokeWidth="2" />
            <line x1="354" y1="174" x2="366" y2="174" stroke="#0ea5e9" strokeWidth="2" />
            <text x="372" y="146" fontSize="15" fontWeight="700" fill="#0369a1">Ø {dia}</text>
          </g>
        )}
        <g className="cng-check"><circle cx="250" cy="88" r="15" fill="#10b981" /><path d="M243 88 l5 5 l9 -11" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
      </svg>
    </div>
  )
}

/* ----------------------- 4 · Cyl. Sr. No. Marking ------------------------- */
function MarkScene({ pipeId }) {
  const ref = useRef(null)
  const serial = pipeId || 'V————'
  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.6 })
      tl.set('.cng-mhead', { x: 0 }).set('.cng-serial-clip', { attr: { width: 0 } }).set('.cng-serial', { opacity: 1 })
        .to('.cng-mhead', { x: 182, duration: 1.6, ease: 'power1.inOut' })
        .to('.cng-serial-clip', { attr: { width: 182 }, duration: 1.6, ease: 'power1.inOut' }, '<')
        .to({}, { duration: 0.7 })
        .to('.cng-serial', { opacity: 0, duration: 0.4 })
        .to('.cng-mhead', { x: 0, duration: 0.01 }, '>')
    }, ref)
    return () => ctx.revert()
  }, [pipeId])
  return (
    <div ref={ref}>
      <svg viewBox="0 0 440 240" className={svgCls} style={svgStyle}><Defs /><Shadow />
        <rect x="72" y="106" width="256" height="68" fill="url(#cngSteel)" />
        <path d="M328 106 Q360 140 328 174 Z" fill="url(#cngCap)" />
        <Bore cx="72" />
        <clipPath id="cngSerialClip"><rect className="cng-serial-clip" x="124" y="120" width="0" height="42" /></clipPath>
        <text className="cng-serial" clipPath="url(#cngSerialClip)" x="128" y="146" fontSize="13" fontWeight="800" fill="#111827" fontFamily="ui-monospace, monospace">{serial}</text>
        <g className="cng-mhead">
          <rect x="115" y="66" width="18" height="34" rx="3" fill="#334155" />
          <path d="M115 100 l9 13 l9 -13 Z" fill="#334155" />
          <circle cx="124" cy="118" r="3" fill="#2563eb" />
        </g>
      </svg>
    </div>
  )
}

/* ---------------------------- 5 · Neck Spinning --------------------------- */
function NeckScene({ pipeId }) {
  const ref = useRef(null)
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to('.cng-chuck', { rotation: 360, svgOrigin: '72 140', repeat: -1, duration: 1.3, ease: 'none' })
      gsap.fromTo('.cng-spec', { x: 0 }, { x: 44, repeat: -1, yoyo: true, duration: 1, ease: 'sine.inOut' })
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.6 })
      tl.set('.cng-neck', { scaleX: 0, svgOrigin: '308 140' })
        .set('.cng-bore', { opacity: 1 })
        .set('.cng-roller', { x: 46, opacity: 0 })
        .to('.cng-roller', { x: 0, opacity: 1, duration: 0.5, ease: 'power2.out' })
        .to('.cng-bore', { opacity: 0, duration: 0.35 }, '-=0.1')
        .to('.cng-neck', { scaleX: 1, svgOrigin: '308 140', duration: 0.75, ease: 'power2.out' }, '-=0.25')
        .to('.cng-roller', { x: '-=3', duration: 0.1, yoyo: true, repeat: 4 }, '-=0.35')
        .to('.cng-roller', { x: 46, opacity: 0, duration: 0.4, ease: 'power1.in' }, '+=0.35')
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={ref}>
      <svg viewBox="0 0 440 240" className={svgCls} style={svgStyle}><Defs /><Shadow />
        <Chuck cx="72" />
        {/* bottom dome (already formed in stage 2) at the left, straight body */}
        <path d="M96 106 Q64 140 96 174 Z" fill="url(#cngCap)" />
        <rect x="96" y="106" width="212" height="68" fill="url(#cngSteel)" />
        <rect className="cng-spec" x="120" y="112" width="9" height="56" rx="4.5" fill="#ffffff" opacity="0.55" />
        {/* serial marked at the previous station, carried to Neck Spinning */}
        {pipeId && <text x="126" y="145" fontSize="11" fontWeight="700" fill="#1f2937" opacity="0.82" fontFamily="ui-monospace, monospace">{pipeId}</text>}
        <ellipse className="cng-bore" cx="308" cy="140" rx="11" ry="34" fill="#334155" />
        {/* neck: taper + small neck cylinder (grows in) */}
        <g className="cng-neck">
          <path d="M308 106 L340 121 L340 159 L308 174 Z" fill="url(#cngSteel)" />
          <rect x="338" y="121" width="20" height="38" rx="2" fill="url(#cngSteel)" />
          <ellipse cx="358" cy="140" rx="5" ry="19" fill="url(#cngCap)" />
        </g>
        <g className="cng-roller"><circle cx="380" cy="126" r="13" fill="#e2e8f0" stroke="#475569" strokeWidth="3" /><circle cx="380" cy="126" r="4" fill="#475569" /></g>
      </svg>
    </div>
  )
}

/* --------------------------- placeholder scene --------------------------- */
// Shown for any stage with no animation of its own — i.e. every stage the admin
// adds. Each scene above is hand-drawn for one physical operation (saw geometry,
// roller path, caliper jaws), so a scene for a new operation cannot be generated;
// it has to be written. This keeps the Process view honest until someone does.
//
// TO ADD ONE:
//   1. write a Scene component here, same shape as the others
//   2. register it in SCENES under a key, e.g. `heat: HeatScene`
//   3. add that key to ANIMATIONS in components/StageConfigModal.jsx
//   4. pick it for the stage in Stages → Manage stages
// Nothing else changes.
function PlaceholderScene({ pipeId }) {
  const ref = useRef(null)
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to('.cng-ph-cyl', { y: -4, repeat: -1, yoyo: true, duration: 1.6, ease: 'sine.inOut' })
      gsap.fromTo('.cng-spec', { x: 0 }, { x: 48, repeat: -1, yoyo: true, duration: 1.4, ease: 'sine.inOut' })
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={ref}>
      <svg viewBox="0 0 440 240" className={svgCls} style={svgStyle}><Defs /><Shadow />
        <g className="cng-ph-cyl">
          <path d="M96 106 Q64 140 96 174 Z" fill="url(#cngCap)" />
          <rect x="96" y="106" width="248" height="68" fill="url(#cngSteel)" />
          <rect className="cng-spec" x="120" y="112" width="9" height="56" rx="4.5" fill="#ffffff" opacity="0.55" />
          <ellipse cx="344" cy="140" rx="11" ry="34" fill="#334155" />
          {pipeId && <text x="128" y="145" fontSize="11" fontWeight="700" fill="#1f2937" opacity="0.82" fontFamily="ui-monospace, monospace">{pipeId}</text>}
        </g>
        <text x="220" y="212" textAnchor="middle" fontSize="11" fill="#94a3b8" fontWeight="600">No process view for this stage yet</text>
      </svg>
    </div>
  )
}

// Keyed by cng_stage.animation_key — NOT by stage number. A stage's number is its
// position in the line, which says nothing about what physically happens there,
// and the admin can now add stages the code has never heard of. An unknown or
// empty key falls back to the placeholder rather than to CutScene, which used to
// mean a new stage 6 would show a saw cutting pipe. That was worse than nothing.
const SCENES = { cut: CutScene, spin: SpinScene, mill: MillScene, mark: MarkScene, neck: NeckScene }

export default function StageAnimation({ stageNo, animationKey, title: titleIn }) {
  const Scene = SCENES[animationKey] || PlaceholderScene
  const fallback = [titleIn || `Stage ${stageNo}`, 'Process view not defined for this stage']
  const [title, sub] = (animationKey && CAPTIONS_BY_KEY[animationKey]) || fallback
  // The pipe actually being worked at this station: the in-progress one, else the
  // one that is next up.
  //
  // `list[0]` was wrong — the first row can be a PAUSED pipe, which by definition
  // is the one nobody is working. The station would be about to start pipe B while
  // the process view named parked pipe A. Paused is skipped here for the same
  // reason machineHead() skips it on the server and the queue's headId skips it in
  // CngLiveProcessing: a paused pipe is not the next job.
  const q = useCngStageQueue(stageNo)
  const list = q.data?.data || []
  const pipe =
    list.find((p) => p.status === 'in-progress') ||
    list.find((p) => p.status !== 'paused') ||
    null
  const pipeId = pipe?.pipeId || null
  return (
    <div className="mt-3 border-t border-gray-100 pt-3">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Process view</span>
        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-600">Stage {stageNo}/{TOTAL_STAGES}</span>
      </div>
      <div className="overflow-hidden rounded-xl bg-gradient-to-b from-slate-50 to-white ring-1 ring-slate-100">
        <Scene key={stageNo} pipeId={pipeId} pipe={pipe} />
      </div>
      <div className="mt-2 text-center text-[12.5px] text-gray-500"><span className="font-semibold text-gray-700">{title}</span> — {sub}{pipeId ? <> · <span className="font-mono text-gray-600">{pipeId}</span></> : null}</div>
    </div>
  )
}