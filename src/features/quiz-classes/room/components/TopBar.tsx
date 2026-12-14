"use client";

import { memo, useSyncExternalStore, type ReactNode } from "react";
import { ChevronLeft, PauseCircle, Volume2, VolumeX } from "lucide-react";
import { tap } from "../../lib/haptics";
import { onSoundChange, setSound, soundOn } from "../sounds";
import type { Toast } from "../engine";
import { useRoom } from "../store";

/** Title, LIVE, question count, viewers and the sound switch. */
export const TopBar = memo(function TopBar({ onLeave, viewers }: { onLeave: () => void; viewers?: ReactNode }) {
  const title = useRoom((s) => s.title);
  const status = useRoom((s) => s.status);
  const played = useRoom((s) => s.progress.pushed);
  const total = useRoom((s) => s.progress.total);
  const sound = useSyncExternalStore(onSoundChange, soundOn, () => true);

  return (
    <header className="pointer-events-auto flex items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),10px)] text-white">
      <button
        type="button"
        onClick={onLeave}
        aria-label="Leave the room"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 backdrop-blur transition hover:bg-black/60"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </button>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-black/45 py-1.5 pl-2 pr-3 backdrop-blur">
        {status === "live" ? (
          <span className="shrink-0 rounded-full bg-[#f5313b] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">Live</span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</span>
        {status === "live" && total ? (
          <span className="shrink-0 text-xs font-semibold tabular-nums text-white/70" aria-label={`Question ${played} of ${total}`}>
            Q{played}/{total}
          </span>
        ) : null}
      </div>
      {viewers}
      <button
        type="button"
        onClick={() => {
          tap();
          setSound(!sound);
        }}
        aria-label={sound ? "Turn sounds off" : "Turn sounds on"}
        aria-pressed={sound}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 backdrop-blur transition hover:bg-black/60"
      >
        {sound ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
      </button>
    </header>
  );
});

/** Shown to everyone while the game is paused. */
export const PausedBanner = memo(function PausedBanner() {
  const paused = useRoom((s) => s.paused);
  const runner = useRoom((s) => s.me.role === "host" || s.me.role === "cohost");
  if (!paused) return null;
  const text =
    paused.reason === "host_away"
      ? runner
        ? "The host dropped. Resume when you're ready to carry on."
        : "The host dropped. Hang tight, they'll be right back."
      : "Paused. The quiz carries on in a moment.";
  return (
    <div role="status" data-testid="paused" className="pointer-events-auto mx-3 flex items-center gap-2.5 rounded-2xl bg-[#ffb020]/95 px-4 py-3 text-sm font-semibold text-[#1d1400] shadow-lg">
      <PauseCircle className="h-5 w-5 shrink-0" aria-hidden />
      {text}
    </div>
  );
});

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div aria-live="polite" className="pointer-events-none flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={`max-w-sm rounded-2xl px-4 py-2.5 text-center text-sm font-medium shadow-lg animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none ${
            t.tone === "error" ? "bg-[#f5313b] text-white" : t.tone === "success" ? "bg-[#14c877] text-[#04210f]" : "bg-[#1d2436] text-white"
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
