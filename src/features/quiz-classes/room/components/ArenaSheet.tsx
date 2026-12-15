import type { ReactNode } from "react";
import { ArenaBackdrop } from "../../components/Arena";

/**
 * The room's sheets in the leaderboard's game-show look: deep navy, the faint
 * hex grid and stage lights, a boxed cyan tag and a bold two-tone heading.
 * Static SVG only, so it costs nothing to open.
 */
const OUTFIT = "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
export const CYAN = "#3ee8ff";

export function ArenaCard({ children, className = "", testId }: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <div data-testid={testId} className={`relative overflow-hidden rounded-[22px] border border-[#24357a] p-4 text-white ${className}`} style={{ backgroundColor: "#0a1230" }}>
      <ArenaBackdrop />
      <div className="relative">{children}</div>
    </div>
  );
}

export function ArenaHeading({ tag, title, accent, note }: { tag: string; title: string; accent?: string; note?: ReactNode }) {
  return (
    <div className="mb-4 text-center">
      <span
        className="inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]"
        style={{ borderColor: `${CYAN}66`, color: CYAN, backgroundColor: "rgba(62,232,255,0.06)" }}
      >
        {tag}
      </span>
      <p className="mt-2 text-[22px] font-bold uppercase leading-tight" style={{ fontFamily: OUTFIT, textShadow: "0 2px 0 rgba(0,0,0,0.4)" }}>
        {title} {accent ? <span style={{ color: CYAN, textShadow: `0 0 14px ${CYAN}55` }}>{accent}</span> : null}
      </p>
      {note ? <p className="mx-auto mt-1.5 max-w-sm text-sm text-white/65">{note}</p> : null}
    </div>
  );
}

/** A row of facts inside an arena card ("What it does", "Who it affects"). */
export function ArenaFact({ icon, title, text }: { icon: ReactNode; title: string; text: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#0a1230]" style={{ backgroundColor: CYAN }}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold">{title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-white/65">{text}</p>
      </div>
    </div>
  );
}

/** Two actions at the bottom of a card: a quiet one and the main one. */
export function ArenaActions({ children }: { children: ReactNode }) {
  return <div className="mt-4 grid grid-cols-2 gap-2">{children}</div>;
}

export const quietButton =
  "min-h-12 rounded-2xl bg-white/[0.08] font-semibold text-white transition hover:bg-white/[0.14] active:scale-[0.99] disabled:opacity-50 motion-reduce:transform-none";
export const mainButton =
  "flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white transition hover:bg-primary/90 active:scale-[0.99] disabled:opacity-50 motion-reduce:transform-none";
export const dangerButton =
  "flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#f5313b] font-bold text-white transition hover:bg-[#f5313b]/90 active:scale-[0.99] disabled:opacity-50 motion-reduce:transform-none";
