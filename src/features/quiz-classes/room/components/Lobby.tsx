"use client";

import { memo, useEffect, useState, type ReactNode } from "react";
import { Clock, Radio, Users } from "lucide-react";
import { SceneArt } from "../../components/EmptyScene";
import { useRoom } from "../store";

/**
 * Before the host goes live: a countdown to the start, who's registered, the
 * teams and the rules. The host gets Go live once the window opens.
 */
export const Lobby = memo(function Lobby({
  onGoLive,
  goLiveBusy,
  canGoLive,
  check,
}: {
  onGoLive: () => void;
  goLiveBusy: boolean;
  /** The go-live window is open (the room's call exists). */
  canGoLive: boolean;
  /** Camera and mic check, when the room has video. */
  check?: ReactNode;
}) {
  const title = useRoom((s) => s.title);
  const coverUrl = useRoom((s) => s.coverUrl);
  const host = useRoom((s) => s.host);
  const role = useRoom((s) => s.me.role);
  const startsAt = useRoom((s) => s.startsAt);
  const contestants = useRoom((s) => s.contestants);
  const teams = useRoom((s) => s.teams);
  const answerSeconds = useRoom((s) => s.answerSeconds);
  const total = useRoom((s) => s.progress.total);
  const left = useCountdownTo(startsAt);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 pb-10 pt-4 text-white" data-testid="lobby">
      <div className="overflow-hidden rounded-[28px] border border-white/[0.07] bg-[#161c2b]">
        <div className="relative aspect-[16/9] w-full bg-[#0f1422]">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers come from our own upload storage
            <img src={coverUrl} alt="" className="h-full w-full object-cover" fetchPriority="high" />
          ) : (
            <SceneArt kind="no-quizzes" className="mx-auto h-full w-auto py-4" />
          )}
        </div>
        <div className="space-y-1 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Quiz class · {host.name}</p>
          <h1 className="text-2xl font-bold leading-tight">{title}</h1>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-sm text-white/65">
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden />
              {left ? `Starts in ${left}` : "Starting any moment"}
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="h-4 w-4" aria-hidden />
              {contestants} registered
            </span>
          </div>
        </div>
      </div>

      {role === "host" ? (
        <div className="rounded-[28px] border border-white/[0.07] bg-[#161c2b] p-5">
          <h2 className="text-[17px] font-semibold">You&apos;re the host</h2>
          <p className="mt-1 text-sm text-white/60">
            {canGoLive ? "Everyone in the lobby sees you the moment you go live." : "Go live opens 30 minutes before the start. Get your questions ready."}
          </p>
          {contestants === 0 ? <p className="mt-2 text-sm text-[#ffc85c]">Nobody has registered yet. You can still go live.</p> : null}
          <button
            type="button"
            data-testid="go-live"
            disabled={!canGoLive || goLiveBusy}
            onClick={onGoLive}
            className="mt-4 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#f5313b] text-[16px] font-bold text-white transition hover:bg-[#f5313b]/90 disabled:opacity-40"
          >
            <Radio className="h-5 w-5" aria-hidden />
            {goLiveBusy ? "Going live…" : "Go live"}
          </button>
        </div>
      ) : (
        <p className="rounded-2xl bg-white/[0.05] px-4 py-3 text-center text-[15px] text-white/80" role="status">
          {role === "contestant" ? "You're in. Stay here: the quiz starts when the host goes live." : "You're watching. The quiz starts when the host goes live."}
        </p>
      )}

      {check}

      {teams.length ? (
        <section aria-labelledby="lobby-teams">
          <h2 id="lobby-teams" className="mb-2 text-sm font-semibold text-white/80">
            Teams
          </h2>
          <ul className="flex flex-wrap gap-2">
            {teams.map((t) => (
              <li key={t.id} className="flex min-h-10 items-center gap-2 rounded-full bg-white/[0.06] px-3 text-sm font-medium">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.colour }} />
                {t.name}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="lobby-rules" className="rounded-[28px] border border-white/[0.07] bg-[#161c2b] p-5">
        <h2 id="lobby-rules" className="text-[17px] font-semibold">
          How it works
        </h2>
        <ol className="mt-3 space-y-3 text-[15px] text-white/80">
          {[
            `${total} questions, one at a time. Tap Raise hand when you know the answer.`,
            `The host picks hands in order. You get ${answerSeconds} seconds to answer.`,
            "Right answers earn points by difficulty. Wrong answers cost nothing.",
            "One try per question, so make it count.",
          ].map((rule, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">{i + 1}</span>
              <span>{rule}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
});

/** "2h 05m", "4m 09s"; null once the start time has passed. */
function useCountdownTo(iso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!iso) return null;
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}
