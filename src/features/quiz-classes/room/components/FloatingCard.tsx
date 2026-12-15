"use client";

import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronUp, GripHorizontal, Minus } from "lucide-react";
import { tap } from "../../lib/haptics";
import { useRoom, useRoomStore } from "../store";
import { useTimeLeft } from "./Countdown";

const KEY = "hallos.quiz.card";
const STEP = 24;
const isPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;

type Spot = { x: number; y: number };
const read = (): Spot => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return { x: saved.x, y: saved.y };
  } catch {
    // Storage off or broken: start in place.
  }
  return { x: 0, y: 0 };
};

/**
 * The question card, movable and foldable so it never blocks the view. Drag
 * the grip (up and down on phones, anywhere on computers; arrow keys work
 * too, double-click puts it back), or fold it to a small bar with the
 * question number and time left. It opens again by itself for a new question
 * or when you're picked to answer. The spot is remembered on this device.
 */
export const FloatingCard = memo(function FloatingCard({ children }: { children: ReactNode }) {
  const store = useRoomStore();
  const round = useRoom((s) => s.round);
  const paused = useRoom((s) => Boolean(s.paused));
  const mine = useRoom((s) => s.round?.status === "answering" && s.round.answererId === s.me.userId);
  const [spot, setSpot] = useState<Spot>({ x: 0, y: 0 });
  const [folded, setFolded] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; base: Spot; now: Spot } | null>(null);
  // The transform on the element right now (mid-drag it runs ahead of `spot`).
  const applied = useRef<Spot>({ x: 0, y: 0 });
  applied.current = drag.current ? drag.current.now : spot;

  // The saved spot, pulled back on screen if this screen is smaller than last time.
  useEffect(() => {
    const saved = read();
    setSpot(saved);
    const frame = requestAnimationFrame(() => {
      applied.current = saved;
      const fixed = clamp(saved);
      if (fixed.x !== saved.x || fixed.y !== saved.y) setSpot(fixed);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, []);

  // A new question, or your turn to answer: open it.
  const roundId = round?.id ?? null;
  useEffect(() => setFolded(false), [roundId]);
  useEffect(() => {
    if (mine) setFolded(false);
  }, [mine]);

  const active = round && (round.status === "open" || round.status === "answering");
  const ms = useTimeLeft(round?.deadlineAt, store.offset(), { paused, frozenMs: round?.status === "answering" ? round.remainingMs ?? 0 : active ? null : 0 });

  /** Keeps the card on screen (under the top bar, above the bottom edge). */
  const clamp = useCallback((next: Spot): Spot => {
    const el = boxRef.current;
    if (!el) return next;
    const rect = el.getBoundingClientRect();
    const base = applied.current;
    const left = rect.left - base.x;
    const top = rect.top - base.y;
    const minY = 64 - top;
    const maxY = window.innerHeight - 8 - (top + rect.height);
    const minX = 8 - left;
    const maxX = window.innerWidth - 8 - (left + rect.width);
    return {
      x: isPhone() ? 0 : Math.min(Math.max(next.x, minX), Math.max(minX, maxX)),
      y: Math.min(Math.max(next.y, minY), Math.max(minY, maxY)),
    };
  }, []);

  const save = (next: Spot) => {
    setSpot(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Not remembered this time.
    }
  };

  const onDown = (e: React.PointerEvent) => {
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, base: spot, now: spot };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = boxRef.current;
    if (!d || !el || d.id !== e.pointerId) return;
    d.now = clamp({ x: d.base.x + (e.clientX - d.sx), y: d.base.y + (e.clientY - d.sy) });
    applied.current = d.now;
    // Straight to the element while dragging: no re-render per frame.
    el.style.transform = `translate3d(${d.now.x}px, ${d.now.y}px, 0)`;
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (d.now.x !== d.base.x || d.now.y !== d.base.y) save(d.now);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const move: Record<string, Spot> = { ArrowUp: { x: 0, y: -STEP }, ArrowDown: { x: 0, y: STEP }, ArrowLeft: { x: -STEP, y: 0 }, ArrowRight: { x: STEP, y: 0 } };
    const by = move[e.key];
    if (!by) return;
    e.preventDefault();
    save(clamp({ x: spot.x + by.x, y: spot.y + by.y }));
  };

  if (!round) return null;
  const secs = Math.ceil(ms / 1000);
  const time = active ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : null;

  return (
    <div
      ref={boxRef}
      data-testid="floating-card"
      className="pointer-events-auto mx-auto w-full max-w-xl px-3 will-change-transform"
      style={{ transform: `translate3d(${spot.x}px, ${spot.y}px, 0)` }}
    >
      <div className={`flex items-center justify-center gap-1.5 pb-1.5 ${folded ? "hidden" : ""}`}>
        <button
          type="button"
          data-testid="card-grip"
          aria-label="Move the question. Arrow keys move it, double-click puts it back"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          onDoubleClick={() => save({ x: 0, y: 0 })}
          className="flex h-8 touch-none cursor-grab items-center gap-1 rounded-full bg-black/55 px-3 text-white/75 active:cursor-grabbing"
        >
          <GripHorizontal className="h-4 w-4" aria-hidden />
          <span className="text-[11px] font-semibold uppercase tracking-wider">Move</span>
        </button>
        <button
          type="button"
          data-testid="card-fold"
          aria-label="Fold the question away"
          onClick={() => {
            tap();
            setFolded(true);
          }}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white/75 hover:text-white"
        >
          <Minus className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {folded ? (
        <button
          type="button"
          data-testid="card-folded"
          onClick={() => {
            tap();
            setFolded(false);
          }}
          aria-label={`Show question ${round.number}`}
          className="mx-auto flex min-h-11 items-center gap-2.5 rounded-full border border-[#3ee8ff]/30 bg-[#0a1230]/90 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
        >
          <span className="rounded-full bg-[#3ee8ff] px-2.5 py-1 text-xs font-extrabold text-[#0a1230]">Q{round.number}</span>
          {time ? <span className="tabular-nums text-white/85">{time}</span> : <span className="text-white/70">Closed</span>}
          <ChevronUp className="h-4 w-4 text-white/60" aria-hidden />
        </button>
      ) : (
        children
      )}
    </div>
  );
});
