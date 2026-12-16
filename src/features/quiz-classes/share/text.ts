import type { ShareQuiz, ShareShow } from "./data";

/**
 * The words on a shared link's preview: the tag, the facts and the one-line
 * description. Pure functions, so the page tags and the picture always agree.
 * Prices and prizes are Morgan Points (the API's short name, e.g. "MP").
 */

/** Most players are in Nigeria; the server runs in UTC, so say the zone. */
const ZONE = "Africa/Lagos";
const ZONE_LABEL = "WAT";

export function whenLabel(iso: string | null): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, weekday: "short", day: "numeric", month: "short" }).format(at);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true }).format(at);
  return `${day.replace(",", "")} · ${time} ${ZONE_LABEL}`;
}

export const points = (n: number, short: string) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${short}`;

export type TagTone = "live" | "cyan" | "gold" | "muted" | "team";
export interface Tag {
  text: string;
  tone: TagTone;
  colour?: string;
}
export type FactIcon = "trophy" | "ticket" | "users" | "play";
export interface Fact {
  icon: FactIcon;
  text: string;
  gold?: boolean;
}

export function quizTag(q: ShareQuiz): Tag {
  if (q.joiningTeam) return { text: `Join team ${q.joiningTeam.name}`, tone: "team", colour: q.joiningTeam.colour };
  if (q.status === "live") return { text: "Live now", tone: "live" };
  if (q.status === "ended") return { text: q.hasReplay ? "Replay" : "Ended", tone: "muted" };
  if (q.status === "cancelled") return { text: "Cancelled", tone: "muted" };
  return { text: whenLabel(q.startsAt) ?? "Live quiz", tone: "cyan" };
}

export function quizFacts(q: ShareQuiz): Fact[] {
  const facts: Fact[] = [];
  const over = q.status === "ended" || q.status === "cancelled";
  if (q.rewardPoints > 0 && q.status !== "cancelled") {
    facts.push({ icon: "trophy", text: over ? `${points(q.rewardPoints, q.pointsShort)} prize` : `Win ${points(q.rewardPoints, q.pointsShort)}`, gold: true });
  }
  if (q.status === "ended") {
    if (q.hasReplay) facts.push({ icon: "play", text: "Watch the replay" });
    return facts;
  }
  if (q.status === "cancelled") return facts;
  facts.push({ icon: "ticket", text: q.pricePoints > 0 ? `Entry ${points(q.pricePoints, q.pointsShort)}` : "Free entry" });
  if (q.status !== "live" && q.maxContestants > 0) {
    const left = Math.max(0, q.maxContestants - q.registered);
    facts.push({ icon: "users", text: left === 0 ? "Full" : `${left.toLocaleString("en-US")} ${left === 1 ? "place" : "places"} left` });
  }
  return facts;
}

/** og:description, e.g. "Live quiz · Fri 19 Dec · 8:00 PM WAT · Hosted by Ada · Free entry · Win 50,000 MP". */
export function quizDescription(q: ShareQuiz): string {
  const parts: string[] = [];
  const by = q.host ? `Hosted by ${q.host.name}` : null;
  if (q.joiningTeam) parts.push(`You're invited to join team ${q.joiningTeam.name}`);
  if (q.status === "ended" || q.status === "cancelled") {
    parts.push(q.status === "cancelled" ? "This quiz was cancelled" : q.hasReplay ? "The replay is up" : "This quiz has ended");
    if (by) parts.push(by);
    return parts.join(" · ");
  }
  if (q.status === "live") parts.push("Live now on Hallos");
  else {
    parts.push("Live quiz");
    const when = whenLabel(q.startsAt);
    if (when) parts.push(when);
  }
  if (by) parts.push(by);
  parts.push(q.pricePoints > 0 ? `Entry ${points(q.pricePoints, q.pointsShort)}` : "Free entry");
  if (q.rewardPoints > 0) parts.push(`Win ${points(q.rewardPoints, q.pointsShort)}`);
  return parts.join(" · ");
}

export function showTag(s: ShareShow): Tag {
  if (s.next?.status === "live") return { text: "Live now", tone: "live" };
  return { text: s.next ? `Next · ${whenLabel(s.next.startsAt) ?? "soon"}` : "Quiz show", tone: "cyan" };
}

export function showFacts(s: ShareShow): Fact[] {
  const facts: Fact[] = [];
  if (s.next && s.next.rewardPoints > 0) facts.push({ icon: "trophy", text: `Win ${points(s.next.rewardPoints, s.pointsShort)}`, gold: true });
  if (s.episodes > 0) facts.push({ icon: "play", text: `${s.episodes} ${s.episodes === 1 ? "episode" : "episodes"}` });
  if (s.next) facts.push({ icon: "ticket", text: s.next.pricePoints > 0 ? `Entry ${points(s.next.pricePoints, s.pointsShort)}` : "Free entry" });
  return facts;
}

export function showDescription(s: ShareShow): string {
  const parts = [`Quiz show${s.host ? ` hosted by ${s.host.name}` : ""}`];
  if (s.episodes > 0) parts.push(`${s.episodes} ${s.episodes === 1 ? "episode" : "episodes"}`);
  if (s.next?.status === "live") parts.push("Live now");
  else if (s.next) parts.push(`Next ${whenLabel(s.next.startsAt) ?? "soon"}`);
  if (s.next && s.next.rewardPoints > 0) parts.push(`Win ${points(s.next.rewardPoints, s.pointsShort)}`);
  return parts.join(" · ");
}

/** Changes when the picture would look different, so apps fetch the new one. */
export function version(...parts: Array<string | number | boolean | null | undefined>): string {
  let h = 5381;
  for (const ch of parts.map((p) => String(p ?? "")).join("|")) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
