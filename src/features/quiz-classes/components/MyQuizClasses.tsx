"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { quizApi, quizKeys, type ClassStatus, type QuizConfig, type QuizSummary } from "../api";
import { EmptyScene, type SceneKind } from "./EmptyScene";
import { HostQuizCard } from "./HostQuizCard";
import { surface } from "./ui";

const STUDIO = "/quiz-classes/studio";

/** The host's quiz classes: drafts and things needing action first. */
export function MyQuizClasses() {
  const config = useQuery({ queryKey: quizKeys.config(), queryFn: quizApi.config, staleTime: 60_000 });
  const mine = useQuery({ queryKey: quizKeys.mine(), queryFn: quizApi.mine, enabled: Boolean(config.data?.canHost) });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 text-white sm:px-6 lg:max-w-5xl">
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
        <QuizGrid items={mine.data!} config={config.data} />
      )}
    </div>
  );
}

const GROUPS: Array<{ key: "all" | "act" | "upcoming" | "past" | "archived"; label: string; statuses?: ClassStatus[] }> = [
  { key: "all", label: "All" },
  { key: "act", label: "Needs you", statuses: ["draft", "changes_requested", "awaiting_funds"] },
  { key: "upcoming", label: "Upcoming", statuses: ["in_review", "open", "live"] },
  { key: "past", label: "Past", statuses: ["ended", "rejected", "cancelled"] },
  { key: "archived", label: "Archived" },
];

function QuizGrid({ items, config }: { items: QuizSummary[]; config: QuizConfig }) {
  const [group, setGroup] = useState<(typeof GROUPS)[number]["key"]>("all");
  const inGroup = (key: (typeof GROUPS)[number]["key"]) => {
    // Archived quizzes only show under Archived.
    if (key === "archived") return items.filter((i) => i.archivedAt);
    const active = items.filter((i) => !i.archivedAt);
    const statuses = GROUPS.find((g) => g.key === key)?.statuses;
    return statuses ? active.filter((i) => statuses.includes(i.status)) : active;
  };
  const shown = inGroup(group);
  return (
    <div className="space-y-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Show">
        {GROUPS.filter((g) => g.key !== "archived" || items.some((i) => i.archivedAt)).map((g) => {
          const count = inGroup(g.key).length;
          const on = group === g.key;
          return (
            <button
              key={g.key}
              type="button"
              aria-pressed={on}
              onClick={() => setGroup(g.key)}
              className={`flex min-h-10 shrink-0 touch-manipulation items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${
                on ? "bg-white text-[#0d1220]" : "bg-white/[0.06] text-white/75 hover:bg-white/10"
              }`}
            >
              {g.label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-[#0d1220]/10" : "bg-white/10"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {shown.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Your quiz classes">
          {shown.map((item) => (
            <li key={item.id}>
              <HostQuizCard item={item} config={config} />
            </li>
          ))}
        </ul>
      ) : (
        <div className={surface}>
          <EmptyScene
            heading="h2"
            kind="no-quizzes"
            title={group === "act" ? "Nothing needs you right now" : group === "past" ? "No past quizzes yet" : group === "archived" ? "Nothing archived" : "Nothing coming up yet"}
            text={group === "act" ? "Drafts, changes we ask for and rewards to pay show up here." : "Your quizzes show up here once they’re sent for review."}
          />
        </div>
      )}
    </div>
  );
}

function Empty({ title, text, kind }: { title: string; text: string; kind: SceneKind }) {
  return (
    <div className={surface}>
      <EmptyScene heading="h2" kind={kind} title={title} text={text} />
    </div>
  );
}
