"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { formatPoints } from "../lib/draft";
import type { QuizCard } from "./api";
import { placesLeft, startLabel } from "./lib";
import { BACKDROP, PosterBackdrop, PosterTitle, styleFor } from "./posterStyles";

/**
 * The spotlight at the top of the quiz classes page: one quiz, big, with a
 * live countdown. It reuses the quiz's own poster art (cover, or its title
 * style and backdrop) but is not a card: the cards in the rows below are
 * untouched. The button opens the quiz's page, where registering works
 * exactly as before. Static CSS and small SVGs only; the countdown is the
 * one thing that ticks, once a second, and only while it's on screen.
 */

const OUTFIT = "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
const CYAN = "#3ee8ff";

/** The live one first, then the next to start that still has places, then the next to start. */
export function pickFeatured(quizzes: QuizCard[], now = Date.now()): QuizCard | null {
  const live = quizzes.find((q) => q.status === "live");
  if (live) return live;
  const upcoming = quizzes
    .filter((q) => q.status === "open" && new Date(q.startsAt).getTime() > now)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  return upcoming.find((q) => placesLeft(q) > 0) ?? upcoming[0] ?? null;
}

export function FeaturedQuiz({ quiz }: { quiz: QuizCard }) {
  const live = quiz.status === "live";
  const short = quiz.pointsShort || "MP";
  const left = placesLeft(quiz);
  const entry = quiz.pricePoints > 0 ? `${formatPoints(quiz.pricePoints, short)} entry` : "Free to play";
  const places = left === 0 ? "Full" : `${left} ${left === 1 ? "place" : "places"} left`;

  return (
    <section
      aria-labelledby="qc-featured"
      data-testid="featured-quiz"
      className="relative overflow-hidden rounded-[26px] border lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
      style={{ borderColor: "rgba(62,232,255,0.3)", backgroundColor: "#060a1e" }}
    >
      <Art quiz={quiz} live={live} short={short} />

      <div className="relative px-4 pb-4 pt-3.5 lg:flex lg:flex-col lg:justify-center lg:p-7">
        <span className="hidden text-[12px] font-bold uppercase tracking-[0.16em] lg:inline-block" style={{ color: CYAN }}>
          {live ? "Live now" : "Up next"}
        </span>
        <h2
          id="qc-featured"
          className={`line-clamp-2 text-[22px] font-bold uppercase leading-[1.02] text-white lg:mt-3 lg:text-[32px] ${showsTitleInArt(quiz) ? "sr-only lg:not-sr-only" : ""}`}
          style={{ fontFamily: OUTFIT }}
        >
          <TwoTone title={quiz.title} />
        </h2>

        <div className="mt-1 flex items-center justify-between gap-3 lg:mt-2 lg:block">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-white lg:text-[15px]">Hosted by {quiz.host.name}</p>
            <p className="line-clamp-2 text-xs text-white/60 lg:mt-0.5 lg:text-[13px]">
              {entry} · {live ? "Happening now" : startLabel(quiz.startsAt)} · {places}
            </p>
          </div>
          <Cta quiz={quiz} live={live} className="shrink-0 lg:hidden" />
        </div>

        {live ? <LiveLine /> : <Countdown startsAt={quiz.startsAt} />}

        <div className="mt-5 hidden items-center gap-4 lg:flex">
          <Cta quiz={quiz} live={live} />
          {quiz.rewardPoints > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#ffc85c]">
              <Trophy className="h-4 w-4" aria-hidden />
              {formatPoints(quiz.rewardPoints, short)} prize
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Whether the picture already shows the title (no need to print it again on phones). */
const showsTitleInArt = (quiz: QuizCard) => !quiz.coverUrl || Boolean(quiz.poster?.hideTitle);

function Art({ quiz, live, short }: { quiz: QuizCard; live: boolean; short: string }) {
  const style = styleFor(quiz.id, quiz.poster?.style);
  return (
    <Link
      href={`/quiz-classes/${quiz.id}`}
      tabIndex={-1}
      aria-hidden
      className="relative block aspect-[16/10] overflow-hidden sm:aspect-[16/9] lg:aspect-auto lg:min-h-[340px]"
      style={{ backgroundColor: BACKDROP[style] }}
    >
      {quiz.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- covers are user uploads on our storage
        <img src={quiz.coverUrl} alt="" decoding="async" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <PosterBackdrop style={style} />
          <div className="absolute inset-x-6 inset-y-12 flex items-center justify-center sm:scale-110 lg:scale-[1.45]">
            <PosterTitle title={quiz.title} style={style} />
          </div>
        </>
      )}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        {live ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14c877] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#04130b]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#04130b] motion-reduce:animate-none" />
            Live
          </span>
        ) : (
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] lg:hidden" style={{ color: CYAN }}>
            Up next
          </span>
        )}
        {quiz.rewardPoints > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold text-[#ffc85c] lg:hidden">
            <Trophy className="h-3.5 w-3.5" />
            {formatPoints(quiz.rewardPoints, short)} prize
          </span>
        ) : null}
      </div>
    </Link>
  );
}

/** First words in white, the last in cyan, like the arena headings. */
function TwoTone({ title }: { title: string }) {
  const words = title.trim().split(/\s+/);
  if (words.length < 2) return <span style={{ color: CYAN }}>{title}</span>;
  return (
    <>
      {words.slice(0, -1).join(" ")} <span style={{ color: CYAN }}>{words[words.length - 1]}</span>
    </>
  );
}

function Cta({ quiz, live, className = "" }: { quiz: QuizCard; live: boolean; className?: string }) {
  const full = placesLeft(quiz) === 0;
  const label = live ? "Join now" : full ? "See quiz" : "Register";
  return (
    <Link
      href={`/quiz-classes/${quiz.id}`}
      data-testid="featured-cta"
      className={`inline-flex h-11 touch-manipulation items-center justify-center rounded-[14px] px-5 text-[15px] font-bold transition active:scale-[0.97] motion-reduce:transform-none lg:h-12 lg:px-6 ${className}`}
      style={live ? { backgroundColor: "#6a57e5", color: "#fff" } : { backgroundColor: CYAN, color: "#06122e" }}
    >
      {label}
      <span className="sr-only">: {quiz.title}</span>
    </Link>
  );
}

function LiveLine() {
  return (
    <p className="mt-3 flex items-center gap-2 rounded-xl border border-[#14c877]/35 bg-[#14c877]/[0.08] px-3 py-2.5 text-[13px] font-semibold text-[#4fe3a0]">
      <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-[#14c877] motion-reduce:animate-none" />
      It’s on right now. Jump in or watch.
    </p>
  );
}

/** Days, hours and minutes when it's a day or more away; hours, minutes and seconds after that. */
function Countdown({ startsAt }: { startsAt: string }) {
  const target = new Date(startsAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const ms = Math.max(0, target - now);
  if (ms === 0) {
    return <p className="mt-3 rounded-xl bg-white/[0.06] px-3 py-2.5 text-center text-[13px] font-semibold text-white">Starting now</p>;
  }
  const s = Math.floor(ms / 1000);
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const units: Array<[number, string]> = days > 0 ? [[days, days === 1 ? "Day" : "Days"], [hours, "Hours"], [minutes, "Mins"]] : [[hours, "Hours"], [minutes, "Mins"], [seconds, "Secs"]];
  const say = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const spoken = days > 0 ? `Starts in ${say(days, "day")} ${say(hours, "hour")}` : `Starts in ${say(hours, "hour")} ${say(minutes, "minute")}`;

  return (
    <div className="mt-3 grid grid-cols-3 gap-2" role="timer" aria-label={spoken} data-testid="featured-countdown">
      {units.map(([value, label]) => (
        <div key={label} aria-hidden className="rounded-xl border py-1.5 text-center" style={{ borderColor: "rgba(62,232,255,0.22)", backgroundColor: "rgba(255,255,255,0.04)" }}>
          <span className="block text-[24px] font-bold tabular-nums leading-tight text-white lg:text-[28px]" style={{ fontFamily: OUTFIT }}>
            {String(value).padStart(2, "0")}
          </span>
          <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/55">{label}</span>
        </div>
      ))}
    </div>
  );
}
