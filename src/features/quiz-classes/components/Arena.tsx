import type { ReactNode, Ref } from "react";

/**
 * Esports-style standings, shared by the room's leaderboard, the results and
 * the season table: an arena panel with a header, and ranked rows where the
 * top three are gold, silver and bronze. Static CSS and a small inline SVG
 * only (no images, no blur, glow on three rows at most), so a long list stays
 * cheap to scroll. Rows adapt to the panel's width with container queries.
 */

const OUTFIT = "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
const CYAN = "#3ee8ff";

const MEDALS: Record<number, { solid: string; tint: string; glow: string }> = {
  1: { solid: "#ffb020", tint: "rgba(255,176,32,0.16)", glow: "rgba(255,176,32,0.35)" },
  2: { solid: "#c7cbd6", tint: "rgba(199,203,214,0.13)", glow: "rgba(199,203,214,0.28)" },
  3: { solid: "#d08a52", tint: "rgba(208,138,82,0.15)", glow: "rgba(208,138,82,0.3)" },
};

export function ArenaPanel({
  tag,
  kicker,
  title,
  accent,
  badge,
  columns = true,
  accuracy = true,
  note,
  pointsLabel = "Points",
  children,
  testId,
  flush = false,
}: {
  /** Small boxed label, e.g. "Live rankings". */
  tag: string;
  /** A line above the title, e.g. the quiz's name. */
  kicker?: string;
  /** First part of the heading, in white ("Top 10"). */
  title: string;
  /** Second part, in cyan ("Leaderboard"). */
  accent: string;
  /** Boxed label on the right, e.g. "Episode 3". */
  badge?: string;
  columns?: boolean;
  /** Whether rows show an accuracy bar (the season has none). */
  accuracy?: boolean;
  /** A line under the heading. */
  note?: ReactNode;
  pointsLabel?: string;
  children: ReactNode;
  testId?: string;
  /** No outer padding and border, when it sits inside another panel. */
  flush?: boolean;
}) {
  return (
    <div
      data-testid={testId}
      className={`@container relative overflow-hidden text-white ${flush ? "" : "rounded-[22px] border border-[#24357a] p-3 @md:p-4"}`}
      style={{ backgroundColor: flush ? undefined : "#0a1230" }}
    >
      {flush ? null : <ArenaBackdrop />}
      <div className="relative">
        <div className="mb-3 flex items-start justify-between gap-2">
          <span
            className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]"
            style={{ borderColor: `${CYAN}66`, color: CYAN, backgroundColor: "rgba(62,232,255,0.06)" }}
          >
            {tag}
          </span>
          {badge ? (
            <span className="rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">
              {badge}
            </span>
          ) : null}
        </div>
        <div className="mb-3 text-center">
          {kicker ? <p className="truncate text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">{kicker}</p> : null}
          <p className="text-[24px] font-bold uppercase leading-tight @md:text-[30px]" style={{ fontFamily: OUTFIT, textShadow: "0 2px 0 rgba(0,0,0,0.4)" }}>
            {title} <span style={{ color: CYAN, textShadow: `0 0 14px ${CYAN}55` }}>{accent}</span>
          </p>
        </div>
        {note ? <p className="-mt-1 mb-3 text-center text-sm text-white/55">{note}</p> : null}
        {columns ? (
          <div aria-hidden className="mb-1.5 hidden grid-cols-[44px_40px_1fr_84px_96px] items-center gap-2 px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-white/40 @md:grid">
            <span className="text-center">Rank</span>
            <span />
            <span>Player</span>
            <span className="text-right">{pointsLabel}</span>
            <span className="text-center">{accuracy ? "Accuracy" : ""}</span>
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

/** Stage lights and a faint hex grid behind the panel. */
export function ArenaBackdrop() {
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100">
      <defs>
        <pattern id="arena-hex" width="6" height="10.4" patternUnits="userSpaceOnUse" patternTransform="scale(0.9)">
          <path d="M3 0 L6 1.7 L6 5.2 L3 6.9 L0 5.2 L0 1.7 Z" fill="none" stroke="rgba(62,232,255,0.05)" strokeWidth="0.25" />
        </pattern>
      </defs>
      <rect width="100" height="100" fill="url(#arena-hex)" />
      <path d="M8 0 L34 100 L20 100 Z" fill="rgba(120,170,255,0.05)" />
      <path d="M92 0 L66 100 L80 100 Z" fill="rgba(120,170,255,0.05)" />
      <path d="M0 0 H100" stroke={CYAN} strokeOpacity="0.5" strokeWidth="0.6" />
    </svg>
  );
}

export function ArenaRow({
  rank,
  name,
  you = false,
  avatarUrl,
  dot,
  sub,
  points,
  short,
  correct,
  answered,
  chip,
  rowRef,
  testId,
}: {
  rank: number;
  name: string;
  you?: boolean;
  avatarUrl?: string | null;
  /** A colour swatch instead of an avatar (teams). */
  dot?: string;
  sub?: ReactNode;
  points: number;
  short?: string;
  correct?: number;
  answered?: number;
  chip?: ReactNode;
  rowRef?: Ref<HTMLLIElement>;
  testId?: string;
}) {
  const medal = MEDALS[rank];
  const accuracy = answered != null && answered > 0 && correct != null ? Math.min(1, correct / answered) : null;
  return (
    <li
      ref={rowRef}
      data-testid={testId}
      className={`relative grid min-h-14 grid-cols-[40px_36px_1fr_auto] items-center gap-2 rounded-xl border py-1.5 pl-1.5 pr-3 @md:grid-cols-[44px_40px_1fr_84px_96px] @md:pr-2 ${you ? "ring-2 ring-primary" : ""}`}
      style={{
        backgroundColor: medal ? medal.tint : "rgba(255,255,255,0.035)",
        borderColor: medal ? `${medal.solid}99` : "rgba(110,140,255,0.16)",
        boxShadow: medal ? `inset 3px 0 0 ${medal.solid}, 0 0 18px -6px ${medal.glow}` : undefined,
      }}
    >
      <span
        className="flex h-11 items-center justify-center text-[20px] font-bold tabular-nums"
        style={{
          fontFamily: OUTFIT,
          clipPath: "polygon(14% 0, 100% 0, 86% 100%, 0 100%)",
          backgroundColor: medal ? medal.solid : "rgba(255,255,255,0.07)",
          color: medal ? "#121726" : "#fff",
        }}
      >
        {rank}
      </span>

      {dot ? (
        <span aria-hidden className="mx-auto h-5 w-5 rounded-full ring-2 ring-white/20" style={{ backgroundColor: dot }} />
      ) : avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts
        <img src={avatarUrl} alt="" loading="lazy" decoding="async" className="h-9 w-9 rounded-full object-cover ring-2" style={{ ["--tw-ring-color" as string]: medal?.solid ?? "rgba(255,255,255,0.15)" }} />
      ) : (
        <span
          aria-hidden
          className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ring-2"
          style={{ backgroundColor: "#1b2a63", ["--tw-ring-color" as string]: medal?.solid ?? "rgba(255,255,255,0.15)" }}
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}

      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[15px] font-bold uppercase tracking-wide" style={{ fontFamily: OUTFIT }}>
            {name}
          </span>
          {you ? <span className="shrink-0 rounded bg-primary px-1.5 py-px text-[10px] font-bold uppercase tracking-wide">You</span> : null}
          {chip}
        </span>
        {sub ? <span className="block truncate text-xs text-white/55">{sub}</span> : null}
        {accuracy != null ? (
          <span aria-hidden className="mt-1 block h-1 w-full max-w-[140px] overflow-hidden rounded-full bg-white/10 @md:hidden">
            <span className="block h-full rounded-full" style={{ width: `${Math.round(accuracy * 100)}%`, backgroundColor: CYAN }} />
          </span>
        ) : null}
      </span>

      <span className="text-right text-[17px] font-bold tabular-nums" style={{ fontFamily: OUTFIT }}>
        {points}
        {short ? <span className="ml-1 text-[11px] font-semibold text-white/50">{short}</span> : null}
      </span>

      <span className="hidden items-center gap-2 @md:flex">
        {accuracy != null ? (
          <>
            <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full" style={{ width: `${Math.round(accuracy * 100)}%`, backgroundColor: CYAN, boxShadow: `0 0 8px ${CYAN}88` }} />
            </span>
            <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-white/70">{Math.round(accuracy * 100)}%</span>
          </>
        ) : null}
      </span>
    </li>
  );
}

/** A small slanted rank badge, for places outside a list (e.g. your pinned rank). */
export function ArenaRank({ rank }: { rank: number }) {
  const medal = MEDALS[rank];
  return (
    <span
      className="flex h-8 w-10 shrink-0 items-center justify-center text-[16px] font-bold tabular-nums"
      style={{
        fontFamily: OUTFIT,
        clipPath: "polygon(14% 0, 100% 0, 86% 100%, 0 100%)",
        backgroundColor: medal ? medal.solid : "rgba(255,255,255,0.15)",
        color: medal ? "#121726" : "#fff",
      }}
    >
      {rank}
    </span>
  );
}
