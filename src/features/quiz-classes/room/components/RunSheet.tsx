"use client";

import { memo, useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, Hand, Hourglass, MicOff, Pause, Play, SkipForward, Square, Users } from "lucide-react";
import { tap } from "../../lib/haptics";
import type { RunQuestion } from "../api";
import { useRoom } from "../store";
import { useOthersHere } from "../presence";

export interface RunActions {
  push: () => void;
  pick: (userId: number) => void;
  skip: () => void;
  pause: () => void;
  resume: () => void;
  openToAll: () => void;
  end: () => void;
  muteAll: () => void;
  /** Reads the state again (the host's count of players who came in). */
  refresh?: () => void;
}

const LETTERS = ["A", "B", "C", "D", "E"];

/**
 * The host's controls: the question on air with its answer, the raised hands
 * to pick from, the next question, and Push, Skip, Pause and End. A side panel
 * on desktop; a bottom sheet on phones that folds down to one big button.
 */
export const RunSheet = memo(function RunSheet({
  actions,
  busy,
  variant,
  onRecord,
  recordingOn = false,
}: {
  actions: RunActions;
  busy: boolean;
  variant: "panel" | "sheet";
  /** Phones: Record sits with the host's other controls (the side buttons are full). */
  onRecord?: () => void;
  recordingOn?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const status = useRoom((s) => s.status);
  const role = useRoom((s) => s.me.role);
  const paused = useRoom((s) => s.paused);
  const round = useRoom((s) => s.round);
  const sheet = useRoom((s) => s.runSheet);
  const hands = useRoom((s) => s.hands);
  const teams = useRoom((s) => s.teams);
  const playersJoined = useRoom((s) => s.playersJoined);
  const othersHere = useOthersHere();
  const refresh = actions.refresh;

  // Someone new connected while the server still says nobody has come in: ask again.
  useEffect(() => {
    if (playersJoined === 0 && othersHere && refresh) refresh();
  }, [othersHere, playersJoined, refresh]);

  if (status !== "live" || !sheet) return null;
  // Nobody to play: the server has seen no contestant come in, or nobody but the hosts is connected.
  const nobody = playersJoined === 0 ? "joined" : othersHere === 0 ? "here" : null;

  const active = round && (round.status === "open" || round.status === "answering");
  const lastPlayed = !active && !sheet.next;
  const turnTeam = active && round.turnTeamId && !round.openToAll ? teams.find((t) => t.id === round.turnTeamId) : null;
  const turnHands = turnTeam ? hands.queue.filter((h) => h.teamId === turnTeam.id).length : null;
  const teamOf = (id: string | null) => teams.find((t) => t.id === id);

  const primary = paused ? (
    <Big onClick={actions.resume} busy={busy} icon={<Play className="h-5 w-5" />} label="Resume" />
  ) : active ? (
    <Big onClick={actions.skip} busy={busy} tone="quiet" icon={<SkipForward className="h-5 w-5" />} label="Skip question" />
  ) : lastPlayed ? (
    <Big onClick={actions.end} busy={busy} tone="danger" icon={<Square className="h-5 w-5" />} label="End quiz and show results" />
  ) : nobody ? (
    <WaitingForPlayers why={nobody} />
  ) : (
    <Big onClick={actions.push} busy={busy} icon={<Play className="h-5 w-5" />} label={`Push question ${sheet.next?.position ?? sheet.played + 1}`} />
  );

  const body = (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-white/50">
        <span>
          {sheet.played} of {sheet.total} played
        </span>
        {paused ? <span className="text-[#ffc85c]">Paused</span> : null}
      </div>

      {active && sheet.current ? <QuestionPreview label="On air" question={sheet.current} /> : null}

      {active ? (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Hand className="h-4 w-4 text-[#ffc85c]" aria-hidden /> Hands up · {hands.total}
            </h3>
            {turnTeam && turnHands === 0 ? (
              <button type="button" onClick={actions.openToAll} className="min-h-10 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/15">
                Open to everyone
              </button>
            ) : null}
          </div>
          {round.status === "answering" ? (
            <p className="mb-2 rounded-2xl bg-[#14c877]/15 px-3 py-2 text-sm text-[#4fe3a0]" role="status">
              {round.answerer?.name ?? "Someone"} is answering
            </p>
          ) : null}
          {hands.queue.length ? (
            <ol className="space-y-1.5" aria-label="Raised hands">
              {hands.queue.map((h, i) => {
                const team = teamOf(h.teamId);
                const blocked = Boolean(turnTeam && h.teamId !== turnTeam.id);
                return (
                  <li key={h.userId} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-3 py-2">
                    <span className="w-5 text-center text-xs font-bold tabular-nums text-white/45">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{h.name}</span>
                      {team ? (
                        <span className="text-xs" style={{ color: team.colour }}>
                          {team.name}
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      disabled={busy || round.status !== "open" || Boolean(paused) || blocked}
                      onClick={() => {
                        tap(15);
                        actions.pick(h.userId);
                      }}
                      className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-35"
                    >
                      Pick
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="rounded-2xl border border-dashed border-white/12 px-3 py-4 text-center text-sm text-white/50">No hands yet. They&apos;ll show here in order.</p>
          )}
        </div>
      ) : sheet.next ? (
        <QuestionPreview label="Up next" question={sheet.next} />
      ) : (
        <p className="rounded-2xl bg-[#14c877]/10 px-3 py-3 text-sm text-[#4fe3a0]">That was the last question. End the quiz to show the results.</p>
      )}

      <div className="flex flex-wrap gap-2">
        {!paused ? (
          <Small onClick={actions.pause} icon={<Pause className="h-4 w-4" />} label="Pause" />
        ) : null}
        <Small onClick={actions.muteAll} icon={<MicOff className="h-4 w-4" />} label="Mute all" />
        {onRecord ? (
          <Small
            onClick={onRecord}
            testId="record-button"
            icon={<span className={`h-3 w-3 rounded-full ${recordingOn ? "bg-[#f5313b] motion-safe:animate-pulse" : "border-2 border-[#ff7a80]"}`} aria-hidden />}
            label={recordingOn ? "Recording" : "Record"}
          />
        ) : null}
        {role === "host" && !lastPlayed ? <Small onClick={actions.end} icon={<Square className="h-4 w-4" />} label="End quiz" tone="danger" /> : null}
      </div>
    </div>
  );

  if (variant === "panel") {
    return (
      <aside aria-label="Run sheet" data-testid="run-sheet" className="flex h-full flex-col gap-4 overflow-y-auto rounded-[28px] border border-white/[0.07] bg-[#121726] p-4 text-white">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Users className="h-4 w-4 text-primary" aria-hidden /> Run sheet
        </h2>
        {body}
        <div className="mt-auto">{primary}</div>
      </aside>
    );
  }

  return (
    <section
      aria-label="Run sheet"
      data-testid="run-sheet"
      className="pointer-events-auto rounded-t-[28px] border border-white/[0.08] bg-[#121726]/97 px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-2 text-white shadow-[0_-12px_40px_rgba(0,0,0,0.45)] backdrop-blur"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="mx-auto flex min-h-9 w-full items-center justify-center gap-1 text-xs font-semibold text-white/55"
      >
        {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronUp className="h-4 w-4" aria-hidden />}
        {open ? "Hide run sheet" : `Run sheet · ${hands.total} hand${hands.total === 1 ? "" : "s"} up`}
      </button>
      {open ? <div className="max-h-[42dvh] overflow-y-auto pb-3">{body}</div> : null}
      {primary}
    </section>
  );
});

/** Push held while there's nobody to play: a calm, live-looking wait instead of a dead button. */
function WaitingForPlayers({ why }: { why: "joined" | "here" }) {
  return (
    <div data-testid="waiting-for-players" role="status" className="rounded-2xl border border-[#3ee8ff]/25 bg-[#3ee8ff]/[0.06] p-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3ee8ff]/15 text-[#3ee8ff]">
          <Hourglass className="h-5 w-5 motion-safe:animate-[spin_3s_ease-in-out_infinite]" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-bold">Waiting for players</p>
          <p className="text-[13px] leading-snug text-white/60">
            {why === "joined"
              ? "Nobody has come in to play yet. Push opens as soon as a contestant joins."
              : "Nobody but the hosts is in the room right now. Push opens when a contestant is back."}
          </p>
        </div>
      </div>
      <button type="button" disabled className="mt-3 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-white/[0.06] text-[15px] font-bold text-white/40">
        <Play className="h-5 w-5" aria-hidden /> Push question
      </button>
    </div>
  );
}

function QuestionPreview({ label, question }: { label: string; question: RunQuestion }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-white/45">
        {label} · Q{question.position} · {question.seconds}s
      </p>
      <p className="mt-1 text-[15px] font-medium leading-snug">{question.text}</p>
      <ul className="mt-2 space-y-1">
        {question.options.map((o, i) => (
          <li key={i} className={`flex items-center gap-2 text-sm ${i === question.correctIndex ? "font-semibold text-[#4fe3a0]" : "text-white/65"}`}>
            <span className="w-4 text-xs">{LETTERS[i]}</span>
            <span className="min-w-0 flex-1">{o}</span>
            {i === question.correctIndex ? <Check className="h-4 w-4" aria-label="Correct answer" /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Big({ onClick, busy, icon, label, tone = "primary" }: { onClick: () => void; busy: boolean; icon: React.ReactNode; label: string; tone?: "primary" | "danger" | "quiet" }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        tap();
        onClick();
      }}
      className={`flex min-h-[54px] w-full touch-manipulation items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-bold text-white transition active:scale-[0.99] disabled:opacity-50 motion-reduce:transform-none ${
        tone === "danger" ? "bg-[#f5313b] hover:bg-[#f5313b]/90" : tone === "quiet" ? "bg-white/10 hover:bg-white/15" : "bg-primary hover:bg-primary/90"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function Small({ onClick, icon, label, tone, testId }: { onClick: () => void; icon: React.ReactNode; label: string; tone?: "danger"; testId?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => {
        tap();
        onClick();
      }}
      className={`flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition ${
        tone === "danger" ? "bg-[#f5313b]/15 text-[#ff7a80] hover:bg-[#f5313b]/25" : "bg-white/[0.08] text-white/85 hover:bg-white/[0.14]"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
