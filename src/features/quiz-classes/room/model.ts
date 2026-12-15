import type { BoardPerson, BoardTeam, Hand, RoomRound, RoomState, RoundPerson } from "./api";

/**
 * How the room's state changes with each quiz event. Pure: no React, no
 * network. The server sends every event with a sequence number; an event that
 * skips ahead means one was missed, so the caller fetches the full state.
 */

/** Sent by the server, from this identity only. Anything else is ignored. */
export const QUIZ_EVENT = "hallos.quiz";
export const SYSTEM_USER_ID = "hallos-system";

export type QuizEvent = { kind: typeof QUIZ_EVENT; type: string; episodeId: string; seq: number; serverTime: string } & Record<string, unknown>;

export function isQuizEvent(payload: unknown, senderId: string | undefined, episodeId: string): payload is QuizEvent {
  const p = payload as Partial<QuizEvent> | undefined;
  return Boolean(p && p.kind === QUIZ_EVENT && senderId === SYSTEM_USER_ID && p.episodeId === episodeId && typeof p.seq === "number");
}

export interface Applied {
  state: RoomState;
  /** The event skipped ahead (or needs data it doesn't carry): fetch the full state. */
  refetch: boolean;
  /** This device was replaced by a newer one for the same contestant. */
  replaced?: boolean;
  /** This person was removed from the room. */
  removed?: boolean;
}

const closeRound = (round: RoomRound | null, roundId: unknown, patch: Partial<RoomRound>): RoomRound | null =>
  round && round.id === roundId ? { ...round, answerer: null, answererId: null, answerDeadlineAt: null, deadlineAt: null, remainingMs: null, ...patch } : round;

export function applyEvent(state: RoomState, event: QuizEvent, { seatId }: { seatId?: string | null } = {}): Applied {
  if (event.seq <= state.seq) return { state, refetch: false };
  const gap = event.seq > state.seq + 1;
  const me = state.me;
  const next: RoomState = { ...state, seq: event.seq, serverTime: event.serverTime };
  let refetch = gap;
  let replaced = false;
  let removed = false;
  const round = state.round;
  const sameRound = round && round.id === event.roundId;

  switch (event.type) {
    case "live":
      next.status = "live";
      next.liveAt = String(event.liveAt ?? event.serverTime);
      break;
    case "round_opened": {
      next.round = event.round as RoomRound;
      next.hands = { queue: [], total: 0 };
      next.me = { ...me, hand: null, attempted: false };
      next.progress = { ...state.progress, pushed: state.progress.pushed + 1 };
      // The host's run sheet needs the next question: the state has it.
      if (me.role === "host" || me.role === "cohost") refetch = true;
      break;
    }
    case "hands":
      if (sameRound) next.hands = { queue: (event.queue as Hand[]) ?? [], total: Number(event.total ?? 0) };
      break;
    case "answering": {
      if (!sameRound) {
        refetch = true;
        break;
      }
      const answerer = event.answerer as RoundPerson;
      next.round = {
        ...round!,
        status: "answering",
        answerer,
        answererId: answerer.userId,
        answerDeadlineAt: String(event.answerDeadlineAt),
        remainingMs: Number(event.remainingMs ?? 0),
        deadlineAt: null,
      };
      if (answerer.userId === me.userId) next.me = { ...me, hand: "picked" };
      break;
    }
    case "answer_wrong":
      if (!sameRound) {
        refetch = true;
        break;
      }
      next.round = { ...round!, status: "open", answerer: null, answererId: null, answerDeadlineAt: null, remainingMs: null, deadlineAt: (event.deadlineAt as string) ?? null };
      if (event.userId === me.userId) next.me = { ...me, hand: "done", attempted: true };
      break;
    case "round_won":
      if (!sameRound) {
        refetch = true;
        break;
      }
      next.round = closeRound(round, event.roundId, {
        status: "won",
        winner: event.winner as RoundPerson,
        winnerId: (event.winner as RoundPerson).userId,
        correctIndex: Number(event.correctIndex),
      });
      next.progress = { ...state.progress, played: state.progress.played + 1 };
      break;
    case "round_timed_out":
    case "round_skipped":
      if (!sameRound) {
        refetch = true;
        break;
      }
      next.round = closeRound(round, event.roundId, {
        status: event.type === "round_timed_out" ? "timed_out" : "skipped",
        correctIndex: Number(event.correctIndex),
      });
      next.progress = { ...state.progress, played: state.progress.played + 1 };
      break;
    case "paused":
      next.paused = { since: event.serverTime, reason: (event.reason as "host" | "host_away") ?? "host" };
      break;
    case "resumed":
      next.paused = null;
      if (round) next.round = { ...round, deadlineAt: (event.deadlineAt as string) ?? round.deadlineAt, answerDeadlineAt: (event.answerDeadlineAt as string) ?? round.answerDeadlineAt };
      break;
    case "open_to_all":
      if (sameRound) next.round = { ...round!, openToAll: true };
      break;
    case "leaderboard": {
      const people = (event.people as BoardPerson[]) ?? [];
      const mine = people.find((p) => p.userId === me.userId);
      next.leaderboard = { people, teams: (event.teams as BoardTeam[]) ?? [], me: mine ?? state.leaderboard.me };
      // My own row isn't in the top few: it changed if I just scored, so fetch it.
      if (!mine && me.role === "contestant" && round?.winnerId === me.userId) refetch = true;
      break;
    }
    case "recording":
      next.recording = event.recording as RoomState["recording"];
      break;
    case "cohosts": {
      const cohosts = (event.cohosts as RoomState["cohosts"]) ?? [];
      next.cohosts = cohosts;
      const isCohost = cohosts.some((c) => c.userId === me.userId);
      if (isCohost && me.role !== "cohost") next.me = { ...me, role: "cohost", hand: null };
      if (!isCohost && me.role === "cohost") refetch = true;
      if (isCohost || me.role === "cohost") refetch = true; // the run sheet
      break;
    }
    case "moderation": {
      const action = event.action as string;
      const target = event.userId as number | undefined;
      if (action === "slow_mode") next.chat = { ...state.chat, slowModeSeconds: Number(event.seconds ?? 0) };
      if (action === "mute_chat" || action === "unmute_chat") {
        const muted = action === "mute_chat";
        const list = new Set(state.chat.mutedUserIds ?? []);
        if (target != null) {
          if (muted) list.add(target);
          else list.delete(target);
        }
        next.chat = { ...state.chat, muted: target === me.userId ? muted : state.chat.muted, mutedUserIds: [...list] };
      }
      if (action === "remove" && target === me.userId) removed = true;
      if (action === "remove" && target != null) {
        const list = new Set(state.chat.mutedUserIds ?? []);
        list.add(target);
        next.chat = { ...next.chat, mutedUserIds: [...list] };
      }
      break;
    }
    case "seat":
      if (event.userId === me.userId && seatId && event.seatId !== seatId) {
        replaced = true;
        next.me = { ...me, role: "viewer", hand: null };
      }
      break;
    case "ended":
      next.status = "ended";
      next.endReason = (event.reason as string) ?? null;
      next.paused = null;
      break;
    case "cancelled":
      next.status = "cancelled";
      next.paused = null;
      break;
    case "gift":
      // A moment, not state: the gift overlay plays it (store.onEvent).
      break;
    default:
      // A newer server event this page doesn't know yet: the state has it.
      refetch = true;
  }
  return { state: next, refetch, replaced, removed };
}

/** The server clock, from the last time the server told us the time. */
export function clockOffset(serverTime: string, receivedAt = Date.now()): number {
  const server = Date.parse(serverTime);
  return Number.isFinite(server) ? server - receivedAt : 0;
}

/** Milliseconds left until `deadline`, on the server's clock. */
export function msLeft(deadline: string | null | undefined, offsetMs: number, now = Date.now()): number {
  if (!deadline) return 0;
  return Math.max(0, Date.parse(deadline) - (now + offsetMs));
}

/** What a contestant can do with the current question. */
export function myTurn(state: RoomState): "raise" | "lower" | "answer" | "wait" | "done" | "watch" {
  const { me, round } = state;
  if (me.role !== "contestant" || !round || state.paused) return "watch";
  if (round.status !== "open" && round.status !== "answering") return "watch";
  if (round.status === "answering" && round.answererId === me.userId) return "answer";
  if (me.attempted || me.hand === "done") return "done";
  if (me.hand === "up") return "lower";
  if (me.hand === "picked") return "wait";
  return "raise";
}

export const isRunner = (state: RoomState) => state.me.role === "host" || state.me.role === "cohost";
