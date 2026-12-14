"use client";

import { useEffect, useRef } from "react";

/**
 * One gift playing in the middle of the stage. No video SDK in here, so the
 * quiz room can use it too without loading the SDK.
 */
export interface ShowingGift {
  id: string;
  emoji: string;
  animation: string;
  /** e.g. "Ada sent you a Rose" */
  line: string;
}

export const GIFT_SHOW_MS = 2400;

/** Keyframes per gift — transform and opacity only, so the GPU does the work. */
const KEYFRAMES: Record<string, Keyframe[]> = {
  pop: [
    { transform: "scale(0.2)", opacity: 0 },
    { transform: "scale(1.25)", opacity: 1, offset: 0.25 },
    { transform: "scale(1)", opacity: 1, offset: 0.4 },
    { transform: "scale(1.05)", opacity: 1, offset: 0.8 },
    { transform: "scale(0.6)", opacity: 0 },
  ],
  heartbeat: [
    { transform: "scale(0.3)", opacity: 0 },
    { transform: "scale(1.1)", opacity: 1, offset: 0.2 },
    { transform: "scale(0.95)", offset: 0.35 },
    { transform: "scale(1.15)", offset: 0.5 },
    { transform: "scale(1)", opacity: 1, offset: 0.8 },
    { transform: "scale(1.4)", opacity: 0 },
  ],
  bloom: [
    { transform: "scale(0.1) rotate(-90deg)", opacity: 0 },
    { transform: "scale(1.1) rotate(8deg)", opacity: 1, offset: 0.35 },
    { transform: "scale(1) rotate(0deg)", opacity: 1, offset: 0.8 },
    { transform: "scale(1.2) rotate(0deg)", opacity: 0 },
  ],
  bounce: [
    { transform: "translateY(-60vh)", opacity: 0 },
    { transform: "translateY(0)", opacity: 1, offset: 0.3 },
    { transform: "translateY(-12vh)", offset: 0.45 },
    { transform: "translateY(0)", offset: 0.6 },
    { transform: "translateY(-4vh)", offset: 0.7 },
    { transform: "translateY(0)", opacity: 1, offset: 0.85 },
    { transform: "translateY(0) scale(0.8)", opacity: 0 },
  ],
  fly: [
    { transform: "translate(-60vw, 40vh) rotate(-20deg) scale(0.6)", opacity: 0 },
    { transform: "translate(-10vw, 8vh) rotate(-8deg) scale(1)", opacity: 1, offset: 0.35 },
    { transform: "translate(0, 0) rotate(0deg) scale(1.1)", opacity: 1, offset: 0.6 },
    { transform: "translate(60vw, -50vh) rotate(15deg) scale(0.7)", opacity: 0 },
  ],
  shine: [
    { transform: "scale(0.3) rotate(-30deg)", opacity: 0 },
    { transform: "scale(1.2) rotate(10deg)", opacity: 1, offset: 0.3 },
    { transform: "scale(1) rotate(0deg)", opacity: 1, offset: 0.45 },
    { transform: "scale(1.08) rotate(-4deg)", opacity: 1, offset: 0.7 },
    { transform: "scale(1.5) rotate(0deg)", opacity: 0 },
  ],
  crown: [
    { transform: "translateY(-50vh) rotate(-25deg)", opacity: 0 },
    { transform: "translateY(0) rotate(6deg)", opacity: 1, offset: 0.35 },
    { transform: "translateY(0) rotate(-3deg)", offset: 0.5 },
    { transform: "translateY(0) rotate(0deg) scale(1.1)", opacity: 1, offset: 0.8 },
    { transform: "translateY(-8vh) scale(0.9)", opacity: 0 },
  ],
};

const STEP_EASE = "cubic-bezier(.2,.7,.3,1)";
const eachStep = (frames: Keyframe[]): Keyframe[] => frames.map((f) => ({ easing: STEP_EASE, ...f }));

export function GiftBurst({ gift, onDone }: { gift: ShowingGift; onDone: () => void }) {
  const emojiRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const emoji = emojiRef.current;
    const banner = bannerRef.current;
    if (!emoji || typeof emoji.animate !== "function") {
      const timer = setTimeout(onDone, GIFT_SHOW_MS);
      return () => clearTimeout(timer);
    }
    // The ease goes on each step, not the whole run: eased as one, the run
    // rushed through its steps and the gift faded after under a second.
    const options = { duration: GIFT_SHOW_MS, easing: "linear", fill: "forwards" as const };
    const main = emoji.animate(eachStep(KEYFRAMES[gift.animation] ?? KEYFRAMES.pop), options);
    const text = banner?.animate(
      eachStep([
        { transform: "translateY(12px)", opacity: 0 },
        { transform: "translateY(0)", opacity: 1, offset: 0.15 },
        { transform: "translateY(0)", opacity: 1, offset: 0.85 },
        { transform: "translateY(-6px)", opacity: 0 },
      ]),
      options
    );
    main.onfinish = onDone;
    return () => {
      main.cancel();
      text?.cancel();
    };
  }, [gift, onDone]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={emojiRef} className="text-[7rem] leading-none drop-shadow-[0_10px_30px_rgba(0,0,0,0.5)] sm:text-[9rem]">
        {gift.emoji}
      </div>
      <div ref={bannerRef} className="max-w-[85vw] rounded-full bg-black/70 px-4 py-2 text-center text-sm font-semibold text-white">
        {gift.line}!
      </div>
    </div>
  );
}
