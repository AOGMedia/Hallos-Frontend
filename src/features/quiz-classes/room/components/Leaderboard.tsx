"use client";

import { memo, useEffect, useRef, useState } from "react";
import { roomApi, type BoardPerson, type Leaderboard as Board } from "../api";
import { useRoom } from "../store";
import { SCORE_SHORT } from "../score";
import { EmptyScene } from "../../components/EmptyScene";
import { ArenaPanel, ArenaRank, ArenaRow } from "../../components/Arena";

/**
 * Rank, name and team, answered, correct and points, with Individuals and
 * Teams tabs. The room keeps the top few live; the full table is fetched when
 * it's open (and again when scores change). Your own row stays pinned at the
 * bottom while it's off screen.
 */
export const Leaderboard = memo(function Leaderboard({ id, compact = false }: { id: string; compact?: boolean }) {
  const kind = useRoom((s) => s.kind);
  const live = useRoom((s) => s.leaderboard);
  const teams = useRoom((s) => s.teams);
  const myId = useRoom((s) => s.me.userId);
  const title = useRoom((s) => s.title);
  const short = SCORE_SHORT;
  const [tab, setTab] = useState<"people" | "teams">("people");
  const [full, setFull] = useState<Board | null>(null);
  const myRow = useRef<HTMLLIElement>(null);
  const [myRowVisible, setMyRowVisible] = useState(true);

  // Fetch the full table, then again (gently) whenever the live top changes.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      () => {
        roomApi
          .leaderboard(id)
          .then((board) => !cancelled && setFull(board))
          .catch(() => {});
      },
      full ? 800 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch when the live board changes, not on our own result
  }, [id, live]);

  useEffect(() => {
    const el = myRow.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setMyRowVisible(entry.isIntersecting), { threshold: 0.6 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [full, tab]);

  const people: BoardPerson[] = full?.people ?? live.people;
  const me = full?.me ?? live.me;
  const teamRows = full?.teams ?? live.teams;
  const teamOf = (teamId: string | null) => teams.find((t) => t.id === teamId);

  return (
    <div className="flex h-full min-h-0 flex-col text-white" data-testid="leaderboard">
      {kind === "competition" ? (
        <div role="tablist" aria-label="Leaderboard" className="mb-3 grid grid-cols-2 gap-1 rounded-full bg-white/[0.06] p-1">
          {(["people", "teams"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-10 rounded-full text-sm font-semibold transition ${tab === t ? "bg-white text-[#121726]" : "text-white/70 hover:text-white"}`}
            >
              {t === "people" ? "Individuals" : "Teams"}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "teams" && kind === "competition" ? (
        <TeamBar rows={teamRows} />
      ) : null}

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <ArenaPanel
          tag="Live rankings"
          kicker={title}
          title={tab === "people" ? `Top ${Math.min(people.length || 10, compact ? 10 : people.length || 10)}` : "Team"}
          accent={tab === "people" ? "Players" : "Standings"}
          pointsLabel={short}
          columns={tab === "people" ? people.length > 0 : teamRows.length > 0}
        >
          {tab === "people" ? (
            people.length ? (
              <ol className="space-y-1.5" aria-label="Individuals">
                {people.slice(0, compact ? 10 : undefined).map((p) => {
                  const team = teamOf(p.teamId);
                  const mine = p.userId === myId;
                  return (
                    <ArenaRow
                      key={p.userId}
                      rowRef={mine ? myRow : undefined}
                      rank={p.rank}
                      name={p.name}
                      you={mine}
                      avatarUrl={p.avatarUrl}
                      sub={
                        <>
                          {team ? <span style={{ color: team.colour }}>{team.name} · </span> : null}
                          {p.correct}/{p.answered ?? p.correct} correct
                        </>
                      }
                      points={p.points}
                      short={short}
                      correct={p.correct}
                      answered={p.answered ?? p.correct}
                    />
                  );
                })}
              </ol>
            ) : (
              <EmptyScene kind="no-contestants" layout="inline" heading="p" title="No scores yet" text="Points show here as answers come in." />
            )
          ) : (
            <ol className="space-y-1.5" aria-label="Teams">
              {teamRows.map((t) => (
                <ArenaRow key={t.id} rank={t.rank} name={t.name} dot={t.colour} points={t.points} short={short} />
              ))}
            </ol>
          )}
        </ArenaPanel>
        {tab === "people" && me && !myRowVisible ? (
          <div className="sticky bottom-0 mt-2 flex items-center gap-3 rounded-2xl bg-primary px-3 py-2 shadow-[0_-8px_20px_rgba(0,0,0,0.35)]" data-testid="my-rank">
            <ArenaRank rank={me.rank} />
            <span className="flex-1 text-[15px] font-semibold">You</span>
            <span className="text-[15px] font-bold tabular-nums">
              {me.points}
              <span className="ml-1 text-xs font-medium text-white/70">{short}</span>
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
});

/** Head-to-head bar: each team's share of the points, in its colour. */
function TeamBar({ rows }: { rows: Board["teams"] }) {
  const total = rows.reduce((sum, t) => sum + t.points, 0);
  if (rows.length < 2) return null;
  return (
    <div className="mb-3" aria-hidden>
      <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
        {rows.map((t) => (
          <div
            key={t.id}
            className="h-full origin-left transition-[flex-grow] duration-500 motion-reduce:transition-none"
            style={{ flexGrow: total ? Math.max(t.points, 0.0001) : 1, flexBasis: 0, backgroundColor: t.colour }}
          />
        ))}
      </div>
    </div>
  );
}
