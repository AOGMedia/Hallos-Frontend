"use client";

import Link from "next/link";
import { CalendarClock, ChevronRight, HelpCircle, Trophy, Users } from "lucide-react";
import { resolveAvatarUrl } from "@/components/ui/Avatar";
import type { ClassStatus, QuizConfig, QuizSummary } from "../api";
import { formatMoney, formatPoints, formatWhen, pointsToMoney, STATUS_TEXT } from "../lib/draft";
import { BACKDROP, PosterBackdrop, PosterTitle, styleFor } from "../contestant/posterStyles";

const STUDIO = "/quiz-classes/studio";

/** Solid badges: they sit on artwork, so no see-through or blur. */
const BADGE: Record<(typeof STATUS_TEXT)[ClassStatus]["tone"], string> = {
  success: "bg-[#14c877] text-[#04130b]",
  warning: "bg-[#ffb020] text-[#241500]",
  info: "bg-[#3e8bff] text-white",
  danger: "bg-[#ff5a66] text-white",
  neutral: "bg-black/70 text-white",
};

/** What the host should know or do next, in a few words. */
const NEXT: Record<ClassStatus, { text: string; tone: "act" | "wait" | "good" | "done" }> = {
  draft: { text: "Finish it and send it for review", tone: "act" },
  changes_requested: { text: "Make the changes we asked for", tone: "act" },
  awaiting_funds: { text: "Pay the rewards to open it", tone: "act" },
  in_review: { text: "We’re reviewing it", tone: "wait" },
  open: { text: "Open for registration", tone: "good" },
  live: { text: "Live now", tone: "good" },
  ended: { text: "Ended", tone: "done" },
  rejected: { text: "Not approved", tone: "done" },
  cancelled: { text: "Cancelled", tone: "done" },
};

const NEXT_TONE = {
  act: "text-[#ffc85c]",
  wait: "text-[#8fb8ff]",
  good: "text-[#3ee39a]",
  done: "text-white/45",
};

/** One of the host's quizzes, as a poster card with what matters to the host. */
export function HostQuizCard({ item, config }: { item: QuizSummary; config: QuizConfig }) {
  const status = STATUS_TEXT[item.status];
  const next = NEXT[item.status];
  const style = styleFor(item.id, item.poster?.style);
  const cover = resolveAvatarUrl(item.coverUrl);
  const bareCover = Boolean(cover && item.poster?.hideTitle);
  const title = item.title || "Untitled quiz class";
  const live = item.status === "live";
  const short = config.pointsShort;
  const showSeats = Boolean(item.maxContestants) && ["open", "live", "ended"].includes(item.status);
  const registered = item.registered ?? 0;
  const seats = item.maxContestants ?? 0;
  const filled = seats ? Math.min(100, Math.round((registered / seats) * 100)) : 0;

  return (
    <Link
      href={`${STUDIO}/${item.id}`}
      data-testid="quiz-class-row"
      data-style={style}
      className="group flex h-full touch-manipulation flex-col overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#141a2a] transition hover:border-white/20 active:scale-[0.99] motion-reduce:transform-none"
    >
      <div className="relative aspect-[16/9] overflow-hidden" style={{ backgroundColor: BACKDROP[style] }}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- covers are user uploads on our storage
          <img
            src={cover}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <PosterBackdrop style={style} />
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${BADGE[status.tone]}`}>
            {live ? <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none" /> : null}
            {status.label}
          </span>
          <span className="flex flex-wrap justify-end gap-1.5">
            {item.episode ? (
              <span data-testid="episode-chip" className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                Episode {item.episode}
              </span>
            ) : null}
            {item.kind === "competition" ? (
              <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">Teams</span>
            ) : null}
            <span className="rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
              {item.pricePoints > 0 ? formatPoints(item.pricePoints, short) : "Free"}
            </span>
          </span>
        </div>

        {bareCover ? null : cover ? (
          <div className="absolute inset-x-0 bottom-0 bg-black/70 px-3 pb-2.5 pt-2">
            <PosterTitle title={title} style={style} small />
          </div>
        ) : (
          <div className="absolute inset-x-3 bottom-3 top-10 flex items-center justify-center">
            <PosterTitle title={title} style={style} />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className={bareCover ? "truncate text-[15px] font-semibold text-white" : "sr-only"}>{title}</h3>

        <p className="flex items-center gap-1.5 text-[13px] font-medium text-white/80">
          <CalendarClock className="h-4 w-4 shrink-0 text-white/45" aria-hidden />
          <span className="truncate">{item.startsAt ? formatWhen(item.startsAt) : "No start time yet"}</span>
        </p>

        <dl className="grid grid-cols-2 gap-2 text-[12px]">
          <Fact icon={HelpCircle} label="Questions" value={String(item.questionCount)} />
          <Fact
            icon={Trophy}
            label="Prizes"
            value={item.rewardPoints > 0 ? formatPoints(item.rewardPoints, short) : "None"}
            sub={item.rewardPoints > 0 ? formatMoney(pointsToMoney(item.rewardPoints, item.currency, config), item.currency) : undefined}
          />
        </dl>

        {showSeats ? (
          <div data-testid="seats">
            <div className="flex items-center justify-between text-[12px] text-white/60">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" aria-hidden /> {registered.toLocaleString("en-US")} registered
              </span>
              <span className="tabular-nums">of {seats.toLocaleString("en-US")}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${filled}%` }} />
            </div>
          </div>
        ) : null}

        <p className={`mt-auto flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[13px] font-semibold ${NEXT_TONE[next.tone]}`}>
          {next.text}
          <ChevronRight className="h-4 w-4 shrink-0 text-white/35 transition group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
        </p>
      </div>
    </Link>
  );
}

function Fact({ icon: Icon, label, value, sub }: { icon: typeof Trophy; label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-white/[0.04] px-2.5 py-2">
      <dt className="flex items-center gap-1 text-[11px] text-white/45">
        <Icon className="h-3 w-3" aria-hidden /> {label}
      </dt>
      <dd className="mt-0.5 truncate font-semibold text-white">{value}</dd>
      {sub ? <dd className="truncate text-[11px] text-white/45">{sub}</dd> : null}
    </div>
  );
}
