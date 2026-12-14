"use client";

import { memo } from "react";
import { Hand, Loader2 } from "lucide-react";
import { tap } from "../../lib/haptics";
import { ordinal } from "../../lib/draft";
import { myTurn } from "../model";
import { useRoom } from "../store";

/**
 * The contestant's one big button while a question is open: Raise hand, then
 * Lower hand. Hidden for viewers and when there's nothing to do.
 */
export const PlayBar = memo(function PlayBar({ onHand, busy }: { onHand: (up: boolean) => void; busy: boolean }) {
  const turn = useRoom(myTurn);
  const position = useRoom((s) => {
    const i = s.hands.queue.findIndex((h) => h.userId === s.me.userId);
    return i >= 0 ? i + 1 : null;
  });

  if (turn === "watch" || turn === "answer") return null;
  if (turn === "done" || turn === "wait") {
    return (
      <p className="rounded-full bg-black/55 px-4 py-2.5 text-center text-sm font-medium text-white/80 backdrop-blur" role="status">
        {turn === "done" ? "You've had your turn on this one" : "Get ready…"}
      </p>
    );
  }

  const up = turn === "lower";
  return (
    <button
      type="button"
      data-testid="hand-button"
      aria-pressed={up}
      disabled={busy}
      onClick={() => {
        tap(up ? 10 : 20);
        onHand(!up);
      }}
      className={`flex min-h-[56px] w-full touch-manipulation items-center justify-center gap-2.5 rounded-full px-6 text-[17px] font-bold text-white shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition active:scale-[0.98] motion-reduce:transform-none ${
        up ? "bg-[#1f2537] ring-2 ring-[#ffb020]" : "bg-primary hover:bg-primary/90"
      } disabled:opacity-60`}
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Hand className="h-5 w-5" aria-hidden />}
      {up ? `Hand up${position ? ` · ${ordinal(position)} in line` : ""} · Lower` : "Raise hand"}
    </button>
  );
});
