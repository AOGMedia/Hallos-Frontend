import { apiClient } from "@/lib/api/client";
import { call } from "../api";
import type { ClassStatus, Currency, Difficulty, PosterSettings } from "../api";

/**
 * The quiz room: join, read the state, play (hands and answers), and run the
 * game (host and co-hosts). Backend: Hallos-Latest/modules/liveQuiz/room
 * (routes/roomRoutes.js). Every rule is checked on the server; the room only
 * shows what the server says.
 */

export type RoomRole = "host" | "cohost" | "contestant" | "viewer";
export type RoundStatus = "open" | "answering" | "won" | "timed_out" | "skipped";

export interface RoomRound {
  id: string;
  number: number;
  status: RoundStatus;
  text: string;
  options: string[];
  difficulty: Difficulty;
  points: number;
  seconds: number;
  openedAt: string | null;
  deadlineAt: string | null;
  /** Main countdown left while someone answers (frozen). */
  remainingMs: number | null;
  answererId: number | null;
  answerDeadlineAt: string | null;
  winnerId: number | null;
  turnTeamId: string | null;
  openToAll: boolean;
  /** Only once the round has closed. */
  correctIndex?: number;
  answerer?: RoundPerson | null;
  winner?: RoundPerson | null;
}

export interface RoundPerson {
  userId: number;
  name: string;
  teamId: string | null;
}

export interface Hand {
  userId: number;
  name: string;
  teamId: string | null;
  raisedAt: string;
}

export interface BoardPerson {
  rank: number;
  userId: number;
  name: string;
  avatarUrl?: string | null;
  teamId: string | null;
  points: number;
  correct: number;
  answered?: number;
}

export interface BoardTeam {
  id: string;
  name: string;
  badge: string;
  colour: string;
  points: number;
  correct: number;
  rank: number;
  answered?: number;
  members?: number;
}

export interface RunQuestion {
  id: string;
  position: number;
  text: string;
  options: string[];
  correctIndex: number;
  difficulty: Difficulty;
  seconds: number;
}

export interface RoomTeam {
  id: string;
  name: string;
  badge: string;
  colour: string;
}

export interface RoomState {
  id: string;
  status: ClassStatus;
  title: string;
  coverUrl: string | null;
  /** The quiz's poster design (older servers don't send it). */
  poster?: PosterSettings | null;
  /** Whether the room is being recorded (older servers don't send it). */
  recording?: RecordingState;
  kind: "standard" | "competition";
  startsAt: string | null;
  liveAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  sponsor: { name: string; logoUrl: string | null; url: string | null } | null;
  host: { id: number; name: string; avatarUrl: string | null };
  cohosts: Array<{ userId: number; name: string }>;
  answerSeconds: number;
  turnMode: boolean;
  paused: { since: string; reason: "host" | "host_away" } | null;
  progress: { played: number; total: number; pushed: number };
  round: RoomRound | null;
  hands: { queue: Hand[]; total: number };
  contestants: number;
  teams: RoomTeam[];
  leaderboard: { people: BoardPerson[]; teams: BoardTeam[]; me: BoardPerson | null };
  chat: { slowModeSeconds: number; muted: boolean; mutedUserIds?: number[] };
  pointsName: string;
  pointsShort: string;
  me: { userId: number; role: RoomRole; hand: "up" | "down" | "picked" | "done" | null; attempted: boolean; teamId: string | null };
  runSheet?: { current: RunQuestion | null; next: RunQuestion | null; played: number; total: number };
  /** Hosts only: contestants who have come into the room. Push waits for one. */
  playersJoined?: number;
  seq: number;
  serverTime: string;
}

export interface VideoCredentials {
  apiKey: string;
  callType: string;
  callId: string;
  userId: string;
  token: string;
}

export interface JoinResult {
  role: RoomRole;
  seat?: string;
  seatId?: string;
  /** Null before the go-live window, and once the quiz has ended. */
  video: VideoCredentials | null;
  state: RoomState;
  warning?: string | null;
}

export interface Leaderboard {
  people: BoardPerson[];
  teams: BoardTeam[];
  me: BoardPerson | null;
}

export interface Results extends Leaderboard {
  id: string;
  title: string;
  status: ClassStatus;
  endedAt: string | null;
  endReason: string | null;
  played: number;
  total: number;
  podium: BoardPerson[];
  pointsName: string;
  pointsShort: string;
  /** Older servers don't send it. */
  prizes?: Prizes;
  /** The gifts the host sent me (points sent, and my share received). Null when none. */
  giftsFromHost?: { count: number; points: number; received: number } | null;
}

export type PrizeKind = "position" | "per_correct" | "team_pool" | "leftover" | "fees";

export interface PrizeLine {
  kind: PrizeKind;
  position: number | null;
  points: number;
  amount: number;
  fee: number;
  currency: Currency;
}

export interface PrizeWinner {
  userId: number;
  amount: number;
  points: number;
  currency: Currency;
  lines?: PrizeLine[];
}

/**
 * What the quiz paid: 'none' (no rewards), 'pending' (paying out now) or
 * 'paid'. The host also gets their own credits and the summary.
 */
export interface Prizes {
  status: "none" | "pending" | "paid";
  /** The payout failed and the server is retrying it. Older servers don't send it. */
  delayed?: boolean;
  currency?: Currency;
  winners: PrizeWinner[];
  mine: PrizeWinner | null;
  host?: PrizeLine[];
  summary?: {
    currency: Currency;
    held: number;
    prizes: number;
    returned: number;
    winners: number;
    entryFees: Partial<Record<Currency, { host: number; hallos: number; payments: number }>>;
  } | null;
}

export interface QuizGift {
  code: string;
  name: string;
  emoji: string;
  animation: string;
  points: number;
  prices: Record<Currency, number>;
}

export interface GiftCatalogue {
  gifts: QuizGift[];
  currency: Currency;
  balances: Record<Currency, number>;
  pointsName: string;
  pointsShort: string;
  canGift: boolean;
  received?: Array<{ currency: Currency; count: number; amount: number }>;
  /** Hosts only (older servers don't send these): gifting players. */
  canGiftPlayers?: boolean;
  /** The share of a gift the player receives; the rest is Hallos's fee. */
  playerSharePercent?: number;
  customMinPoints?: number;
  customMaxPoints?: number;
  /** What the host has already gifted each player, in points. */
  given?: Array<{ userId: number; count: number; points: number }>;
}

export interface SentGift {
  gift: { id: string; code: string; points: number; amount: number; currency: Currency; to?: number; received?: number };
  replay: boolean;
  balances: Record<Currency, number>;
}

export type RecordMode = "off" | "full" | "manual";
export interface RecordingState {
  mode: RecordMode;
  on: boolean;
  since: string | null;
}

/** A recording file: 'ready' (waiting for the host to save or discard), 'saving', 'saved' or 'failed'. */
export interface Recording {
  id: string | null;
  filename: string;
  status: "ready" | "saving" | "saved" | "failed";
  isPublic: boolean;
  /** Saved copy. */
  url: string | null;
  /** GetStream's link for a preview before saving (expires; read fresh). */
  previewUrl?: string | null;
  startedAt: string | null;
  endedAt: string | null;
  seconds: number | null;
}

export interface RecordingList {
  recording: RecordingState;
  recordings: Recording[];
  /** A file may still be on its way (a minute or two after recording stops). */
  processing: boolean;
  /** GetStream didn't answer: the list may be missing files. */
  unavailable: boolean;
  canSave: boolean;
}

export type ModerationAction = "mute_chat" | "unmute_chat" | "remove" | "slow_mode" | "mute_all";

const room = (id: string, path: string) => `/api/live-quiz/room/${encodeURIComponent(id)}/${path}`;

export const roomApi = {
  join: (id: string) => call<JoinResult>(apiClient.post(room(id, "join"))),
  state: (id: string) => call<RoomState>(apiClient.get(room(id, "state"))),
  heartbeat: (id: string) => call<{ status: ClassStatus; serverTime: string }>(apiClient.post(room(id, "heartbeat"))),
  goLive: (id: string) => call<JoinResult>(apiClient.post(room(id, "go-live"))),
  end: (id: string) => call<{ status: ClassStatus }>(apiClient.post(room(id, "end"))),

  push: (id: string) => call<{ round: string }>(apiClient.post(room(id, "push"))),
  pick: (id: string, userId: number) => call<{ round: string; answererId: number }>(apiClient.post(room(id, "pick"), { userId })),
  skip: (id: string) => call<{ round: string }>(apiClient.post(room(id, "skip"))),
  openToAll: (id: string) => call<{ round: string }>(apiClient.post(room(id, "open-to-all"))),
  pause: (id: string) => call<{ paused: boolean }>(apiClient.post(room(id, "pause"))),
  resume: (id: string) => call<{ paused: boolean }>(apiClient.post(room(id, "resume"))),

  hand: (id: string, up: boolean, seat: string | null) =>
    call<{ round: string; hand: "up" | "down" | "picked" | "done" }>(apiClient.post(room(id, "hand"), { up, seat })),
  answer: (id: string, roundId: string, option: number, seat: string | null) =>
    call<{ correct: boolean; points: number; correctIndex?: number }>(apiClient.post(room(id, "answer"), { roundId, option, seat })),

  leaderboard: (id: string) => call<Leaderboard>(apiClient.get(room(id, "leaderboard"))),
  results: (id: string) => call<Results>(apiClient.get(room(id, "results"))),

  cohost: (id: string, userId: number, on: boolean) => call<{ cohosts: RoomState["cohosts"] }>(apiClient.post(room(id, "cohosts"), { userId, on })),
  moderate: (id: string, body: { action: ModerationAction; userId?: number; seconds?: number }) =>
    call<Record<string, unknown>>(apiClient.post(room(id, "moderate"), body)),

  record: (id: string, body: { action: "start" | "stop" } | { action: "mode"; mode: RecordMode }) =>
    call<RecordingState>(apiClient.post(room(id, "recording"), body)),
  recordings: (id: string) => call<RecordingList>(apiClient.get(room(id, "recordings"))),
  decideRecording: (id: string, filename: string, action: "save" | "discard") =>
    call<RecordingList>(apiClient.post(room(id, "recordings"), { filename, action })),
  shareRecording: (id: string, recordingId: string, on: boolean) =>
    call<Recording>(apiClient.post(room(id, `recordings/${encodeURIComponent(recordingId)}/public`), { public: on })),

  gifts: (id: string) => call<GiftCatalogue>(apiClient.get(room(id, "gifts"))),
  /** The host gifts a player: a gift from the list, or their own amount (code "custom" with points). */
  giftPlayer: (id: string, body: { to: number; code: string; points?: number; idempotencyKey: string }) =>
    call<SentGift>(apiClient.post(room(id, "gifts"), body)),
  sendGift: (id: string, code: string, idempotencyKey: string) =>
    call<{ gift: { id: string; code: string; amount: number; currency: Currency }; replay: boolean; balances: Record<Currency, number> }>(
      apiClient.post(room(id, "gifts"), { code, idempotencyKey }),
    ),
};
