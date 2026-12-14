"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, Trophy } from "lucide-react";
import { MemberBackBar } from "@/components/nav/MemberBackBar";
import { useSignedIn } from "@/hooks/useSignedIn";
import { EmptyScene } from "../components/EmptyScene";
import { SecondaryButton } from "../components/ui";
import { contestantApi, contestantKeys, type MyQuiz } from "./api";
import { startLabel } from "./lib";
import { QuizPosterCard } from "./QuizPosterCard";
import { QuizRail, RailItem } from "./QuizRail";

/** Upcoming quiz classes, with the ones you registered for first. */
export function QuizClassesBrowse() {
  const signedIn = useSignedIn();
  const list = useQuery({ queryKey: contestantKeys.list(), queryFn: contestantApi.list, staleTime: 30_000 });
  const mine = useQuery({ queryKey: contestantKeys.mine(), queryFn: contestantApi.mine, enabled: signedIn, retry: false, staleTime: 30_000 });
  const upcomingMine = (mine.data ?? []).filter((q) => q.registration.status === "confirmed" && (q.status === "open" || q.status === "live"));
  const mineIds = new Set(upcomingMine.map((q) => q.id));
  const others = (list.data ?? []).filter((q) => !mineIds.has(q.id));
  const liveNow = others.filter((q) => q.status === "live");
  const comingUp = others.filter((q) => q.status !== "live");

  return (
    <>
      <MemberBackBar />
      <main className="mx-auto max-w-3xl px-4 pb-24 pt-24 sm:px-6 lg:max-w-6xl">
        <header className="mb-6 max-w-3xl space-y-1">
          <h1 className="text-[28px] font-bold text-white">Quiz classes</h1>
          <p className="text-[15px] text-white/60">Live quizzes with real prizes. Register, then play when it starts.</p>
        </header>

        {upcomingMine.length ? (
          <section aria-labelledby="qc-mine" className="mb-8 max-w-3xl space-y-3">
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

        {liveNow.length ? (
          <div className="mb-8">
            <QuizRail id="qc-live" title="Live now">
              {liveNow.map((q) => (
                <RailItem key={q.id}>
                  <QuizPosterCard quiz={q} />
                </RailItem>
              ))}
            </QuizRail>
          </div>
        ) : null}

        {list.isLoading ? (
          <section aria-labelledby="qc-upcoming" className="space-y-3">
            <h2 id="qc-upcoming" className="sr-only">
              Coming up
            </h2>
            <ul className="-mx-4 flex gap-3 overflow-hidden px-4 sm:-mx-6 sm:px-6" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className="aspect-[5/4] w-[78%] max-w-[300px] shrink-0 animate-pulse rounded-[22px] bg-white/[0.06] sm:w-[264px]" />
              ))}
            </ul>
          </section>
        ) : list.isError ? (
          <section aria-labelledby="qc-upcoming">
            <h2 id="qc-upcoming" className="sr-only">
              Coming up
            </h2>
            <EmptyScene
              kind="offline"
              title="Couldn’t load quiz classes"
              text={list.error instanceof Error ? list.error.message : "Check your connection and try again."}
              action={<SecondaryButton onClick={() => void list.refetch()}>Try again</SecondaryButton>}
            />
          </section>
        ) : comingUp.length ? (
          <QuizRail id="qc-upcoming" title="Coming up">
            {comingUp.map((q) => (
              <RailItem key={q.id}>
                <QuizPosterCard quiz={q} />
              </RailItem>
            ))}
          </QuizRail>
        ) : liveNow.length ? null : (
          <section aria-labelledby="qc-upcoming">
            <h2 id="qc-upcoming" className="sr-only">
              Coming up
            </h2>
            <EmptyScene
              kind="no-quizzes"
              title={upcomingMine.length ? "Nothing else coming up yet" : "No quiz classes coming up yet"}
              text="New ones appear here as soon as they’re approved. Check back soon."
            />
          </section>
        )}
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
