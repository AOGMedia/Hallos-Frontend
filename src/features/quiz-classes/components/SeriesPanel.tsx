"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, ChevronRight, ExternalLink, Lock } from "lucide-react";
import { QuizApiError, quizApi, type QuizClass, type RepeatEvery, type Series } from "../api";
import { formatWhen, STATUS_TEXT } from "../lib/draft";
import { success } from "../lib/haptics";
import { latestStart, nextStarts, REPEAT_OPTIONS, roomLeft } from "../lib/series";
import { Field, Pill, PrimaryButton, SecondaryButton, Segmented, Sheet, Stepper, surface } from "./ui";

/** Statuses that can't grow into a series. */
const CLOSED = ["rejected", "cancelled"];
/** Statuses where the public show page has something to show. */
const PUBLIC = ["open", "live", "ended"];

/**
 * Repeating shows for the host: turn this quiz into a weekly (or daily, or
 * monthly) show, see every episode, and jump between them. Each new episode
 * copies this one's settings and rewards; the host adds its questions and
 * sends it for review on its own.
 */
export function SeriesPanel({ quiz, onSeries }: { quiz: QuizClass; onSeries: (series: Series) => void }) {
  const [adding, setAdding] = useState(false);
  const series = quiz.series;
  if (!series || CLOSED.includes(quiz.status)) return null;
  const room = roomLeft(series);
  const isPublic = series.episodes.some((e) => PUBLIC.includes(e.status));

  if (!series.isSeries) {
    return (
      <section className={`${surface} flex items-center gap-4 p-5`} data-testid="series-panel" aria-labelledby="qc-series">
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <CalendarPlus className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="qc-series" className="text-[15px] font-semibold text-white">
            Make it a regular show
          </h2>
          <p className="text-[13px] text-white/55">Run it every week (or day, or month) and keep a season leaderboard.</p>
        </div>
        <SecondaryButton className="shrink-0" onClick={() => setAdding(true)}>
          Repeat
        </SecondaryButton>
        {adding ? <RepeatSheet quiz={quiz} room={room} onClose={() => setAdding(false)} onDone={onSeries} /> : null}
      </section>
    );
  }

  return (
    <section className={`${surface} space-y-4 p-5`} data-testid="series-panel" aria-labelledby="qc-series">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="qc-series" className="text-[17px] font-semibold text-white">
            Episode {series.number} of {series.episodes.length}
          </h2>
          <p className="text-sm text-white/60">Each episode has its own date, questions, rewards and price, and is checked on its own.</p>
        </div>
        {isPublic ? (
          <Link
            href={`/quiz-classes/shows/${series.showId}`}
            aria-label="Open the show page"
            className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-5 w-5" />
          </Link>
        ) : null}
      </div>

      {series.sharedLocked ? (
        <p data-testid="shared-locked" className="flex gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-[13px] leading-relaxed text-white/65">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-white/45" aria-hidden />
          The title, description, cover, type, currency, sponsor and teams are shared by every episode and already approved, so they stay as they are.
        </p>
      ) : null}

      <ol className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.06]" data-testid="episode-list">
        {series.episodes.map((e) => {
          const current = e.id === quiz.id;
          const status = STATUS_TEXT[e.status];
          const row = (
            <>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                  current ? "bg-primary text-white" : "bg-white/[0.07] text-white/80"
                }`}
              >
                {e.number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-white">{formatWhen(e.startsAt)}</span>
                <span className="block text-xs text-white/50">
                  {e.questionCount ? `${e.questionCount} ${e.questionCount === 1 ? "question" : "questions"}` : "No questions yet"}
                </span>
              </span>
              <Pill tone={status.tone}>{status.label}</Pill>
            </>
          );
          return (
            <li key={e.id}>
              {current ? (
                <div aria-current="page" className="flex min-h-14 items-center gap-3 bg-primary/[0.08] px-4 py-2.5">
                  {row}
                  <span className="w-4" aria-hidden />
                </div>
              ) : (
                <Link
                  href={`/quiz-classes/studio/${e.id}`}
                  className="flex min-h-14 touch-manipulation items-center gap-3 px-4 py-2.5 transition hover:bg-white/[0.04]"
                >
                  {row}
                  <ChevronRight className="h-4 w-4 shrink-0 text-white/35" aria-hidden />
                </Link>
              )}
            </li>
          );
        })}
      </ol>

      {room > 0 ? (
        <SecondaryButton className="w-full" onClick={() => setAdding(true)}>
          <CalendarPlus className="h-5 w-5" aria-hidden />
          Add episodes
        </SecondaryButton>
      ) : (
        <p className="text-center text-[13px] text-white/50">This show has the most episodes it can have ({series.episodesMax}).</p>
      )}
      {adding ? <RepeatSheet quiz={quiz} room={room} onClose={() => setAdding(false)} onDone={onSeries} /> : null}
    </section>
  );
}

function RepeatSheet({ quiz, room, onClose, onDone }: { quiz: QuizClass; room: number; onClose: () => void; onDone: (series: Series) => void }) {
  const [every, setEvery] = useState<RepeatEvery>("week");
  const [count, setCount] = useState(Math.min(3, room));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const from = latestStart(quiz.series, quiz.startsAt);
  const dates = from ? nextStarts(from, every, count) : [];

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await quizApi.addEpisodes(quiz.id, { every, count });
      success();
      onDone(result.series);
      onClose();
    } catch (e) {
      setError(e instanceof QuizApiError ? e.message : "Couldn’t add the episodes. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Repeat this quiz"
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} disabled={!from || count < 1} onClick={add}>
          {`Add ${count} ${count === 1 ? "episode" : "episodes"}`}
        </PrimaryButton>
      }
    >
      <div className="space-y-5 pt-1">
        <p className="text-sm leading-relaxed text-white/65">
          New episodes copy this one’s settings, price and rewards. You add each one’s questions, then send it for review.
        </p>
        <Field label="How often">
          <Segmented label="How often" value={every} onChange={setEvery} options={REPEAT_OPTIONS} />
        </Field>
        <Stepper label="New episodes" value={count} onChange={setCount} min={1} max={Math.max(1, room)} />
        {from ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-white/90">They start</p>
            <ul className="space-y-1.5" data-testid="repeat-dates">
              {dates.map((d, i) => (
                <li key={d.toISOString()} className="flex items-center gap-3 text-sm text-white/75">
                  <span className="w-20 shrink-0 text-white/45">Episode {(quiz.series?.episodes.length ?? 1) + i + 1}</span>
                  {formatWhen(d.toISOString())}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-[#ffc85c]">Set when this quiz starts first, so the next episodes can follow it.</p>
        )}
        {error ? (
          <p role="alert" className="text-sm text-[#ff7a80]">
            {error}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
