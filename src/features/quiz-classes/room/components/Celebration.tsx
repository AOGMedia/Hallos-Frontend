"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { success, tap } from "../../lib/haptics";
import type { RoomState } from "../api";
import { useRoomStore } from "../store";
import { playBuzz, playCheer, playPicked, playTimesUp, playWhoosh } from "../sounds";
import { SCORE_SHORT } from "../score";

type Moment =
  | { id: number; kind: "won"; title: string; detail: string; mine: boolean }
  | { id: number; kind: "wrong" | "timeout" | "skipped" | "lead"; title: string; detail?: string };

type NewMoment = Moment extends infer M ? (M extends Moment ? Omit<M, "id"> : never) : never;

const SHOW_MS = 2600;

/**
 * The room's big moments: confetti and "Jane · UNILAG got it!", "Not quite",
 * "Time's up", a team taking the lead. Watches the state for changes (so it
 * works the same with live events or after a refresh) and plays the sounds.
 */
export const Celebration = memo(function Celebration() {
  const store = useRoomStore();
  const [moment, setMoment] = useState<Moment | null>(null);
  const prev = useRef<RoomState>(store.get());
  const counter = useRef(0);

  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    const show = (m: NewMoment) => {
      counter.current += 1;
      setMoment({ ...m, id: counter.current } as Moment);
      if (hide) clearTimeout(hide);
      hide = setTimeout(() => setMoment(null), SHOW_MS);
    };
    const teamName = (s: RoomState, teamId: string | null | undefined) => s.teams.find((t) => t.id === teamId)?.name;

    const unsubscribe = store.subscribe(() => {
      const before = prev.current;
      const now = store.get();
      prev.current = now;
      const a = before.round;
      const b = now.round;
      if (!b) return;

      if (b.id !== a?.id && (b.status === "open" || b.status === "answering")) {
        playWhoosh();
        tap(12);
        return;
      }
      if (a?.id !== b.id) return;
      if (a.status !== "answering" && b.status === "answering") playPicked();
      if (a.status === "answering" && b.status === "open") {
        const who = a.answerer?.name;
        show({ kind: "wrong", title: "Not quite", detail: who ? `${who} missed it` : undefined });
        playBuzz();
      }
      if (a.status !== "won" && b.status === "won") {
        const winner = b.winner;
        const mine = winner?.userId === now.me.userId;
        const team = teamName(now, winner?.teamId);
        show({
          kind: "won",
          mine,
          title: mine ? "You got it!" : `${winner?.name ?? "Someone"}${team ? ` · ${team}` : ""} got it!`,
          detail: `+${b.points} ${SCORE_SHORT}`,
        });
        playCheer();
        if (mine) success();
      }
      if (a.status !== "timed_out" && b.status === "timed_out") {
        show({ kind: "timeout", title: "Time's up" });
        playTimesUp();
      }
      if (a.status !== "skipped" && b.status === "skipped" && (a.status === "open" || a.status === "answering")) {
        show({ kind: "skipped", title: "Skipped" });
      }
      // Competitions: a new team on top.
      const leaderBefore = before.leaderboard.teams[0];
      const leaderNow = now.leaderboard.teams[0];
      if (leaderNow && leaderBefore && leaderNow.id !== leaderBefore.id && leaderNow.points > leaderBefore.points) {
        setTimeout(() => show({ kind: "lead", title: `${leaderNow.name} takes the lead!` }), SHOW_MS);
      }
    });
    return () => {
      unsubscribe();
      if (hide) clearTimeout(hide);
    };
  }, [store]);

  if (!moment) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden" aria-live="assertive" data-testid="moment">
      {moment.kind === "won" ? <Confetti key={moment.id} /> : null}
      <div
        key={`b${moment.id}`}
        className={`mx-6 max-w-sm rounded-[28px] px-6 py-5 text-center text-white shadow-[0_24px_70px_rgba(0,0,0,0.5)] animate-in fade-in zoom-in-90 duration-300 motion-reduce:animate-none ${
          moment.kind === "won" ? "bg-[#14c877]" : moment.kind === "wrong" ? "bg-[#f5313b]" : moment.kind === "lead" ? "bg-primary" : "bg-[#1f2537]"
        }`}
      >
        <p className="text-2xl font-extrabold leading-tight">{moment.title}</p>
        {moment.detail ? <p className="mt-1 text-[15px] font-semibold text-white/90">{moment.detail}</p> : null}
      </div>
    </div>
  );
});

const COLOURS = ["#6a57e5", "#14c877", "#ffb020", "#5099f8", "#f5313b", "#ffffff"];

/** Paper confetti: transform and opacity only, fewer pieces on small screens, none with reduced motion. */
function Confetti() {
  const pieces = useMemo(() => {
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return [];
    const count = window.innerWidth < 640 ? 36 : 64;
    return Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 250,
      duration: 1400 + Math.random() * 900,
      drift: (Math.random() - 0.5) * 160,
      spin: (Math.random() - 0.5) * 720,
      colour: COLOURS[i % COLOURS.length],
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 8,
    }));
  }, []);
  const refs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const animations = pieces.map((p, i) =>
      refs.current[i]?.animate?.(
        [
          { transform: "translate3d(0, -10vh, 0) rotate(0deg)", opacity: 1 },
          { transform: `translate3d(${p.drift}px, 110vh, 0) rotate(${p.spin}deg)`, opacity: 0.9 },
        ],
        { duration: p.duration, delay: p.delay, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards" },
      ),
    );
    return () => animations.forEach((a) => a?.cancel());
  }, [pieces]);

  return (
    <div aria-hidden className="absolute inset-0">
      {pieces.map((p, i) => (
        <span
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="absolute top-0 rounded-[2px]"
          style={{ left: `${p.left}%`, width: p.w, height: p.h, backgroundColor: p.colour, transform: "translate3d(0,-10vh,0)" }}
        />
      ))}
    </div>
  );
}
