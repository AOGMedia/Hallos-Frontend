"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Share2, Trophy } from "lucide-react";
import { tap } from "../../lib/haptics";
import { ordinal } from "../../lib/draft";
import { roomApi, type BoardPerson, type Results as ResultsData } from "../api";
import { EmptyScene } from "../../components/EmptyScene";

/**
 * After the quiz: the podium, your finish, everyone's standing and the teams,
 * with a share button. Rewards are paid from these standings.
 */
export function Results({ id, myId }: { id: string; myId: number }) {
  const [data, setData] = useState<ResultsData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    const load = () =>
      roomApi
        .results(id)
        .then((r) => !cancelled && setData(r))
        .catch(() => {
          tries += 1;
          // The quiz may have only just ended: try again shortly.
          if (!cancelled && tries < 4) setTimeout(load, 1500);
          else if (!cancelled) setFailed(true);
        });
    load();
    return () => {
      cancelled = true;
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
  const share = async () => {
    tap();
    const url = `${window.location.origin}/quiz-classes/${id}`;
    const text = me ? `I finished ${ordinal(me.rank)} in ${data.title} on Hallos!` : `${data.title} on Hallos`;
    if (navigator.share) await navigator.share({ title: data.title, text, url }).catch(() => {});
    else await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {});
  };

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
          <Step person={second} place={2} height="h-20" colour="#c7cbd6" short={data.pointsShort} />
          <Step person={first} place={1} height="h-28" colour="#ffb020" short={data.pointsShort} />
          <Step person={third} place={3} height="h-14" colour="#d08a52" short={data.pointsShort} />
        </div>
      ) : (
        <EmptyScene kind="no-contestants" layout="section" heading="p" title="No scores this time" text="Nobody answered a question." />
      )}

      {me ? (
        <div className="rounded-[28px] bg-primary p-5 text-center" data-testid="my-result">
          <p className="text-sm font-semibold text-white/80">Your finish</p>
          <p className="mt-1 text-4xl font-extrabold">{ordinal(me.rank)}</p>
          <p className="mt-1 text-[15px] text-white/90">
            {me.points} {data.pointsShort} · {me.correct} correct
          </p>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => void share()}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] font-semibold text-white hover:bg-white/[0.09]"
      >
        <Share2 className="h-5 w-5" aria-hidden /> Share
      </button>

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
                <span className="min-w-0 flex-1 truncate font-medium">{p.userId === myId ? "You" : p.name}</span>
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

function Step({ person, place, height, colour, short }: { person?: BoardPerson; place: number; height: string; colour: string; short: string }) {
  if (!person) return <div />;
  return (
    <div className="flex flex-col items-center gap-2 text-center animate-in fade-in slide-in-from-bottom-4 duration-500 motion-reduce:animate-none">
      <span className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-[#121726]" style={{ backgroundColor: colour }}>
        {place === 1 ? <Trophy className="h-6 w-6" aria-hidden /> : place}
      </span>
      <span className="w-full truncate text-sm font-semibold">{person.name}</span>
      <span className="text-xs text-white/55">{person.points} {short}</span>
      <div className={`w-full rounded-t-2xl ${height}`} style={{ backgroundColor: `${colour}33` }} aria-hidden />
    </div>
  );
}
