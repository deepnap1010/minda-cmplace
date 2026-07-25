import { useEffect, useId, useRef } from "react";
import gsap from "gsap";

/*
 * RingGauge — an animated doughnut gauge.
 *
 * A thick 270° ring (gap centred at the bottom) with a colour-graded value arc,
 * a soft blurred glow, and a count-up number in the middle. Every visual change
 * is driven by a single GSAP tween so the arc *sweeps* to its target and the
 * number *counts* to it, instead of snapping. While `running`, the glow gently
 * breathes to signal live data.
 */
export function RingGauge({
  fraction,
  value,
  color = "#2563eb",
  format = (v) => `${Math.round(v)}`,
  size = 130,
  thickness = 13,
  sweep = 270,
  running = false,
  numClass = "font-mono text-2xl font-semibold tabular-nums",
  numStyle,
  children,
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - thickness) / 2 - 2;
  const C = 2 * Math.PI * r;
  const arcFrac = Math.min(1, sweep / 360);
  const trackLen = arcFrac * C;
  // rotate so the (360-sweep) gap sits centred at the bottom; full rings start at top
  const rot = sweep >= 360 ? -90 : 90 + (360 - sweep) / 2;

  const gradId = `rg-${useId().replace(/:/g, "")}`;
  const valRef = useRef(null);
  const glowRef = useRef(null);
  const numRef = useRef(null);
  const anim = useRef({ f: 0, v: value });

  // sweep the arc + count the number toward the latest target
  useEffect(() => {
    const o = anim.current;
    const target = Math.max(
      0,
      Math.min(1, Number.isFinite(fraction) ? fraction : 0),
    );
    const tween = gsap.to(o, {
      f: target,
      v: value,
      duration: 1.1,
      ease: "power3.out",
      onUpdate: () => {
        const dash = `${o.f * trackLen} ${C}`;
        if (valRef.current) valRef.current.style.strokeDasharray = dash;
        if (glowRef.current) glowRef.current.style.strokeDasharray = dash;
        if (numRef.current) numRef.current.textContent = format(o.v);
      },
    });
    return () => tween.kill();
  }, [fraction, value, trackLen, C, format]);

  // breathing glow while streaming, calm otherwise
  useEffect(() => {
    if (!glowRef.current) return undefined;
    if (running) {
      const t = gsap.to(glowRef.current, {
        opacity: 0.5,
        duration: 1.1,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
      return () => t.kill();
    }
    gsap.set(glowRef.current, { opacity: 0.25 });
    return undefined;
  }, [running]);

  return (
    <div
      className="relative mx-auto w-full"
      style={{ maxWidth: size, aspectRatio: "1 / 1" }}
    >
      {/* viewBox + 100% width = the gauge scales DOWN to fit its grid cell
          instead of overflowing at a fixed pixel size and overlapping the
          neighbour. maxWidth keeps it from blowing up on wide screens. */}
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width="100%"
        height="100%"
        className="block"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.5" />
            <stop offset="100%" stopColor={color} stopOpacity="1" />
          </linearGradient>
        </defs>
        {/* track */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="#eceff3"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${trackLen} ${C}`}
          transform={`rotate(${rot} ${cx} ${cy})`}
        />
        {/* blurred glow beneath the value arc */}
        <circle
          ref={glowRef}
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={thickness + 3}
          strokeLinecap="round"
          strokeDasharray={`0 ${C}`}
          transform={`rotate(${rot} ${cx} ${cy})`}
          style={{ filter: "blur(6px)", opacity: 0.25 }}
        />
        {/* value arc */}
        <circle
          ref={valRef}
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`0 ${C}`}
          transform={`rotate(${rot} ${cx} ${cy})`}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span ref={numRef} className={numClass} style={numStyle}>
          {format(value)}
        </span>
        {children}
      </div>
    </div>
  );
}