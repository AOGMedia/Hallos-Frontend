/**
 * Server-only. What a shared quiz or show link needs for its preview card
 * (WhatsApp, Telegram, X, iMessage...): the PUBLIC page data, read without a
 * token. Every helper fails soft (null) so a slow or down API gives the plain
 * Hallos card instead of a broken preview.
 */

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/+$/, "");
const BASE = "/api/live-quiz/public";

/** Previews are fetched by link crawlers, often several at once: reuse for a minute. */
const REVALIDATE_SECONDS = 60;
const TIMEOUT_MS = 4000;

export interface ShareQuiz {
  id: string;
  status: string;
  title: string;
  description: string;
  coverUrl: string | null;
  poster: { style?: string | null; hideTitle?: boolean } | null;
  startsAt: string | null;
  pricePoints: number;
  rewardPoints: number;
  registered: number;
  maxContestants: number;
  pointsShort: string;
  host: { name: string; avatarUrl: string | null } | null;
  hasReplay: boolean;
  joiningTeam: { name: string; colour: string } | null;
  series: { episode: number } | null;
}

export interface ShareShow {
  id: string;
  title: string;
  description: string;
  coverUrl: string | null;
  /** The host's poster style (from the episodes; the show itself doesn't send it). */
  posterStyle: string | null;
  host: { name: string; avatarUrl: string | null } | null;
  episodes: number;
  /** The next episode still to come (open or live), if any. */
  next: { startsAt: string; status: string; pricePoints: number; rewardPoints: number } | null;
  pointsShort: string;
}

async function getData<T>(path: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${BASE}${path}`, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: T };
    return body?.data ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

type Raw = Record<string, unknown>;

function hostOf(raw: unknown): ShareQuiz["host"] {
  const h = raw as Raw | null | undefined;
  if (!h || !str(h.name)) return null;
  return { name: str(h.name), avatarUrl: str(h.avatarUrl) || null };
}

/** Statuses a visitor can see. Anything else (drafts, in review) shares as the plain card. */
const VISIBLE = new Set(["open", "live", "ended", "cancelled", "awaiting_funds"]);

export async function fetchShareQuiz(id: string, team?: string | null): Promise<ShareQuiz | null> {
  const query = team ? `?team=${encodeURIComponent(team)}` : "";
  const raw = await getData<Raw>(`/classes/${encodeURIComponent(id)}${query}`);
  if (!raw || !str(raw.id) || !VISIBLE.has(str(raw.status))) return null;
  const poster = raw.poster as Raw | null | undefined;
  const team_ = raw.joiningTeam as Raw | null | undefined;
  const series = raw.series as Raw | null | undefined;
  return {
    id: str(raw.id),
    status: str(raw.status),
    title: str(raw.title, "Live quiz").trim() || "Live quiz",
    description: str(raw.description),
    coverUrl: str(raw.coverUrl) || null,
    poster: poster ? { style: str(poster.style) || null, hideTitle: poster.hideTitle === true } : null,
    startsAt: str(raw.startsAt) || null,
    pricePoints: num(raw.pricePoints),
    rewardPoints: num(raw.rewardPoints),
    registered: num(raw.registered),
    maxContestants: num(raw.maxContestants),
    pointsShort: str(raw.pointsShort, "MP") || "MP",
    host: hostOf(raw.host),
    hasReplay: Array.isArray(raw.replays) && raw.replays.length > 0,
    joiningTeam: team_ && str(team_.name) ? { name: str(team_.name), colour: str(team_.colour, "#3ee8ff") } : null,
    series: series && num(series.episode) ? { episode: num(series.episode) } : null,
  };
}

export async function fetchShareShow(id: string): Promise<ShareShow | null> {
  const raw = await getData<Raw>(`/shows/${encodeURIComponent(id)}`);
  if (!raw || !str(raw.id)) return null;
  const episodes = Array.isArray(raw.episodes) ? (raw.episodes as Raw[]) : [];
  const next = episodes
    .filter((e) => e && (e.status === "open" || e.status === "live") && str(e.startsAt))
    .sort((a, b) => Date.parse(str(a.startsAt)) - Date.parse(str(b.startsAt)))[0];
  return {
    id: str(raw.id),
    title: str(raw.title, "Quiz show").trim() || "Quiz show",
    description: str(raw.description),
    coverUrl: str(raw.coverUrl) || null,
    posterStyle: str((episodes[0]?.poster as Raw | undefined)?.style) || null,
    host: hostOf(raw.host),
    episodes: episodes.length,
    next: next
      ? { startsAt: str(next.startsAt), status: str(next.status), pricePoints: num(next.pricePoints), rewardPoints: num(next.rewardPoints) }
      : null,
    pointsShort: str(raw.pointsShort, "MP") || "MP",
  };
}

/**
 * A picture as a data URL for the card, or null. Only PNG, JPEG and GIF (what
 * the card renderer can draw), under 5 MB, within 4 seconds: anything else
 * and the card is drawn without it rather than failing.
 */
export async function fetchPicture(url: string | null): Promise<string | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const bytes = new Uint8Array(await res.arrayBuffer());
    const kind = type.startsWith("image/") ? type : sniff(bytes);
    if (!kind || !["image/png", "image/jpeg", "image/jpg", "image/gif"].includes(kind)) return null;
    if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) return null;
    // Some storage serves the wrong type: trust the bytes when they disagree.
    const real = sniff(bytes);
    if (!real) return null;
    return `data:${real};base64,${toBase64(bytes)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sniff(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let out = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) out += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(out);
}
