"use client";

import Link from "next/link";
import { Radio } from "lucide-react";
import type { QuizClass } from "../api";
import { surface } from "./ui";

/** The host's way into the live room, from the studio. */
export function HostRoomCard({ quiz }: { quiz: QuizClass }) {
  const live = quiz.status === "live";
  return (
    <section className={`${surface} flex flex-col gap-4 p-5 sm:flex-row sm:items-center`} data-testid="host-room" aria-labelledby="qc-room">
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id="qc-room" className="flex items-center gap-2 text-[17px] font-semibold text-white">
          <Radio className={`h-5 w-5 ${live ? "text-[#f5313b]" : "text-primary"}`} aria-hidden />
          {live ? "Your quiz is live" : "Your quiz room"}
        </h2>
        <p className="text-sm text-white/60">
          {live ? "Head back in to keep the questions coming." : "Open the room to check your camera. Go live from there when it's time."}
        </p>
      </div>
      <Link
        href={`/quiz-classes/${quiz.id}/room`}
        className="flex min-h-[52px] shrink-0 items-center justify-center rounded-2xl bg-primary px-6 text-[15px] font-bold text-white transition hover:bg-primary/90 active:scale-[0.98]"
      >
        {live ? "Back to your room" : "Open the room"}
      </Link>
    </section>
  );
}
