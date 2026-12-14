"use client";

import type React from "react";
import Link from "next/link";
import { Trophy, Users } from "lucide-react";
import { formatPoints } from "../lib/draft";
import type { QuizCard } from "./api";
import { placesLeft, startLabel } from "./lib";
import { BACKDROP, PosterBackdrop, PosterTitle, factsTone, styleFor, type PosterStyle } from "./posterStyles";

/**
 * A quiz class as a game-show poster, for the sideways rows on the quiz
 * classes page. Each quiz gets one of five title styles (see posterStyles),
 * always the same one. Without a cover, the poster draws its own backdrop;
 * with one, the title sits on a dark band over the picture.
 */
export function QuizPosterCard({ quiz, preview = false }: { quiz: QuizCard; preview?: boolean }) {
  const left = placesLeft(quiz);
  const style = styleFor(quiz.id, quiz.poster?.style);
  const bareCover = Boolean(quiz.coverUrl && quiz.poster?.hideTitle);
  const Frame = preview ? PreviewFrame : Link;
  const live = quiz.status === "live";
  const short = quiz.pointsShort || "MP";
  return (
    <Frame
      href={`/quiz-classes/${quiz.id}`}
      data-testid="quiz-poster"
      data-style={style}
      className="group relative block aspect-[5/4] touch-manipulation overflow-hidden rounded-[22px] border border-white/10 transition active:scale-[0.98] motion-reduce:transform-none"
      style={{ backgroundColor: BACKDROP[style] }}
    >
      {quiz.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- covers are user uploads on our storage
        <img
          src={quiz.coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      ) : (
        <PosterBackdrop style={style} />
      )}

      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
        {live ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14c877] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#04130b]">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#04130b] motion-reduce:animate-none" />
            Live
          </span>
        ) : (
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">{startLabel(quiz.startsAt)}</span>
        )}
        <span className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
          {quiz.pricePoints > 0 ? formatPoints(quiz.pricePoints, short) : "Free"}
        </span>
      </div>

      {bareCover ? (
        <div className="absolute inset-x-0 bottom-0 flex justify-center p-2.5">
          <div className="rounded-full bg-black/65 px-2.5 pb-1 pt-0">
            <Facts quiz={quiz} left={left} />
          </div>
          <span className="sr-only">{quiz.title}</span>
        </div>
      ) : quiz.coverUrl ? (
        <div className="absolute inset-x-0 bottom-0 bg-black/70 px-3 pb-2.5 pt-2">
          <PosterTitle title={quiz.title} style={style} small />
          <Facts quiz={quiz} left={left} />
        </div>
      ) : (
        <>
          <div className="absolute inset-x-3 bottom-9 top-10 flex items-center justify-center">
            <PosterTitle title={quiz.title} style={style} />
          </div>
          <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5">
            <Facts quiz={quiz} left={left} tone={style} />
          </div>
        </>
      )}
    </Frame>
  );
}

/** The builder's live preview: looks the same, goes nowhere. */
function PreviewFrame({ href: _href, ...props }: React.ComponentProps<"div"> & { href: string }) {
  return <div {...props} />;
}

function Facts({ quiz, left, tone }: { quiz: QuizCard; left: number; tone?: PosterStyle }) {
  return (
    <p className="mt-1 flex items-center justify-center gap-3 text-[11px] font-semibold" style={tone ? factsTone(tone) : { color: "rgba(255,255,255,0.92)" }}>
      {quiz.rewardPoints > 0 ? (
        <span className="inline-flex items-center gap-1">
          <Trophy className="h-3.5 w-3.5" aria-hidden />
          {formatPoints(quiz.rewardPoints, quiz.pointsShort || "MP")}
        </span>
      ) : null}
      <span className="inline-flex items-center gap-1">
        <Users className="h-3.5 w-3.5" aria-hidden />
        {left === 0 ? "Full" : `${left} left`}
      </span>
    </p>
  );
}
