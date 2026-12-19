"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Crown, Gift, Loader2, Share2, Trophy } from "lucide-react";
import { resolveAvatarUrl } from "@/components/ui/Avatar";
import { tap } from "../../lib/haptics";
import { ordinal } from "../../lib/draft";
import { roomApi, type BoardPerson, type PrizeWinner, type Results as ResultsData } from "../api";
import { EmptyScene } from "../../components/EmptyScene";
import { SCORE_SHORT } from "../score";
import { HostPayout, MyPrize, PrizeChip } from "./Prizes";
import { RecordingsPanel } from "./Recordings";
import { GiftPlayersSheet } from "./GiftPlayers";
import { QuizGiftOverlay } from "./Gifts";
import { ArenaCard, ArenaHeading, mainButton, quietButton } from "./ArenaSheet";
import { ArenaPanel, ArenaRow } from "../../components/Arena";

/** Loaded only when someone taps Share. */
const ShareSheet = dynamic(() => import("./ShareSheet").then((m) => m.ShareSheet), { ssr: false });

/**
 * After the quiz: the podium, your finish, everyone's standing and the teams,
 * with a share button. Rewards are paid from these standings.
 */
export function Results({ id, myId, isHost = false }: { id: string; myId: number; isHost?: boolean }) {
  const [data, setData] = useState<ResultsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  /** We stopped checking for the prizes (they're still on their way, just not watched here). */
  const [gaveUp, setGaveUp] = useState(false);
  /** The host's gift sheet: who starts ticked (null: closed). */
  const [gifting, setGifting] = useState<number[] | null>(null);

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
          if (r.prizes?.status === "pending") {
            if (checks < 40) {
              checks += 1;
              // A delayed payout is being retried by the server: look less often.
              timer = setTimeout(load, r.prizes.delayed ? 15000 : 3000);
            } else setGaveUp(true);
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

  const people = Math.max(data.people.length, data.podium.length);
  const accuracy = me && (me.answered ?? 0) > 0 ? Math.round((me.correct / (me.answered as number)) * 100) : null;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-[max(env(safe-area-inset-bottom),24px)] pt-4 text-white" data-testid="results">
      <section className="relative overflow-hidden rounded-[32px] border border-[#24357a] bg-[#0a1230] px-4 pb-0 pt-6 sm:px-8" aria-labelledby="results-title">
        <ResultsBackdrop />
        <div className="relative text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffb020] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#241500]">
            <Trophy className="h-3.5 w-3.5" aria-hidden /> Final results
          </span>
          <h1 id="results-title" className="mx-auto mt-3 max-w-md font-['Outfit',system-ui,sans-serif] text-[26px] font-bold leading-tight sm:text-3xl">
            {data.title}
          </h1>
          <p className="mt-1.5 text-sm text-white/60">
            {data.played} of {data.total} questions played{people ? ` · ${people} player${people === 1 ? "" : "s"}` : ""}
          </p>
        </div>

        {data.podium.length ? (
          <div
            className={`relative mx-auto mt-6 grid items-end gap-2 sm:gap-4 ${
              data.podium.length === 1 ? "max-w-[200px] grid-cols-1" : data.podium.length === 2 ? "max-w-sm grid-cols-2" : "max-w-lg grid-cols-3"
            }`}
            aria-label="Podium"
          >
            {second ? <Step person={second} place={2} prize={prizeOf(second.userId)} short={data.pointsShort} myId={myId} /> : null}
            <Step person={first} place={1} prize={prizeOf(first?.userId)} short={data.pointsShort} myId={myId} />
            {third ? <Step person={third} place={3} prize={prizeOf(third.userId)} short={data.pointsShort} myId={myId} /> : null}
          </div>
        ) : (
          <div className="relative pb-6">
            <EmptyScene kind="no-contestants" layout="section" heading="p" title="No scores this time" text="Nobody answered a question." />
          </div>
        )}
      </section>

      {me ? (
        <section className="rounded-[28px] bg-primary p-5" data-testid="my-result" aria-label="Your finish">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-white/70">Your finish</p>
              <p className="mt-0.5 font-['Outfit',system-ui,sans-serif] text-5xl font-extrabold leading-none">
                {ordinal(me.rank)}
                {people > 1 ? <span className="ml-2 text-base font-semibold text-white/70">of {people}</span> : null}
              </p>
            </div>
            <Medal place={me.rank} />
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2">
            <Stat label="Score" value={`${me.points} ${SCORE_SHORT}`} />
            <Stat label="Correct" value={`${me.correct}${me.answered != null ? `/${me.answered}` : ""}`} />
            <Stat label="Accuracy" value={accuracy === null ? "None" : `${accuracy}%`} />
          </dl>
          <MyPrize prizes={prizes} short={data.pointsShort} gaveUp={gaveUp} />
          {data.giftsFromHost ? (
            <p data-testid="gifts-from-host" className="mt-3 flex items-center gap-2 rounded-2xl bg-black/20 px-3 py-2.5 text-sm font-semibold">
              <Gift className="h-4 w-4 shrink-0 text-[#ffc531]" aria-hidden />
              <span>
                The host gifted you{" "}
                <span className="text-[#ffc531]">
                  {data.giftsFromHost.received.toLocaleString("en-US", { maximumFractionDigits: 2 })} {data.pointsShort}
                </span>
                . It&apos;s in your wallet.
              </span>
            </p>
          ) : null}
        </section>
      ) : null}

      {isHost && data.people.length ? (
        <ArenaCard testId="reward-players">
          <ArenaHeading tag="Say thank you" title="Reward your" accent="Top Players" note="Send a gift or your own amount, paid from your wallet." />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" data-testid="reward-choose" onClick={() => { tap(); setGifting([]); }} className={quietButton}>
              Choose players
            </button>
            <button type="button" data-testid="reward-top3" onClick={() => { tap(); setGifting(data.people.slice(0, 3).map((p) => p.userId)); }} className={mainButton}>
              <Gift className="h-5 w-5" aria-hidden /> {data.people.length >= 3 ? "Gift the top 3" : data.people.length === 1 ? "Gift the winner" : `Gift the top ${data.people.length}`}
            </button>
          </div>
        </ArenaCard>
      ) : null}
      {isHost ? (
        <GiftPlayersSheet id={id} open={gifting !== null} onClose={() => setGifting(null)} players={data.people} preselect={gifting ?? []} />
      ) : (
        <QuizGiftOverlay myId={myId} fixed />
      )}

      <HostPayout prizes={prizes} gaveUp={gaveUp} />
      {isHost ? <RecordingsPanel id={id} /> : null}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void share()}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-white font-semibold text-[#0b1020] transition hover:bg-white/90 active:scale-[0.98] motion-reduce:transform-none"
        >
          <Share2 className="h-5 w-5" aria-hidden /> Share
        </button>
        <Link
          href="/quiz-classes"
          className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.07] font-semibold text-white transition hover:bg-white/[0.12]"
        >
          More quiz classes
        </Link>
      </div>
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
        <section aria-labelledby="results-teams" className="rounded-[28px] border border-[#24357a] bg-[#0a1230] p-4">
          <h2 id="results-teams" className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#4cc9ff]">
            Teams
          </h2>
          <ol className="space-y-1.5">
            {data.teams.map((t) => (
              <li
                key={t.id}
                className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 ${t.rank === 1 ? "bg-[#ffb020]/15 ring-1 ring-[#ffb020]/50" : "bg-white/[0.04]"}`}
              >
                <span className="w-6 text-center font-['Outfit',system-ui,sans-serif] text-lg font-extrabold tabular-nums text-white/70">{t.rank}</span>
                <span aria-hidden className="h-3.5 w-3.5 rounded-full ring-2 ring-white/20" style={{ backgroundColor: t.colour }} />
                <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                <span className="font-bold tabular-nums">
                  {t.points} <span className="text-xs font-semibold text-white/50">{SCORE_SHORT}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {data.people.length > 3 ? (
        <section aria-labelledby="results-all">
          <h2 id="results-all" className="sr-only">
            Everyone
          </h2>
          <ArenaPanel tag="Final standings" kicker={data.title} title="Full" accent="Leaderboard" pointsLabel={SCORE_SHORT}>
            <ol className="space-y-1.5">
              {data.people.map((p) => (
                <ArenaRow
                  key={p.userId}
                  rank={p.rank}
                  name={p.name}
                  you={p.userId === myId}
                  avatarUrl={p.avatarUrl}
                  sub={`${p.correct}/${p.answered ?? p.correct} correct`}
                  chip={<PrizeChip winner={prizeOf(p.userId)} short={data.pointsShort} />}
                  points={p.points}
                  short={SCORE_SHORT}
                  correct={p.correct}
                  answered={p.answered ?? p.correct}
                />
              ))}
            </ol>
          </ArenaPanel>
        </section>
      ) : null}
    </div>
  );
}

const PLACE = {
  1: { colour: "#ffb020", block: "h-28 sm:h-32", avatar: "h-16 w-16 sm:h-20 sm:w-20", text: "#241500" },
  2: { colour: "#c7cbd6", block: "h-20 sm:h-24", avatar: "h-12 w-12 sm:h-14 sm:w-14", text: "#1b1f2b" },
  3: { colour: "#d08a52", block: "h-14 sm:h-16", avatar: "h-12 w-12 sm:h-14 sm:w-14", text: "#2a1406" },
} as const;

function Step({ person, place, prize, short, myId }: { person?: BoardPerson; place: 1 | 2 | 3; prize?: PrizeWinner; short: string; myId: number }) {
  if (!person) return null;
  const look = PLACE[place];
  const src = resolveAvatarUrl(person.avatarUrl ?? null);
  return (
    <div className="flex min-w-0 flex-col items-center text-center animate-in fade-in slide-in-from-bottom-4 duration-500 motion-reduce:animate-none">
      {place === 1 ? <Crown className="mb-1 h-6 w-6 text-[#ffb020]" aria-hidden /> : null}
      <span
        className={`flex ${look.avatar} items-center justify-center overflow-hidden rounded-full text-lg font-bold ring-4`}
        style={{ backgroundColor: look.colour, color: look.text, ["--tw-ring-color" as string]: look.colour }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          person.name.slice(0, 1).toUpperCase()
        )}
      </span>
      <span className="mt-2 w-full truncate px-1 text-sm font-bold">
        {person.userId === myId ? "You" : person.name}
      </span>
      <span className="text-xs font-semibold text-white/60">
        {person.points} {SCORE_SHORT}
      </span>
      <span className="mt-1 min-h-[22px]">
        <PrizeChip winner={prize} short={short} />
      </span>
      <div
        className={`mt-2 flex w-full ${look.block} items-start justify-center rounded-t-2xl pt-2 font-['Outfit',system-ui,sans-serif] text-3xl font-extrabold`}
        style={{ backgroundColor: look.colour, color: look.text }}
        aria-hidden
      >
        {place}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
      <dt className="text-[11px] font-semibold text-white/70">{label}</dt>
      <dd className="mt-0.5 truncate text-[17px] font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/** A medal for the top three; a star badge for everyone else. */
function Medal({ place }: { place: number }) {
  const colour = place === 1 ? "#ffb020" : place === 2 ? "#c7cbd6" : place === 3 ? "#d08a52" : "#ffffff";
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0" aria-hidden>
      <path d="M20 4h10l6 14-8 4zM44 4H34l-6 14 8 4z" fill={place <= 3 ? "#1b1240" : "rgba(255,255,255,0.35)"} />
      <circle cx="32" cy="38" r="20" fill={colour} opacity={place <= 3 ? 1 : 0.25} />
      <circle cx="32" cy="38" r="14" fill="none" stroke="rgba(0,0,0,0.18)" strokeWidth="3" />
      <path d="M32 28l3.1 6.3 6.9 1-5 4.9 1.2 6.9L32 43.8l-6.2 3.3 1.2-6.9-5-4.9 6.9-1z" fill={place <= 3 ? "rgba(0,0,0,0.28)" : "#fff"} />
    </svg>
  );
}

/** Stage lights and confetti behind the podium (SVG: nothing to download). */
function ResultsBackdrop() {
  const bits = [
    [8, 18, "#ffb020", 12], [18, 8, "#4cc9ff", -20], [30, 22, "#ff6b81", 30], [70, 12, "#3ee39a", -10],
    [82, 24, "#c08cff", 25], [92, 10, "#ffd93d", -30], [12, 40, "#5ef1d4", 15], [88, 44, "#ff9f43", -15],
  ] as const;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d="M50 0 L20 100 H35 Z" fill="#ffffff" opacity="0.035" />
      <path d="M50 0 L65 100 H80 Z" fill="#ffffff" opacity="0.035" />
      <path d="M50 0 L42 100 H58 Z" fill="#6a57e5" opacity="0.12" />
      {bits.map(([x, y, c, r], i) => (
        <rect key={i} x={x} y={y} width="2.2" height="1.1" rx="0.4" fill={c} transform={`rotate(${r} ${x} ${y})`} />
      ))}
    </svg>
  );
}
