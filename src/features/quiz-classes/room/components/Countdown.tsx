"use client";

import { memo, useEffect, useRef, useState } from "react";
import { msLeft } from "../model";
import { playTick } from "../sounds";

/**
 * Time left until a server deadline, corrected for this device's clock.
 * `frozenMs`: show this instead (the main countdown while someone answers).
 */
export function useTimeLeft(deadline: string | null | undefined, offset: number, { paused = false, frozenMs = null as number | null } = {}) {
  const [ms, setMs] = useState(() => (frozenMs != null ? frozenMs : msLeft(deadline, offset)));
  useEffect(() => {
    if (frozenMs != null || paused || !deadline) {
      setMs(frozenMs ?? (paused ? msLeft(deadline, offset) : 0));
      return;
    }
    const update = () => setMs(msLeft(deadline, offset));
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [deadline, offset, paused, frozenMs]);
  return ms;
}

/**
 * A countdown ring with the seconds in the middle. The ring is one SVG stroke;
 * the last five seconds turn red and tick (when sound is on).
 */
export const CountdownRing = memo(function CountdownRing({
  ms,
  totalMs,
  size = 64,
  ticking = true,
  label,
}: {
  ms: number;
  totalMs: number;
  size?: number;
  ticking?: boolean;
  label: string;
}) {
  const seconds = Math.ceil(ms / 1000);
  const fraction = totalMs > 0 ? Math.min(1, ms / totalMs) : 0;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const urgent = seconds <= 5 && ms > 0;
  const lastTick = useRef<number | null>(null);

  useEffect(() => {
    if (!ticking || !urgent || lastTick.current === seconds) return;
    lastTick.current = seconds;
    playTick(seconds <= 1);
  }, [seconds, urgent, ticking]);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`${label}: ${seconds} seconds left`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={urgent ? "#f5313b" : "currentColor"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          className="text-primary transition-[stroke-dashoffset] duration-200 ease-linear motion-reduce:transition-none"
        />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums ${urgent ? "text-[#ff7a80]" : "text-white"}`}>
        {seconds}
      </span>
    </div>
  );
});
