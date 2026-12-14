import type { RepeatEvery, Series } from "../api";

/**
 * Repeating shows: the same date steps the server uses (modules/liveQuiz/rules/series.js),
 * so the preview shows exactly the dates that get created.
 */

export const REPEAT_OPTIONS: Array<{ value: RepeatEvery; label: string }> = [
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "fortnight", label: "2 weeks" },
  { value: "month", label: "Monthly" },
];

/** `from` moved on by `steps` of `every`. Months keep the day, or the month's last day if it's shorter. */
export function stepDate(from: string, every: RepeatEvery, steps: number): Date {
  const d = new Date(from);
  if (every === "day") d.setUTCDate(d.getUTCDate() + steps);
  else if (every === "week") d.setUTCDate(d.getUTCDate() + 7 * steps);
  else if (every === "fortnight") d.setUTCDate(d.getUTCDate() + 14 * steps);
  else {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + steps);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  return d;
}

/** The latest start among the show's episodes (new ones follow it), or this quiz's own start. */
export function latestStart(series: Series | undefined, ownStart: string | null): string | null {
  const starts = (series?.episodes ?? []).map((e) => e.startsAt).filter((s): s is string => Boolean(s));
  if (!starts.length) return ownStart;
  return starts.reduce((a, b) => (new Date(b).getTime() > new Date(a).getTime() ? b : a));
}

export function nextStarts(latest: string, every: RepeatEvery, count: number): Date[] {
  return Array.from({ length: count }, (_, i) => stepDate(latest, every, i + 1));
}

/** How many more episodes the show can take. */
export const roomLeft = (series: Series | undefined, max = 12) => Math.max(0, (series?.episodesMax ?? max) - (series?.episodes.length || 1));
