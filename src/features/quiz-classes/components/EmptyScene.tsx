import type { ReactNode } from "react";

/**
 * Empty, missing and error states for quiz classes: a small illustration in
 * brand colours, a title, one helpful line and an optional action. Flat shapes
 * (no gradients), drawn inline so they're crisp and cost nothing to load.
 */

const PURPLE = "#6a57e5";
const BLUE = "#5099f8";
const GREEN = "#14c877";
const AMBER = "#ffb020";
const RED = "#f5313b";
const INK = "#0f1422";
const CARD = "#1d2436";
const LINE = "rgba(255,255,255,0.14)";

export type SceneKind = "no-quizzes" | "not-found" | "offline" | "no-contestants" | "no-season";

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <>
      <circle cx="100" cy="78" r="64" fill={PURPLE} opacity="0.12" />
      <circle cx="38" cy="30" r="4" fill={AMBER} />
      <circle cx="170" cy="44" r="3" fill={BLUE} />
      <path d="M160 108l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill={GREEN} />
      <path d="M30 96l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill={PURPLE} />
      {children}
      <ellipse cx="100" cy="146" rx="62" ry="6" fill="#000" opacity="0.35" />
    </>
  );
}

const ART: Record<SceneKind, ReactNode> = {
  // A trophy on a podium: quizzes will appear here.
  "no-quizzes": (
    <Backdrop>
      <rect x="52" y="112" width="32" height="32" rx="4" fill={CARD} stroke={LINE} />
      <rect x="84" y="96" width="32" height="48" rx="4" fill={PURPLE} />
      <rect x="116" y="120" width="32" height="24" rx="4" fill={CARD} stroke={LINE} />
      <text x="100" y="126" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">1</text>
      <path d="M86 40h28v16a14 14 0 0 1-28 0z" fill={AMBER} />
      <path d="M86 44h-8a8 8 0 0 0 8 12M114 44h8a8 8 0 0 1-8 12" fill="none" stroke={AMBER} strokeWidth="4" strokeLinecap="round" />
      <rect x="96" y="68" width="8" height="12" fill={AMBER} />
      <rect x="88" y="80" width="24" height="8" rx="3" fill="#d48f12" />
      <circle cx="100" cy="54" r="4" fill="#fff" opacity="0.7" />
    </Backdrop>
  ),
  // A magnifier over a ticket: nothing at this address.
  "not-found": (
    <Backdrop>
      <rect x="44" y="52" width="88" height="56" rx="10" fill={CARD} stroke={LINE} />
      <circle cx="44" cy="80" r="8" fill={INK} />
      <circle cx="132" cy="80" r="8" fill={INK} />
      <path d="M58 70h40M58 82h28M58 94h34" stroke="rgba(255,255,255,0.3)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="128" cy="96" r="22" fill={INK} stroke={PURPLE} strokeWidth="7" />
      <path d="M121 89l14 14M135 89l-14 14" stroke={RED} strokeWidth="5" strokeLinecap="round" />
      <path d="M144 112l14 14" stroke={PURPLE} strokeWidth="9" strokeLinecap="round" />
    </Backdrop>
  ),
  // A cloud with a broken link: couldn't reach Hallos.
  offline: (
    <Backdrop>
      <path d="M62 108a22 22 0 0 1 4-43 30 30 0 0 1 57-6 24 24 0 0 1 15 49z" fill={CARD} stroke={LINE} />
      <path d="M80 88l-6 6a8 8 0 0 0 11 11l6-6" fill="none" stroke={BLUE} strokeWidth="6" strokeLinecap="round" />
      <path d="M120 82l6-6a8 8 0 0 0-11-11l-6 6" fill="none" stroke={BLUE} strokeWidth="6" strokeLinecap="round" />
      <path d="M96 76l-4-8M104 92l4 8M90 84h-8M110 84h8" stroke={AMBER} strokeWidth="4" strokeLinecap="round" />
    </Backdrop>
  ),
  // Empty seats waiting for players.
  "no-contestants": (
    <Backdrop>
      {[48, 84, 120].map((x, i) => (
        <g key={x}>
          <rect x={x} y="74" width="32" height="34" rx="9" fill={i === 1 ? PURPLE : CARD} stroke={i === 1 ? "none" : LINE} />
          <rect x={x - 3} y="104" width="38" height="12" rx="5" fill={i === 1 ? "#5443c9" : "#252d43"} />
          <rect x={x + 4} y="116" width="5" height="22" rx="2" fill="#252d43" />
          <rect x={x + 23} y="116" width="5" height="22" rx="2" fill="#252d43" />
        </g>
      ))}
      <circle cx="100" cy="48" r="12" fill="none" stroke={GREEN} strokeWidth="4" strokeDasharray="5 5" />
      <path d="M100 42v12M94 48h12" stroke={GREEN} strokeWidth="4" strokeLinecap="round" />
    </Backdrop>
  ),
  // A season table with empty rows and a star waiting for its first winner.
  "no-season": (
    <Backdrop>
      <rect x="48" y="40" width="104" height="100" rx="12" fill={CARD} stroke={LINE} />
      {[60, 84, 108].map((y, i) => (
        <g key={y}>
          <circle cx="66" cy={y + 6} r="7" fill={i === 0 ? AMBER : "#252d43"} />
          <rect x="80" y={y + 2} width={i === 0 ? 44 : 36 - i * 4} height="8" rx="4" fill="rgba(255,255,255,0.18)" />
          <rect x="130" y={y + 2} width="12" height="8" rx="4" fill={i === 0 ? PURPLE : "rgba(255,255,255,0.1)"} />
        </g>
      ))}
      <path d="M140 28l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill={AMBER} />
    </Backdrop>
  ),
};

/** Just the drawing, e.g. as the cover of a quiz without its own image. */
export function SceneArt({ kind, className }: { kind: SceneKind; className?: string }) {
  return (
    <svg viewBox="0 0 200 156" aria-hidden className={className}>
      {ART[kind]}
    </svg>
  );
}

/**
 * layout:
 *   page     the whole screen is empty (not found, couldn't load): centred in
 *            the space, largest art, full-width action on phones
 *   section  a list with nothing in it: sits in the flow, no box around it
 *   inline   inside a panel: small art beside the text, so it doesn't take over
 */
export function EmptyScene({ kind, ...rest }: Omit<EmptyStateProps, "art" | "testId"> & { kind: SceneKind }) {
  return <EmptyState {...rest} art={ART[kind]} testId={`empty-${kind}`} />;
}

export interface EmptyStateProps {
  /** The drawing, in a 200 × 156 viewBox. */
  art: ReactNode;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  layout?: "page" | "section" | "inline";
  /** "h1" when the scene is the whole page. */
  heading?: "h1" | "h2" | "p";
  testId?: string;
}

/** The empty-state layout with any drawing (other features bring their own art). */
export function EmptyState({ art: drawing, title, text, action, layout = "section", heading = "p", testId }: EmptyStateProps) {
  const Title = heading;
  const art = (className: string) => (
    <svg viewBox="0 0 200 156" aria-hidden className={className}>
      {drawing}
    </svg>
  );

  if (layout === "inline") {
    return (
      <div className="flex items-center gap-4 rounded-2xl bg-white/[0.03] p-3 pr-4" data-testid={testId}>
        {art("h-16 w-[82px] shrink-0")}
        <div className="min-w-0 space-y-0.5">
          <Title className="text-[15px] font-semibold text-white">{title}</Title>
          {text ? <p className="text-[13px] leading-snug text-white/55">{text}</p> : null}
          {action ? <div className="pt-2">{action}</div> : null}
        </div>
      </div>
    );
  }

  const page = layout === "page";
  return (
    <div
      className={`mx-auto flex w-full max-w-sm flex-col items-center text-center ${page ? "min-h-[60vh] justify-center px-6 py-12" : "px-4 py-12 sm:py-16"}`}
      data-testid={testId}
    >
      {art(page ? "mb-6 h-40 w-auto sm:h-48" : "mb-5 h-32 w-auto sm:h-36")}
      <Title className={`${page ? "text-[22px]" : "text-[19px]"} font-semibold leading-tight tracking-tight text-white`}>{title}</Title>
      {text ? <p className="mt-2 text-[15px] leading-relaxed text-white/60">{text}</p> : null}
      {action ? <div className={`mt-7 flex w-full justify-center ${page ? "[&>*]:w-full sm:[&>*]:w-auto" : ""}`}>{action}</div> : null}
    </div>
  );
}
