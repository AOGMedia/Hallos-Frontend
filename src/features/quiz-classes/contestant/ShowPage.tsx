"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Share2, Trophy } from "lucide-react";
import { MemberBackBar } from "@/components/nav/MemberBackBar";
import { useSignedIn } from "@/hooks/useSignedIn";
import { QuizApiError } from "../api";
import { formatMoney } from "../lib/draft";
import { tap } from "../lib/haptics";
import { EmptyScene, SceneArt } from "../components/EmptyScene";
import { Pill, PrimaryButton, SecondaryButton, surface } from "../components/ui";
import { contestantApi, contestantKeys, type JoinAllResult, type SeasonRow, type ShowPage as Show } from "./api";
import { JoinAllSheet } from "./JoinAllSheet";
import { startLabel } from "./lib";

const NOTICE_CLASSES = {
  info: "bg-[#5099f8]/12 text-[#b5d3ff]",
  success: "bg-[#14c877]/12 text-[#7cf0bd]",
} as const;

/**
 * A repeating show: every episode, the season leaderboard (points added up
 * across the episodes played so far), and joining every upcoming episode at once.
 */
export function ShowPage({ id }: { id: string }) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: contestantKeys.show(id),
    queryFn: () => contestantApi.show(id),
    staleTime: 15_000,
    retry: (count, error) => !(error instanceof QuizApiError && (error.status === 404 || error.status === 400)) && count < 2,
  });
  const show = query.data;
  const [joining, setJoining] = useState(false);
  const [notice, setNotice] = useState<{ tone: keyof typeof NOTICE_CLASSES; text: string } | null>(null);

  const startJoining = () => {
    tap();
    if (!signedIn) {
      const here = window.location.pathname;
      localStorage.setItem("auth_redirect", here);
      router.push(`/signin?redirect=${encodeURIComponent(here)}`);
      return;
    }
    setJoining(true);
  };

  const joined = (result: JoinAllResult) => {
    setJoining(false);
    const n = result.registered.length;
    const paid = result.charged ? ` ${formatMoney(result.charged.amount, result.charged.currency)} paid from your wallet.` : "";
    const skipped = result.skipped.length ? ` ${result.skipped.length} ${result.skipped.length === 1 ? "episode was" : "episodes were"} full or already yours.` : "";
    setNotice({ tone: "success", text: `You’re in ${n} ${n === 1 ? "episode" : "episodes"}.${paid}${skipped}` });
    void queryClient.invalidateQueries({ queryKey: contestantKeys.show(id) });
    void queryClient.invalidateQueries({ queryKey: contestantKeys.mine() });
    void queryClient.invalidateQueries({ queryKey: [...contestantKeys.all, "page"] });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const share = async () => {
    tap();
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: show?.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice({ tone: "success", text: "Link copied." });
      }
    } catch {
      // Closing the share sheet isn't an error.
    }
  };

  if (query.isLoading) {
    return (
      <>
        <MemberBackBar fallbackHref="/quiz-classes" />
        <main className="mx-auto max-w-3xl px-4 pb-32 pt-24 sm:px-6" aria-busy="true">
          <div className="aspect-[16/9] w-full animate-pulse rounded-3xl bg-white/[0.06]" />
          <div className="mt-6 h-8 w-2/3 animate-pulse rounded-xl bg-white/[0.06]" />
          <div className="mt-3 h-5 w-1/3 animate-pulse rounded-xl bg-white/[0.06]" />
        </main>
      </>
    );
  }

  if (!show) {
    const missing = query.error instanceof QuizApiError && (query.error.status === 404 || query.error.status === 400);
    return (
      <>
        <MemberBackBar fallbackHref="/quiz-classes" />
        <main className="mx-auto max-w-3xl pt-20">
          <EmptyScene
            layout="page"
            heading="h1"
            kind={missing ? "not-found" : "offline"}
            title={missing ? "This show isn’t available" : "Couldn’t load this show"}
            text={missing ? "It may have ended, or it isn’t open to everyone yet." : query.error instanceof Error ? query.error.message : "Check your connection and try again."}
            action={
              missing ? (
                <Link
                  href="/quiz-classes"
                  className="flex min-h-12 items-center justify-center rounded-2xl bg-primary px-6 text-[15px] font-semibold text-white transition hover:bg-primary/90"
                >
                  See upcoming quiz classes
                </Link>
              ) : (
                <SecondaryButton onClick={() => void query.refetch()}>Try again</SecondaryButton>
              )
            }
          />
        </main>
      </>
    );
  }

  const upcoming = show.episodes.filter((e) => e.status === "open" || e.status === "live");
  const past = show.episodes.filter((e) => e.status === "ended");
  const { joinAll } = show;
  const canJoinAll = !show.isHost && joinAll.count > 0;
  const total = joinAll.fees ? formatMoney(joinAll.fees[show.currency].amount, show.currency) : "Free";
  const allMine = upcoming.length > 0 && upcoming.every((e) => e.registeredByMe || e.status === "live");

  return (
    <>
      <MemberBackBar fallbackHref="/quiz-classes" />
      <main className="mx-auto max-w-3xl px-4 pb-40 pt-24 sm:px-6" data-testid="show-page">
        {notice ? (
          <div role="status" className={`mb-4 rounded-2xl px-4 py-3 text-sm ${NOTICE_CLASSES[notice.tone]}`}>
            {notice.text}
          </div>
        ) : null}

        <div className="relative overflow-hidden rounded-3xl bg-[#161c2b]">
          {show.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers are user uploads on our storage
            <img src={show.coverUrl} alt="" fetchPriority="high" decoding="async" className="aspect-[16/9] w-full object-cover" />
          ) : (
            <div className="flex aspect-[16/9] w-full items-center justify-center bg-[#151a2e]">
              <SceneArt kind="no-quizzes" className="h-3/4 w-auto" />
            </div>
          )}
        </div>

        <header className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="info">{`${show.episodes.length} ${show.episodes.length === 1 ? "episode" : "episodes"}`}</Pill>
            {show.kind === "competition" ? <Pill tone="neutral">Team competition</Pill> : null}
            {upcoming.some((e) => e.status === "live") ? <Pill tone="success">Live now</Pill> : null}
          </div>
          <h1 className="text-[26px] font-bold leading-tight text-white sm:text-3xl">{show.title}</h1>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {show.host.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts
                <img src={show.host.avatarUrl} alt="" loading="lazy" decoding="async" className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white/80">
                  {show.host.name.slice(0, 1)}
                </span>
              )}
              <p className="truncate text-sm text-white/70">
                Hosted by <span className="font-medium text-white">{show.host.name}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={share}
              aria-label="Share"
              className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full border border-white/10 text-white/80 transition hover:bg-white/10 active:scale-95"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>
        </header>

        {show.description ? <p className="mt-5 whitespace-pre-line text-[15px] leading-relaxed text-white/75">{show.description}</p> : null}

        {allMine && !show.isHost ? (
          <p data-testid="in-every-episode" className="mt-5 flex items-center gap-3 rounded-3xl border border-[#14c877]/25 bg-[#14c877]/[0.08] px-5 py-4 text-[15px] font-medium text-white">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#14c877]">
              <Check className="h-5 w-5" aria-hidden />
            </span>
            You’re in every upcoming episode
          </p>
        ) : null}

        <section className="mt-6 space-y-3" aria-labelledby="show-episodes">
          <h2 id="show-episodes" className="px-1 text-[17px] font-semibold text-white">
            Episodes
          </h2>
          {upcoming.length ? (
            <EpisodeList episodes={upcoming} currency={show.currency} />
          ) : (
            <div className={surface}>
              <EmptyScene layout="inline" kind="no-quizzes" title="No upcoming episodes" text="The next ones show here as soon as they’re announced." />
            </div>
          )}
          {past.length ? (
            <>
              <h3 className="px-1 pt-2 text-sm font-medium text-white/55">Played</h3>
              <EpisodeList episodes={past} currency={show.currency} />
            </>
          ) : null}
        </section>

        <Season show={show} />

        {show.sponsor ? (
          <p className="mt-6 text-center text-[13px] text-white/50">
            Sponsored by{" "}
            {show.sponsor.url ? (
              <a href={show.sponsor.url} target="_blank" rel="noopener noreferrer" className="font-medium text-white/80 underline-offset-4 hover:underline">
                {show.sponsor.name}
              </a>
            ) : (
              <span className="font-medium text-white/80">{show.sponsor.name}</span>
            )}
          </p>
        ) : null}
      </main>

      {canJoinAll ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0b0f1a]/95 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-lg">
          <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-white">{total}</p>
              <p className="truncate text-xs text-white/55">{`${joinAll.count} upcoming ${joinAll.count === 1 ? "episode" : "episodes"}`}</p>
            </div>
            <div className="w-48 shrink-0 sm:w-56">
              <PrimaryButton onClick={startJoining}>{signedIn ? "Join every episode" : "Sign in to join"}</PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}

      {joining ? <JoinAllSheet show={show} onClose={() => setJoining(false)} onJoined={joined} /> : null}
    </>
  );
}

function EpisodeList({ episodes, currency }: { episodes: Show["episodes"]; currency: Show["currency"] }) {
  return (
    <ol className={`${surface} divide-y divide-white/[0.06] overflow-hidden`} data-testid="show-episodes">
      {episodes.map((e) => {
        const left = Math.max(0, e.maxContestants - e.registered);
        const detail =
          e.status === "live"
            ? "Live now"
            : e.status === "ended"
              ? `${e.registered} played`
              : e.registeredByMe
                ? "You’re in"
                : left === 0
                  ? "Full"
                  : `${left} ${left === 1 ? "place" : "places"} left`;
        return (
          <li key={e.id}>
            <Link href={`/quiz-classes/${e.id}`} className="flex min-h-[64px] touch-manipulation items-center gap-3 px-4 py-3 transition hover:bg-white/[0.04]">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                  e.registeredByMe ? "bg-[#14c877] text-white" : "bg-white/[0.07] text-white/80"
                }`}
              >
                {e.registeredByMe ? <Check className="h-5 w-5" aria-hidden /> : e.number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-white">{startLabel(e.startsAt)}</span>
                <span className={`block text-xs ${e.status === "live" ? "text-[#7cf0bd]" : "text-white/50"}`}>
                  Episode {e.number} · {detail}
                </span>
              </span>
              {e.status === "open" ? (
                <span className="shrink-0 text-sm font-medium text-white/70">{e.fees ? formatMoney(e.fees[currency].amount, currency) : "Free"}</span>
              ) : null}
              <ChevronRight className="h-4 w-4 shrink-0 text-white/35" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function Season({ show }: { show: Show }) {
  const { season } = show;
  const meOutside = season.me && !season.people.some((p) => p.userId === season.me!.userId);
  return (
    <section className={`${surface} mt-6 space-y-4 p-5`} aria-labelledby="show-season" data-testid="season">
      <div className="space-y-1">
        <h2 id="show-season" className="flex items-center gap-2 text-[17px] font-semibold text-white">
          <Trophy className="h-5 w-5 text-[#ffc85c]" aria-hidden /> Season leaderboard
        </h2>
        <p className="text-sm text-white/55">
          {season.episodesPlayed
            ? `Points added up across ${season.episodesPlayed} ${season.episodesPlayed === 1 ? "episode" : "episodes"} so far.`
            : "Points from every episode add up here."}
        </p>
      </div>
      {season.people.length ? (
        <ol className="space-y-1" data-testid="season-table">
          {season.people.map((row) => (
            <SeasonLine key={row.userId} row={row} mine={row.userId === season.me?.userId} />
          ))}
          {meOutside ? (
            <>
              <li aria-hidden className="py-1 text-center text-white/30">
                ⋯
              </li>
              <SeasonLine row={season.me!} mine />
            </>
          ) : null}
        </ol>
      ) : (
        <EmptyScene layout="inline" kind="no-season" title="The season hasn’t started" text="After the first episode, the top players show here." />
      )}
    </section>
  );
}

function SeasonLine({ row, mine }: { row: SeasonRow; mine: boolean }) {
  const medal = row.rank === 1 ? "#ffb020" : row.rank === 2 ? "#c0c7d6" : row.rank === 3 ? "#d48f5a" : null;
  return (
    <li className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 py-2 ${mine ? "bg-primary/15" : ""}`}>
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold tabular-nums"
        style={medal ? { backgroundColor: medal, color: "#0d0f18" } : { color: "rgba(255,255,255,0.6)" }}
      >
        {row.rank}
      </span>
      {row.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts
        <img src={row.avatarUrl} alt="" loading="lazy" decoding="async" className="h-8 w-8 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white/80">
          {row.name.slice(0, 1)}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-white">
          {row.name}
          {mine ? <span className="ml-2 text-xs font-normal text-white/60">You</span> : null}
        </span>
        <span className="block text-xs text-white/45">
          {row.episodes} {row.episodes === 1 ? "episode" : "episodes"} · {row.correct} correct
        </span>
      </span>
      <span className="shrink-0 text-[15px] font-semibold tabular-nums text-white">{row.points}</span>
    </li>
  );
}
