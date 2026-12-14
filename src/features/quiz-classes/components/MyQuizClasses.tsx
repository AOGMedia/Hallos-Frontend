"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight, HelpCircle, Loader2, Plus, Trophy } from "lucide-react";
import { resolveAvatarUrl } from "@/components/ui/Avatar";
import { quizApi, quizKeys, type QuizConfig, type QuizSummary } from "../api";
import { formatMoney, formatWhen, pointsToMoney, STATUS_TEXT } from "../lib/draft";
import { EmptyScene, type SceneKind } from "./EmptyScene";
import { Pill, surface } from "./ui";

const STUDIO = "/quiz-classes/studio";

/** The host's quiz classes: drafts and things needing action first. */
export function MyQuizClasses() {
  const config = useQuery({ queryKey: quizKeys.config(), queryFn: quizApi.config, staleTime: 60_000 });
  const mine = useQuery({ queryKey: quizKeys.mine(), queryFn: quizApi.mine, enabled: Boolean(config.data?.canHost) });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 text-white sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Quiz classes</h1>
          <p className="mt-1 text-sm text-white/55">Host live quizzes with rewards for the best players.</p>
          {config.data?.canHost ? (
            <Link href="/quiz-classes" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
              Browse upcoming
            </Link>
          ) : null}
        </div>
        {config.data?.canHost ? (
          <Link
            href={`${STUDIO}/new`}
            aria-label="New quiz class"
            className="flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-primary px-4 text-[15px] font-semibold text-white transition hover:bg-primary/90 sm:px-5"
          >
            <Plus className="h-5 w-5" aria-hidden /> <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New quiz class</span>
          </Link>
        ) : null}
      </div>

      {config.isLoading || mine.isLoading ? (
        <div className="flex justify-center py-16" aria-label="Loading">
          <Loader2 className="h-7 w-7 animate-spin text-white/40" />
        </div>
      ) : config.isError ? (
        <Empty kind="offline" title="Couldn’t load quiz classes" text={(config.error as Error).message} />
      ) : !config.data?.canHost ? (
        <Empty kind="no-quizzes" title="Quiz classes aren’t open yet" text="Check back soon. We’ll let you know when you can host your own." />
      ) : mine.isError ? (
        <Empty kind="offline" title="Couldn’t load your quiz classes" text={(mine.error as Error).message} />
      ) : (mine.data?.length ?? 0) === 0 ? (
        <div className={surface}>
          <EmptyScene
            heading="h2"
            kind="no-quizzes"
            title="Host your first quiz class"
            text="Write questions or pick them from the Hallos pool, set the rewards, and we’ll review it before it goes live."
            action={
              <Link href={`${STUDIO}/new`} className="flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-[15px] font-semibold text-white">
                <Plus className="h-5 w-5" /> Start building
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="space-y-3" aria-label="Your quiz classes">
          {mine.data!.map((item) => (
            <li key={item.id}>
              <Row item={item} config={config.data} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ item, config }: { item: QuizSummary; config: QuizConfig }) {
  const status = STATUS_TEXT[item.status];
  const cover = resolveAvatarUrl(item.coverUrl);
  const reward = item.rewardPoints > 0 ? formatMoney(pointsToMoney(item.rewardPoints, item.currency, config), item.currency) : null;
  return (
    <Link
      href={`${STUDIO}/${item.id}`}
      data-testid="quiz-class-row"
      className={`${surface} flex touch-manipulation items-center gap-4 p-3 pr-4 transition hover:border-white/15 active:scale-[0.995] motion-reduce:transform-none`}
    >
      <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#0f1422] sm:h-[72px] sm:w-28">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        ) : (
          <Trophy className="h-6 w-6 text-white/30" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-center gap-2">
          <Pill tone={status.tone}>{status.label}</Pill>
          {item.episode ? (
            <span data-testid="episode-chip" className="text-xs font-medium text-white/60">
              Episode {item.episode}
            </span>
          ) : null}
          {item.kind === "competition" ? <span className="text-xs text-white/45">Competition</span> : null}
        </span>
        <span className="block truncate text-[15px] font-semibold text-white">{item.title || "Untitled quiz class"}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
          <span className="flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden /> {formatWhen(item.startsAt)}
          </span>
          <span className="flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden /> {item.questionCount} questions
          </span>
          {reward ? <span>{reward} rewards</span> : null}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-white/30" aria-hidden />
    </Link>
  );
}

function Empty({ title, text, kind }: { title: string; text: string; kind: SceneKind }) {
  return (
    <div className={surface}>
      <EmptyScene heading="h2" kind={kind} title={title} text={text} />
    </div>
  );
}
