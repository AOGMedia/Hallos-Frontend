import { isAxiosError } from "axios";
import { apiClient } from "@/lib/api/client";
import { friendlyErrorMessage } from "@/features/network/friendlyError";

/**
 * Quiz classes, the host's side: build a live quiz, send it for review, pay
 * its rewards. Backend: Hallos-Latest/modules/liveQuiz (/api/live-quiz).
 */

export type Difficulty = "easy" | "medium" | "hard";
export type Currency = "NGN" | "USD";
export type ClassStatus =
  | "draft"
  | "in_review"
  | "changes_requested"
  | "rejected"
  | "awaiting_funds"
  | "open"
  | "live"
  | "ended"
  | "cancelled";

export interface Limits {
  questionsMin: number;
  questionsMax: number;
  secondsDefault: number;
  secondsMin: number;
  secondsMax: number;
  answerSeconds: number;
  prizePositionsMax: number;
  teamsMax: number;
  contestantsMax: number;
  liveMaxMinutes: number;
  pointsMax: number;
  points: Record<Difficulty, number>;
  priceMin: number;
  priceMax: number;
  rewardTotalMax: number;
  noticeHours: number;
  fundDeadlineHours: number;
}

export interface QuizConfig {
  enabled: boolean;
  canHost: boolean;
  pointsName: string;
  pointsShort: string;
  pointValue: Record<Currency, number>;
  /** Hallos's share, in percent: of paid entry fees, and of prizes. Older servers don't send it. */
  fees?: { entry: number; rewards: number };
  limits: Limits;
}

export interface Question {
  /** Only on saved questions; new ones get an id when the quiz is saved. */
  id?: string;
  source: "host" | "pool";
  poolQuestionId: string | null;
  text: string;
  options: string[];
  correctIndex: number;
  difficulty: Difficulty;
  categoryId: string | null;
  subjectId: string | null;
  topicId: string | null;
  seconds: number;
}

export interface Team {
  id?: string;
  name: string;
  badge: string;
  colour: string;
  cap: number | null;
}

export interface Rewards {
  positions: number[];
  perCorrect: number;
  teamPool: number;
}

export interface Sponsor {
  name: string;
  logoUrl: string | null;
  url: string | null;
}

/** Everything the builder edits and saves in one go. */
/** How the quiz's card looks on the quiz classes page. */
export interface PosterSettings {
  /** "auto": we pick one of the five from the quiz id. */
  style: "auto" | "bubble" | "arcade" | "sports" | "neon" | "comic";
  /** The cover picture already shows the title: don't print it again. */
  hideTitle: boolean;
}

export interface Draft {
  title: string;
  description: string;
  coverUrl: string | null;
  /** Older servers don't send it. */
  poster?: PosterSettings | null;
  kind: "standard" | "competition";
  currency: Currency;
  sponsor: Sponsor | null;
  startsAt: string | null;
  durationMinutes: number;
  maxContestants: number;
  pricePoints: number;
  points: Record<Difficulty, number>;
  answerSeconds: number;
  turnMode: boolean;
  teams: Team[];
  questions: Question[];
  rewards: Rewards;
}

export interface Money {
  amount: number;
  currency: Currency;
}

export interface QuizClass extends Draft {
  id: string;
  status: ClassStatus;
  version: number;
  rewardPoints: number;
  rewardCost: Money;
  hold: (Money & { points: number; heldAt: string }) | null;
  walletBalance: Money;
  fundDeadline: string | null;
  review: { reason: string | null; notes: Array<{ position: number; text: string; note: string }>; reviewedAt: string | null };
  submittedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Set when a save sent an approved quiz back to review. */
  notice?: string;
  /** Set when the host archived it. Older servers don't send it. */
  archivedAt?: string | null;
  /** Once approved: how many registered, the public link, and a join link per team. */
  registrations?: { confirmed: number };
  shareUrl?: string | null;
  teamLinks?: Array<{ teamId: string; name: string; url: string }>;
  /** The show this quiz belongs to and its other episodes. */
  series?: Series;
}

export type RepeatEvery = "day" | "week" | "fortnight" | "month";

export interface SeriesEpisode {
  id: string;
  number: number;
  status: ClassStatus;
  startsAt: string | null;
  questionCount: number;
}

export interface Series {
  showId: string;
  number: number;
  isSeries: boolean;
  /** True once another episode is approved: title, cover, teams and the rest can't change. */
  sharedLocked: boolean;
  episodesMax: number;
  episodes: SeriesEpisode[];
}

export interface QuizSummary {
  id: string;
  status: ClassStatus;
  title: string;
  coverUrl: string | null;
  kind: "standard" | "competition";
  currency: Currency;
  startsAt: string | null;
  pricePoints: number;
  questionCount: number;
  rewardPoints: number;
  updatedAt: string;
  /** For the cards. Older servers don't send these. */
  poster?: PosterSettings | null;
  maxContestants?: number;
  registered?: number;
  /** Set when the host archived it (finished quizzes only). */
  archivedAt?: string | null;
  /** Set when the quiz is an episode of a repeating show. */
  showId?: string;
  episode?: number;
}

export interface PoolItem {
  id: string;
  text: string;
  options: string[];
  difficulty: Difficulty;
  category: { id: string; name: string };
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
}

export interface PoolCategory {
  id: string;
  name: string;
  questionCount: number;
  subjects: Array<{ id: string; name: string; questionCount: number; topics: Array<{ id: string; name: string; questionCount: number }> }>;
}

export interface ImportRow {
  line: number;
  question: string;
  options: string[];
  correct: string;
  difficulty: string;
  category: string;
  subject: string;
  topic: string;
}

/** What the server said was wrong, ready to show. `field` points at the input; `problems` lists everything. */
export class QuizApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly field: string | null,
    readonly details: Record<string, unknown> | null,
  ) {
    super(message);
  }
  get problems(): Array<{ field: string; message: string }> {
    const list = this.details?.problems;
    return Array.isArray(list) ? (list as Array<{ field: string; message: string }>) : [];
  }
}

function toError(error: unknown): QuizApiError {
  if (isAxiosError(error) && error.response) {
    const data = (error.response.data ?? {}) as { field?: string; details?: Record<string, unknown> };
    return new QuizApiError(friendlyErrorMessage(error), error.response.status, data.field ?? null, data.details ?? null);
  }
  return new QuizApiError(friendlyErrorMessage(error), null, null, null);
}

/** Unwraps the { success, data } envelope; failures become a QuizApiError. */
export async function call<T>(request: Promise<{ data: { data: T } }>): Promise<T> {
  try {
    return (await request).data.data;
  } catch (error) {
    throw toError(error);
  }
}

const BASE = "/api/live-quiz";

export const quizKeys = {
  all: ["quiz-classes"] as const,
  config: () => [...quizKeys.all, "config"] as const,
  mine: () => [...quizKeys.all, "mine"] as const,
  one: (id: string) => [...quizKeys.all, "one", id] as const,
  pool: (params: Record<string, string | number>) => [...quizKeys.all, "pool", params] as const,
  taxonomy: () => [...quizKeys.all, "taxonomy"] as const,
};

export const quizApi = {
  config: () => call<QuizConfig>(apiClient.get(`${BASE}/config`)),
  mine: () => call<{ items: QuizSummary[] }>(apiClient.get(`${BASE}/classes/mine`)).then((d) => d.items),
  get: (id: string) => call<QuizClass>(apiClient.get(`${BASE}/classes/${encodeURIComponent(id)}`)),
  create: (draft: Draft) => call<QuizClass>(apiClient.post(`${BASE}/classes`, draft)),
  save: (id: string, draft: Draft, version: number) =>
    call<QuizClass>(apiClient.put(`${BASE}/classes/${encodeURIComponent(id)}`, { ...draft, version })),
  remove: (id: string) => call<{ id: string }>(apiClient.delete(`${BASE}/classes/${encodeURIComponent(id)}`)),
  submit: (id: string, version: number) => call<QuizClass>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/submit`, { version })),
  withdraw: (id: string) => call<QuizClass>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/withdraw`, {})),
  fund: (id: string) => call<QuizClass>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/fund`, {})),
  cancel: (id: string, reason?: string) =>
    call<QuizClass>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/cancel`, { reason: reason || undefined })),
  archive: (id: string, on: boolean) =>
    call<QuizClass>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/${on ? "archive" : "unarchive"}`, {})),
  runAgain: (id: string) => call<QuizClass>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/run-again`, {})),
  addEpisodes: (id: string, body: { every: RepeatEvery; count: number }) =>
    call<{ created: string[]; series: Series }>(apiClient.post(`${BASE}/classes/${encodeURIComponent(id)}/episodes`, body)),

  pool: (params: Record<string, string | number>) =>
    call<{ items: PoolItem[]; pagination: { page: number; totalPages: number; total: number } }>(apiClient.get(`${BASE}/pool`, { params })),
  taxonomy: () => call<PoolCategory[]>(apiClient.get(`${BASE}/pool/taxonomy`)),
  pick: (ids: string[]) => call<{ questions: Question[] }>(apiClient.post(`${BASE}/pool/pick`, { ids })).then((d) => d.questions),
  checkImport: (rows: ImportRow[]) =>
    call<{ questions: Question[]; errors: Array<{ line: number; field: string; message: string }> }>(apiClient.post(`${BASE}/questions/check`, { rows })),
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return call<{ url: string }>(
      apiClient.post(`${BASE}/uploads/image`, form, { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 }),
    ).then((d) => d.url);
  },
};
