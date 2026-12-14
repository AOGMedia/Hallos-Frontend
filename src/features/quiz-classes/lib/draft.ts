import type { ClassStatus, Currency, Draft, Limits, QuizClass, QuizConfig } from "../api";

/**
 * The builder's draft and the checks that guide the host step by step. Pure
 * functions: no React, no network. The server checks everything again (see
 * Hallos-Latest/modules/liveQuiz/rules/quizClass.js); these only make the
 * same problems visible before the host taps Submit.
 */

export const STEPS = [
  { key: "basics", label: "Basics" },
  { key: "format", label: "Format" },
  { key: "questions", label: "Questions" },
  { key: "rewards", label: "Rewards" },
  { key: "review", label: "Review" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];

/** Brand-friendly team colours hosts pick from (no free colour input on phones). */
export const TEAM_COLOURS = ["#6a57e5", "#5099f8", "#14c877", "#f5313b", "#ffb020", "#00abe4", "#e5579f", "#8e24aa"];

export const TITLE_MIN = 5;

/** A day and time a little after the notice period, on the hour, as a starting suggestion. */
export function suggestedStart(limits: Limits, now = new Date()): string {
  const date = new Date(now.getTime() + (limits.noticeHours + 48) * 3600_000);
  date.setMinutes(0, 0, 0);
  date.setHours(18);
  return date.toISOString();
}

export function emptyDraft(config: QuizConfig): Draft {
  const { limits } = config;
  return {
    title: "",
    description: "",
    coverUrl: null,
    kind: "standard",
    currency: "NGN",
    sponsor: null,
    startsAt: null,
    durationMinutes: Math.min(60, limits.liveMaxMinutes),
    maxContestants: Math.min(100, limits.contestantsMax),
    pricePoints: 0,
    points: { ...limits.points },
    answerSeconds: limits.answerSeconds,
    turnMode: false,
    teams: [],
    questions: [],
    rewards: { positions: [], perCorrect: 0, teamPool: 0 },
  };
}

/** The editable part of a saved quiz. */
export function toDraft(quiz: QuizClass): Draft {
  return {
    title: quiz.title,
    description: quiz.description,
    coverUrl: quiz.coverUrl,
    ...(quiz.poster ? { poster: quiz.poster } : {}),
    kind: quiz.kind,
    currency: quiz.currency,
    sponsor: quiz.sponsor,
    startsAt: quiz.startsAt,
    durationMinutes: quiz.durationMinutes,
    maxContestants: quiz.maxContestants,
    pricePoints: quiz.pricePoints,
    points: quiz.points,
    answerSeconds: quiz.answerSeconds,
    turnMode: quiz.turnMode,
    teams: quiz.teams,
    questions: quiz.questions,
    rewards: quiz.rewards,
  };
}

/** What is sent on save: only competitions keep teams and a team pool. */
export function toPayload(draft: Draft): Draft {
  if (draft.kind === "competition") return draft;
  return { ...draft, teams: [], rewards: { ...draft.rewards, teamPool: 0 } };
}

/**
 * Whether saving these changes to an approved quiz sends it back to review:
 * anything other than the start time, length, contestant limit and card
 * style (same rule as the server's needsReview).
 */
export function needsReview(before: Draft, after: Draft): boolean {
  const content = (d: Draft) => {
    // The card style is only how the card looks: it never needs another review.
    const { startsAt, durationMinutes, maxContestants, poster, ...rest } = toPayload(d);
    void poster;
    void startsAt;
    void durationMinutes;
    void maxContestants;
    return JSON.stringify({
      ...rest,
      title: rest.title.trim(),
      description: rest.description.trim(),
      teams: rest.teams.map(({ name, badge, colour, cap }) => ({ name: name.trim(), badge, colour: colour.toLowerCase(), cap })),
      questions: rest.questions.map(({ text, options, correctIndex, difficulty, seconds, poolQuestionId }) => ({
        text,
        options,
        correctIndex,
        difficulty,
        seconds,
        poolQuestionId,
      })),
    });
  };
  return content(before) !== content(after);
}

/** The most the rewards can cost, in points (same sum as the server, in hundredths to avoid drift). */
export function rewardPoints(draft: Pick<Draft, "rewards" | "questions" | "kind">): number {
  const cents =
    draft.rewards.positions.reduce((sum, p) => sum + Math.round(p * 100), 0) +
    Math.round(draft.rewards.perCorrect * 100) * draft.questions.length +
    (draft.kind === "competition" ? Math.round(draft.rewards.teamPool * 100) : 0);
  return cents / 100;
}

export function pointsToMoney(points: number, currency: Currency, config: QuizConfig): number {
  return Math.round(points * config.pointValue[currency] * 100) / 100;
}

export function formatMoney(amount: number, currency: Currency): string {
  const symbol = currency === "USD" ? "$" : "₦";
  return `${symbol}${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPoints(points: number, short: string): string {
  return `${points.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${short}`;
}

export interface Problem {
  step: StepKey;
  field: string;
  message: string;
}

/** Everything still stopping the quiz going to review, by step. Mirrors the server's submit check. */
export function problemsOf(draft: Draft, limits: Limits, now = new Date()): Problem[] {
  const out: Problem[] = [];
  const add = (step: StepKey, field: string, message: string) => out.push({ step, field, message });

  if (draft.title.trim().length < TITLE_MIN) add("basics", "title", `Give it a title of at least ${TITLE_MIN} characters.`);

  if (!draft.startsAt) add("format", "startsAt", "Choose when it starts.");
  else if (new Date(draft.startsAt).getTime() < now.getTime() + limits.noticeHours * 3600_000) {
    add("format", "startsAt", `Start at least ${limits.noticeHours} hours from now, so there’s time to review it.`);
  }
  if (draft.pricePoints > 0 && (draft.pricePoints < limits.priceMin || draft.pricePoints > limits.priceMax)) {
    add("format", "pricePoints", `A paid quiz costs from ${limits.priceMin} to ${limits.priceMax} points. Or make it free.`);
  }
  if (draft.kind === "competition") {
    if (draft.teams.length < 2) add("format", "teams", "A competition needs at least 2 teams.");
    const names = new Set<string>();
    draft.teams.forEach((team, i) => {
      const name = team.name.trim().toLowerCase();
      if (!name) add("format", `teams.${i}.name`, `Name team ${i + 1}.`);
      else if (names.has(name)) add("format", `teams.${i}.name`, `Two teams are called ${team.name.trim()}.`);
      names.add(name);
    });
  }

  const count = draft.questions.length;
  if (count < limits.questionsMin) add("questions", "questions", `Add at least ${limits.questionsMin} questions (you have ${count}).`);

  const { positions } = draft.rewards;
  positions.forEach((p, i) => {
    if (!(p > 0)) add("rewards", `rewards.positions.${i}`, `Set a prize for place ${i + 1}, or remove that place.`);
    else if (i > 0 && p > positions[i - 1]) add("rewards", `rewards.positions.${i}`, `Place ${i + 1} can’t win more than place ${i}.`);
  });
  const total = rewardPoints(draft);
  if (total > limits.rewardTotalMax) add("rewards", "rewards", `Rewards can add up to at most ${limits.rewardTotalMax} points (these add up to ${total}).`);

  return out;
}

/** Which step a server field belongs to, to jump there from an error. */
export function stepOfField(field: string | null): StepKey {
  if (!field) return "review";
  if (/^(title|description|coverUrl|sponsor)/.test(field)) return "basics";
  if (/^questions/.test(field)) return "questions";
  if (/^rewards/.test(field)) return "rewards";
  return "format";
}

/** Initials for a team badge, like the server makes. */
export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

export const ordinal = (n: number) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

/** How each status reads to the host, and what it means for them. */
export const STATUS_TEXT: Record<ClassStatus, { label: string; tone: "neutral" | "info" | "warning" | "success" | "danger" }> = {
  draft: { label: "Draft", tone: "neutral" },
  in_review: { label: "In review", tone: "info" },
  changes_requested: { label: "Changes needed", tone: "warning" },
  rejected: { label: "Not approved", tone: "danger" },
  awaiting_funds: { label: "Pay rewards", tone: "warning" },
  open: { label: "Open", tone: "success" },
  live: { label: "Live", tone: "success" },
  ended: { label: "Ended", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

/** Statuses where the whole quiz can still be edited. */
export const EDITABLE: ClassStatus[] = ["draft", "changes_requested", "awaiting_funds", "open"];

/** For a datetime-local input: the ISO time in the device's own time zone ("2026-12-20T18:00"). */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatWhen(iso: string | null): string {
  if (!iso) return "No date yet";
  return new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
