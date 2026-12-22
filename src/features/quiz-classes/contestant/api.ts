import { apiClient } from "@/lib/api/client";
import { call } from "../api";
import type { ClassStatus, Currency, Rewards } from "../api";

/**
 * Quiz classes, the contestant's side: find a quiz, register (free, wallet or
 * card), come back from card checkout, see what you registered for.
 * Backend: Hallos-Latest/modules/liveQuiz (routes/contestantRoutes.js).
 */

export type Method = "free" | "wallet" | "card";

export interface QuizCard {
  id: string;
  /** Older servers don't send it. */
  poster?: import("../api").PosterSettings | null;
  status: ClassStatus;
  title: string;
  coverUrl: string | null;
  kind: "standard" | "competition";
  currency: Currency;
  startsAt: string;
  durationMinutes: number;
  pricePoints: number;
  rewardPoints: number;
  questionCount: number;
  registered: number;
  maxContestants: number;
  host: { id: number; name: string; avatarUrl: string | null };
  sponsor: { name: string; logoUrl: string | null; url: string | null } | null;
  /** What prices and prizes are counted in, e.g. "MP" (Morgan Points). Older servers don't send it. */
  pointsShort?: string;
  /** Set when this quiz is an episode of a repeating show. */
  series?: { showId: string; episode: number } | null;
}

/** "Last week's winners" on the quiz classes page: prizes won, in points (MP), never scores. */
export interface RecentWinners {
  days: number;
  pointsShort?: string;
  items: Array<{ rank: number; userId: number; name: string; avatarUrl: string | null; points: number; quizzes: number }>;
}

export interface SeasonRow {
  rank: number;
  userId: number;
  name: string;
  avatarUrl: string | null;
  points: number;
  correct: number;
  episodes: number;
}

/** A repeating show's page: its episodes, the season so far, and joining every upcoming episode. */
export interface ShowPage {
  id: string;
  title: string;
  description: string;
  coverUrl: string | null;
  kind: "standard" | "competition";
  currency: Currency;
  host: QuizCard["host"];
  sponsor: QuizCard["sponsor"];
  teams: Array<{ id: string; name: string; badge: string; colour: string; cap: number | null }>;
  episodes: Array<QuizCard & { number: number; registeredByMe: boolean; fees: Record<Currency, { amount: number; card: boolean }> | null }>;
  season: { episodesPlayed: number; people: SeasonRow[]; me: SeasonRow | null };
  joinAll: { count: number; pricePoints: number; fees: Record<Currency, { amount: number }> | null };
  pointsName?: string;
  pointsShort?: string;
  isHost: boolean;
}

export interface JoinAllResult {
  registered: Array<{ id: string; number: number; startsAt: string }>;
  skipped: Array<{ id: string; number: number; startsAt: string; reason: string }>;
  charged: { amount: number; currency: Currency } | null;
}

export interface Registration {
  id: string;
  status: "pending" | "confirmed" | "cancelled";
  method: Method;
  team: { id: string; name: string; colour: string } | null;
  payment: { status: string; amount: number; currency: Currency; refundReason: string | null } | null;
  registeredAt: string | null;
  cancelledAt: string | null;
  isTest: boolean;
}

export interface PublicTeam {
  id: string;
  name: string;
  badge: string;
  colour: string;
  cap: number | null;
  members: number;
}

export interface QuizPage extends QuizCard {
  description: string;
  points: { easy: number; medium: number; hard: number };
  turnMode: boolean;
  rewards: Rewards;
  teams: PublicTeam[];
  joiningTeam: { id: string; name: string; colour: string } | null;
  /** Recordings the host saved and shared, once it's over (older servers don't send it). */
  replays?: Array<{ id: string; url: string; startedAt: string | null; seconds: number | null }>;
  isHost: boolean;
  registration: Registration | null;
  pointsName?: string;
  pointsShort?: string;
  /** The entry fee in each currency; card: whether a card can pay that much. Null when free. */
  fees?: Record<Currency, { amount: number; card: boolean }> | null;
}

export interface MyQuiz {
  id: string;
  title: string;
  coverUrl: string | null;
  kind: "standard" | "competition";
  status: ClassStatus;
  startsAt: string;
  durationMinutes: number;
  registration: { id: string; status: "confirmed" | "cancelled"; method: Method; registeredAt: string | null };
  team: { name: string; colour: string } | null;
}

export interface RegisterInput {
  method?: Exclude<Method, "free">;
  currency?: Currency;
  teamId?: string;
  teamToken?: string;
}

export type RegisterResult = { status: "confirmed"; registration: Registration } | { status: "checkout"; url: string };

const BASE = "/api/live-quiz";
const id = (value: string) => encodeURIComponent(value);

export const contestantKeys = {
  all: ["quiz-classes", "contestant"] as const,
  list: () => [...contestantKeys.all, "list"] as const,
  page: (quizId: string, team: string | null) => [...contestantKeys.all, "page", quizId, team ?? ""] as const,
  mine: () => [...contestantKeys.all, "mine"] as const,
  contestants: (quizId: string) => [...contestantKeys.all, "contestants", quizId] as const,
  show: (showId: string) => [...contestantKeys.all, "show", showId] as const,
  winners: () => [...contestantKeys.all, "winners"] as const,
};

export const contestantApi = {
  list: () => call<{ items: QuizCard[] }>(apiClient.get(`${BASE}/public/classes`, { params: { limit: 50 } })).then((d) => d.items),
  page: (quizId: string, team: string | null) =>
    call<QuizPage>(apiClient.get(`${BASE}/public/classes/${id(quizId)}`, { params: team ? { team } : undefined })),
  register: (quizId: string, input: RegisterInput) => call<RegisterResult>(apiClient.post(`${BASE}/classes/${id(quizId)}/register`, input)),
  verify: (reference: string) => call<Registration | null>(apiClient.post(`${BASE}/registrations/verify`, { reference })),
  leave: (quizId: string) => call<Registration | null>(apiClient.delete(`${BASE}/classes/${id(quizId)}/registration`)),
  mine: () => call<{ items: MyQuiz[] }>(apiClient.get(`${BASE}/registrations/mine`)).then((d) => d.items),

  /** The top prize winners of the last week. Null on an older server, which has no such list. */
  winners: () =>
    call<RecentWinners>(apiClient.get(`${BASE}/public/winners`)).catch((e: unknown) => {
      if ((e as { status?: number })?.status === 404) return null;
      throw e;
    }),

  /** A repeating show, and joining every upcoming episode at once (wallet or free only). */
  show: (showId: string) => call<ShowPage>(apiClient.get(`${BASE}/public/shows/${id(showId)}`)),
  registerAll: (showId: string, input: { currency?: Currency; teamId?: string }) =>
    call<JoinAllResult>(apiClient.post(`${BASE}/shows/${id(showId)}/register-all`, input)),

  /** The host's list of who registered (names and teams only). */
  contestants: (quizId: string) =>
    call<{ items: Array<{ id: string; userId: number; name: string; method: Method; team: { name: string; colour: string } | null; registeredAt: string | null }> }>(
      apiClient.get(`${BASE}/classes/${id(quizId)}/registrations`),
    ).then((d) => d.items),
};
