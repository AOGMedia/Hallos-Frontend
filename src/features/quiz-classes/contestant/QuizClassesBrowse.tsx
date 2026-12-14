"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, Trophy, Users } from "lucide-react";
import { MemberBackBar } from "@/components/nav/MemberBackBar";
import { useSignedIn } from "@/hooks/useSignedIn";
import { formatPoints } from "../lib/draft";
import { EmptyScene } from "../components/EmptyScene";
import { Pill, SecondaryButton } from "../components/ui";
import { contestantApi, contestantKeys, type MyQuiz, type QuizCard } from "./api";
import { placesLeft, startLabel } from "./lib";

/** Upcoming quiz classes, with the ones you registered for first. */
export function QuizClassesBrowse() {
  const signedIn = useSignedIn();
  const list = useQuery({ queryKey: contestantKeys.list(), queryFn: contestantApi.list, staleTime: 30_000 });
  const mine = useQuery({ queryKey: contestantKeys.mine(), queryFn: contestantApi.mine, enabled: signedIn, retry: false, staleTime: 30_000 });
  const upcomingMine = (mine.data ?? []).filter((q) => q.registration.status === "confirmed" && (q.status === "open" || q.status === "live"));
  const mineIds = new Set(upcomingMine.map((q) => q.id));
  const others = (list.data ?? []).filter((q) => !mineIds.has(q.id));

  return (
    <>
      <MemberBackBar />
      <main className="mx-auto max-w-3xl px-4 pb-24 pt-24 sm:px-6">
        <header className="mb-6 space-y-1">
          <h1 className="text-[28px] font-bold text-white">Quiz classes</h1>
          <p className="text-[15px] text-white/60">Live quizzes with real prizes. Register, then play when it starts.</p>
        </header>

        {upcomingMine.length ? (
          <section aria-labelledby="qc-mine" className="mb-8 space-y-3">
            <h2 id="qc-mine" className="text-[17px] font-semibold text-white">
              You’re registered
            </h2>
            <ul className="space-y-2">
              {upcomingMine.map((q) => (
                <MineRow key={q.id} quiz={q} />
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="qc-upcoming" className="space-y-3">
          {upcomingMine.length ? (
            <h2 id="qc-upcoming" className="text-[17px] font-semibold text-white">
              Coming up
            </h2>
          ) : (
            <h2 id="qc-upcoming" className="sr-only">
              Coming up
            </h2>
          )}
          {list.isLoading ? (
            <ul className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-[112px] animate-pulse rounded-3xl bg-white/[0.06]" />
              ))}
            </ul>
          ) : list.isError ? (
            <div>
              <EmptyScene
                kind="offline"
                title="Couldn’t load quiz classes"
                text={list.error instanceof Error ? list.error.message : "Check your connection and try again."}
                action={<SecondaryButton onClick={() => void list.refetch()}>Try again</SecondaryButton>}
              />
            </div>
          ) : others.length ? (
            <ul className="space-y-3">
              {others.map((q) => (
                <QuizRow key={q.id} quiz={q} />
              ))}
            </ul>
          ) : (
            <div>
              <EmptyScene
                kind="no-quizzes"
                title={upcomingMine.length ? "Nothing else coming up yet" : "No quiz classes coming up yet"}
                text="New ones appear here as soon as they’re approved. Check back soon."
              />
            </div>
          )}
        </section>
      </main>
    </>
  );
}

function Cover({ url, className }: { url: string | null; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- covers are user uploads on our storage
    <img src={url} alt="" loading="lazy" decoding="async" className={`${className} object-cover`} />
  ) : (
    <span aria-hidden className={`${className} flex items-center justify-center bg-primary/15`}>
      <Trophy className="h-6 w-6 text-primary" />
    </span>
  );
}

function QuizRow({ quiz }: { quiz: QuizCard }) {
  const left = placesLeft(quiz);
  return (
    <li>
      <Link
        href={`/quiz-classes/${quiz.id}`}
        className="flex touch-manipulation gap-4 rounded-3xl border border-white/[0.07] bg-[#161c2b] p-3 transition hover:border-white/15 active:scale-[0.99] motion-reduce:transform-none"
      >
        <Cover url={quiz.coverUrl} className="h-[88px] w-[88px] shrink-0 rounded-2xl sm:w-[140px]" />
        <div className="min-w-0 flex-1 space-y-1.5 py-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {quiz.status === "live" ? <Pill tone="success">Live now</Pill> : null}
            <Pill tone={quiz.pricePoints > 0 ? "warning" : "info"}>{quiz.pricePoints > 0 ? "Paid" : "Free"}</Pill>
          </div>
          <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-white">{quiz.title}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-white/55">
            <span>{startLabel(quiz.startsAt)}</span>
            {quiz.rewardPoints > 0 ? <span>Prizes {formatPoints(quiz.rewardPoints, "pts")}</span> : null}
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" aria-hidden />
              {left === 0 ? "Full" : `${left} left`}
            </span>
          </p>
        </div>
      </Link>
    </li>
  );
}

function MineRow({ quiz }: { quiz: MyQuiz }) {
  return (
    <li>
      <Link
        href={`/quiz-classes/${quiz.id}`}
        className="flex touch-manipulation items-center gap-3 rounded-2xl border border-[#14c877]/25 bg-[#14c877]/[0.06] p-3 transition hover:border-[#14c877]/40 active:scale-[0.99] motion-reduce:transform-none"
      >
        <Cover url={quiz.coverUrl} className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-white">{quiz.title}</p>
          <p className="truncate text-xs text-white/60">
            {quiz.status === "live" ? "Live now" : startLabel(quiz.startsAt)}
            {quiz.team ? ` · Team ${quiz.team.name}` : ""}
          </p>
        </div>
        <Check className="h-5 w-5 shrink-0 text-[#4fe3a0]" aria-label="Registered" />
      </Link>
    </li>
  );
}
