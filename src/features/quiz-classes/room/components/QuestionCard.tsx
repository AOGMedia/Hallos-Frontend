"use client";

import { memo, useEffect, useState } from "react";
import { Check, ChevronUp, X } from "lucide-react";
import { tap } from "../../lib/haptics";
import { useRoom, useRoomStore } from "../store";
import { CountdownRing, useTimeLeft } from "./Countdown";
import { SCORE_SHORT } from "../score";

const LETTERS = ["A", "B", "C", "D", "E"];
const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

/**
 * The question everyone sees: text, options and the countdown. The picked
 * contestant's options unlock with their own short timer. Once the round
 * closes, the right option lights up (and yours, if you got it wrong).
 */
export const QuestionCard = memo(function QuestionCard({
  onAnswer,
  answering,
  onPass,
}: {
  onAnswer: (roundId: string, option: number) => Promise<{ correct: boolean } | undefined>;
  answering: boolean;
  /** "I don't know": the card folds away and a raised hand comes down. */
  onPass: () => void;
}) {
  const store = useRoomStore();
  const round = useRoom((s) => s.round);
  const paused = useRoom((s) => Boolean(s.paused));
  const myId = useRoom((s) => s.me.userId);
  const role = useRoom((s) => s.me.role);
  const answerSeconds = useRoom((s) => s.answerSeconds);
  const short = SCORE_SHORT;
  const turnTeam = useRoom((s) => (s.round?.turnTeamId && !s.round.openToAll ? s.teams.find((t) => t.id === s.round?.turnTeamId) ?? null : null));
  const [picked, setPicked] = useState<{ roundId: string; option: number } | null>(null);
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);

  const active = round && (round.status === "open" || round.status === "answering");
  const mine = round?.status === "answering" && round.answererId === myId;
  const offset = store.offset();
  const mainMs = useTimeLeft(round?.deadlineAt, offset, { paused, frozenMs: round?.status === "answering" ? round.remainingMs ?? 0 : active ? null : 0 });
  const answerMs = useTimeLeft(round?.answerDeadlineAt, offset, { paused });

  useEffect(() => {
    if (mine) tap(30);
  }, [mine]);

  if (!round) return null;
  const closed = !active;
  const hidden = hiddenFor === round.id && !mine && active;

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHiddenFor(null)}
        className="mx-auto flex min-h-11 items-center gap-2 rounded-full bg-black/60 px-4 text-sm font-medium text-white backdrop-blur"
      >
        <ChevronUp className="h-4 w-4" aria-hidden /> Question {round.number}
      </button>
    );
  }

  const myPick = picked?.roundId === round.id ? picked.option : null;
  const choose = async (option: number) => {
    if (!mine || answering) return;
    tap(15);
    setPicked({ roundId: round.id, option });
    await onAnswer(round.id, option);
  };

  return (
    <section
      aria-label={`Question ${round.number}`}
      data-testid="question-card"
      className="w-full rounded-[28px] border border-white/10 bg-[#121726]/95 p-4 text-white shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold uppercase tracking-wide text-white/55">
            <span>Question {round.number}</span>
            <span aria-hidden>·</span>
            <span>{DIFFICULTY[round.difficulty]}</span>
            <span aria-hidden>·</span>
            <span className="text-[#ffc85c]">{round.points} {short}</span>
            {turnTeam ? (
              <span className="rounded-full px-2 py-0.5 normal-case tracking-normal text-white" style={{ backgroundColor: `${turnTeam.colour}33` }}>
                {/s$/i.test(turnTeam.name) ? `${turnTeam.name}'` : `${turnTeam.name}'s`} turn
              </span>
            ) : null}
          </p>
          <h2 className={`mt-2 font-semibold leading-snug sm:text-xl ${mine ? "text-[19px]" : "text-[17px]"}`}>{round.text}</h2>
        </div>
        {active ? <CountdownRing ms={mainMs} totalMs={round.seconds * 1000} ticking={!mine && round.status === "open"} label="Question time" /> : null}
      </div>

      {mine ? (
        <div className="mt-3" role="status">
          <div className="flex items-center justify-between text-sm font-semibold text-[#4fe3a0]">
            <span>You&apos;re answering. Pick one!</span>
            <span className="tabular-nums">{Math.ceil(answerMs / 1000)}s</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full origin-left rounded-full bg-[#14c877] transition-transform duration-200 ease-linear motion-reduce:transition-none"
              style={{ transform: `scaleX(${Math.min(1, answerMs / (answerSeconds * 1000))})` }}
            />
          </div>
        </div>
      ) : round.status === "answering" && round.answerer ? (
        <p className="mt-3 text-sm font-medium text-white/70" role="status">
          {round.answerer.name} is answering…
        </p>
      ) : null}

      {/* Not your turn: a compact 2 x 2 grid, so the video stays in view. Your turn: big buttons. */}
      <ul className={`grid gap-2 ${mine ? "mt-4 sm:grid-cols-2" : "mt-3 grid-cols-2"}`}>
        {round.options.map((option, i) => {
          const isCorrect = closed && round.correctIndex === i;
          const isWrongPick = closed ? myPick === i && round.correctIndex !== i : false;
          const chosen = myPick === i;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!mine || answering || myPick !== null}
                onClick={() => void choose(i)}
                aria-pressed={chosen || undefined}
                className={`flex w-full items-center rounded-2xl border text-left transition ${mine ? "min-h-[52px] gap-3 px-3.5 py-2.5 text-[15px]" : "min-h-11 gap-2 px-2.5 py-2 text-sm sm:min-h-[52px] sm:gap-3 sm:px-3.5 sm:text-[15px]"} active:scale-[0.99] motion-reduce:transform-none ${
                  isCorrect
                    ? "border-[#14c877] bg-[#14c877]/20 text-white"
                    : isWrongPick
                      ? "border-[#f5313b] bg-[#f5313b]/15 text-white"
                      : chosen
                        ? "border-primary bg-primary/20"
                        : mine
                          ? "border-white/20 bg-white/[0.06] hover:border-primary hover:bg-primary/10"
                          : "border-white/10 bg-white/[0.03] text-white/85"
                } disabled:cursor-default`}
              >
                <span
                  className={`flex shrink-0 items-center justify-center rounded-full font-bold ${mine ? "h-8 w-8 text-sm" : "h-6 w-6 text-xs sm:h-8 sm:w-8 sm:text-sm"} ${
                    isCorrect ? "bg-[#14c877] text-white" : isWrongPick ? "bg-[#f5313b] text-white" : "bg-white/10 text-white/80"
                  }`}
                  aria-hidden
                >
                  {isCorrect ? <Check className="h-4 w-4" /> : isWrongPick ? <X className="h-4 w-4" /> : LETTERS[i]}
                </span>
                <span className="min-w-0 flex-1">{option}</span>
                {isCorrect ? <span className="sr-only">Correct answer</span> : null}
              </button>
            </li>
          );
        })}
      </ul>

      {active && role === "contestant" && !mine ? (
        <div className="mt-1 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setHiddenFor(round.id);
              onPass();
            }}
            className="min-h-11 rounded-full px-3 text-sm font-medium text-white/60 hover:text-white">
            I don&apos;t know
          </button>
        </div>
      ) : null}
    </section>
  );
});
