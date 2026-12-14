"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Loader2, Share2, Trophy } from "lucide-react";
import { tap } from "../../lib/haptics";
import { ordinal } from "../../lib/draft";
import { roomApi, type BoardPerson, type PrizeWinner, type Results as ResultsData } from "../api";
import { EmptyScene } from "../../components/EmptyScene";
import { SCORE_SHORT } from "../score";
import { HostPayout, MyPrize, PrizeChip } from "./Prizes";

/** Loaded only when someone taps Share. */
const ShareSheet = dynamic(() => import("./ShareSheet").then((m) => m.ShareSheet), { ssr: false });

/**
 * After the quiz: the podium, your finish, everyone's standing and the teams,
 * with a share button. Rewards are paid from these standings.
 */
export function Results({ id, myId }: { id: string; myId: number }) {
  const [data, setData] = useState<ResultsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      roomApi
        .results(id)
        .then((r) => {
          if (cancelled) return;
          setData(r);
          // Prizes are paid a moment after the end: look again until they are.
          if (r.prizes?.status === "pending" && checks < 40) {
            checks += 1;
            timer = setTimeout(load, 3000);
          }
        })
        .catch(() => {
          if (cancelled) return;
          // Already showing results: a failed re-check just waits for the next one.
          if (checks > 0) {
            if (checks < 40) {
              checks += 1;
              timer = setTimeout(load, 5000);
            }
            return;
          }
          tries += 1;
          // The quiz may have only just ended: try again shortly.
          if (!cancelled && tries < 4) timer = setTimeout(load, 1500);
          else if (!cancelled) setFailed(true);
        });
    load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [id]);

  if (failed) {
    return (
      <EmptyScene
        kind="offline"
        layout="page"
        heading="h1"
        title="Results didn't load"
        text="Check your connection and try again."
        action={
          <button type="button" onClick={() => window.location.reload()} className="min-h-12 rounded-2xl bg-primary px-6 font-semibold text-white">
            Try again
          </button>
        }
      />
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-white/70" role="status">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Getting the results…
      </div>
    );
  }

  const me = data.me;
  const [first, second, third] = data.podium;
  const prizes = data.prizes;
  const prizeOf = (userId?: number) => prizes?.winners.find((w) => w.userId === userId);
  const shareText = me ? `I finished ${ordinal(me.rank)} in ${data.title} on Hallos!` : `${data.title} on Hallos`;
  const shareUrl = () => `${window.location.origin}/quiz-classes/${id}`;
  const share = async () => {
    tap();
    // Contestants get a picture of their finish; everyone else shares the link.
    if (me) return setSharing(true);
    if (navigator.share) await navigator.share({ title: data.title, text: shareText, url: shareUrl() }).catch(() => {});
    else await navigator.clipboard?.writeText(`${shareText} ${shareUrl()}`).catch(() => {});
  };
  const myTeam = me?.teamId ? data.teams.find((t) => t.id === me.teamId) : null;

  return (
    <div className="mx-auto w-full max-w-lg space-y-5 px-4 pb-[max(env(safe-area-inset-bottom),24px)] pt-4 text-white" data-testid="results">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Results</p>
        <h1 className="mt-1 text-2xl font-bold">{data.title}</h1>
        <p className="mt-1 text-sm text-white/55">
          {data.played} of {data.total} questions played
        </p>
      </header>

      {data.podium.length ? (
        <div className="grid grid-cols-3 items-end gap-2" aria-label="Podium">
          <Step person={second} place={2} height="h-20" colour="#c7cbd6" prize={prizeOf(second?.userId)} short={data.pointsShort} />
          <Step person={first} place={1} height="h-28" colour="#ffb020" prize={prizeOf(first?.userId)} short={data.pointsShort} />
          <Step person={third} place={3} height="h-14" colour="#d08a52" prize={prizeOf(third?.userId)} short={data.pointsShort} />
        </div>
      ) : (
        <EmptyScene kind="no-contestants" layout="section" heading="p" title="No scores this time" text="Nobody answered a question." />
      )}

      {me ? (
        <div className="rounded-[28px] bg-primary p-5 text-center" data-testid="my-result">
          <p className="text-sm font-semibold text-white/80">Your finish</p>
          <p className="mt-1 text-4xl font-extrabold">{ordinal(me.rank)}</p>
          <p className="mt-1 text-[15px] text-white/90">
            {me.points} {SCORE_SHORT} · {me.correct} correct
          </p>
          <MyPrize prizes={prizes} short={data.pointsShort} />
        </div>
      ) : null}

      <HostPayout prizes={prizes} />

      <button
        type="button"
        onClick={() => void share()}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] font-semibold text-white hover:bg-white/[0.09]"
      >
        <Share2 className="h-5 w-5" aria-hidden /> Share
      </button>
      {sharing && me ? (
        <ShareSheet
          card={{
            title: data.title,
            place: me.rank,
            players: Math.max(data.people.length, me.rank),
            points: me.points,
            correct: me.correct,
            prize: prizes?.status === "paid" && prizes.mine ? { amount: prizes.mine.amount, currency: prizes.mine.currency } : null,
            team: myTeam ? { name: myTeam.name, colour: myTeam.colour } : null,
            site: window.location.host,
          }}
          text={shareText}
          url={shareUrl()}
          onClose={() => setSharing(false)}
        />
      ) : null}

      {data.teams.length > 1 ? (
        <section aria-labelledby="results-teams">
          <h2 id="results-teams" className="mb-2 text-sm font-semibold text-white/80">
            Teams
          </h2>
          <ol className="space-y-1.5">
            {data.teams.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2.5">
                <span className="w-6 text-center text-sm font-bold tabular-nums text-white/60">{t.rank}</span>
                <span aria-hidden className="h-3 w-3 rounded-full" style={{ backgroundColor: t.colour }} />
                <span className="flex-1 font-medium">{t.name}</span>
                <span className="font-bold tabular-nums">{t.points}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {data.people.length > 3 ? (
        <section aria-labelledby="results-all">
          <h2 id="results-all" className="mb-2 text-sm font-semibold text-white/80">
            Everyone
          </h2>
          <ol className="space-y-1.5">
            {data.people.map((p) => (
              <li key={p.userId} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${p.userId === myId ? "bg-primary/20 ring-1 ring-primary/60" : "bg-white/[0.04]"}`}>
                <span className="w-6 text-center text-sm font-bold tabular-nums text-white/60">{p.rank}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate font-medium">{p.userId === myId ? "You" : p.name}</span>
                  <PrizeChip winner={prizeOf(p.userId)} short={data.pointsShort} />
                </span>
                <span className="text-sm text-white/50">{p.correct} correct</span>
                <span className="w-12 text-right font-bold tabular-nums">{p.points}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <Link href="/quiz-classes" className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] font-semibold text-white hover:bg-white/[0.1]">
        More quiz classes
      </Link>
    </div>
  );
}

function Step({
  person,
  place,
  height,
  colour,
  prize,
  short,
}: {
  person?: BoardPerson;
  place: number;
  height: string;
  colour: string;
  prize?: PrizeWinner;
  short: string;
}) {
  if (!person) return <div />;
  return (
    <div className="flex flex-col items-center gap-2 text-center animate-in fade-in slide-in-from-bottom-4 duration-500 motion-reduce:animate-none">
      <span className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-[#121726]" style={{ backgroundColor: colour }}>
        {place === 1 ? <Trophy className="h-6 w-6" aria-hidden /> : place}
      </span>
      <span className="w-full truncate text-sm font-semibold">{person.name}</span>
      <span className="text-xs text-white/55">
        {person.points} {SCORE_SHORT}
      </span>
      <PrizeChip winner={prize} short={short} />
      <div className={`w-full rounded-t-2xl ${height}`} style={{ backgroundColor: `${colour}33` }} aria-hidden />
    </div>
  );
}
