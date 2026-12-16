import type { CSSProperties, ReactNode } from "react";

/**
 * Game-show title styles for quiz posters, each with its own backdrop.
 * Everything is drawn with CSS text effects and small inline SVGs: nothing to
 * download, nothing animated, so a row of posters stays cheap to scroll.
 */
export type PosterStyle = "bubble" | "arcade" | "sports" | "neon" | "comic";
export const POSTER_STYLES: PosterStyle[] = ["bubble", "arcade", "sports", "neon", "comic"];

/** The host's pick, or (on "Surprise me") one from the id: the same every time, spread evenly over the five. */
export function styleFor(id: string, chosen?: string | null): PosterStyle {
  if (chosen && (POSTER_STYLES as string[]).includes(chosen)) return chosen as PosterStyle;
  const tail = parseInt(id.replace(/[^0-9a-f]/gi, "").slice(-6) || "0", 16);
  return POSTER_STYLES[(Number.isFinite(tail) ? tail : 0) % POSTER_STYLES.length];
}

const OUTFIT = "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
const GROTESK = "'Familjen Grotesk', 'Outfit', system-ui, sans-serif";

/** Font size from the title's length; `small` for the band on a cover picture. */
function sizeFor(title: string, small: boolean) {
  const n = title.length;
  if (small) return n <= 16 ? 22 : n <= 30 ? 18 : 15;
  return n <= 10 ? 40 : n <= 18 ? 33 : n <= 28 ? 27 : n <= 40 ? 22 : 18;
}

const words = (title: string) => title.trim().split(/\s+/);

// ---------- Titles ----------

export function PosterTitle({ title, style, small = false }: { title: string; style: PosterStyle; small?: boolean }) {
  const size = sizeFor(title, small);
  const base = "line-clamp-3 text-balance text-center font-bold uppercase [overflow-wrap:anywhere]";
  switch (style) {
    case "bubble": {
      const colours = ["#ffd23f", "#ff8a3d", "#ff4f8b", "#3ec7ff"];
      const ink = "#1b1240";
      return (
        <p data-testid="poster-title" className={`${base} -rotate-3 leading-[0.92]`} style={{ fontFamily: OUTFIT, fontSize: size }}>
          {words(title).map((w, i) => (
            <span
              key={i}
              className="inline-block px-[0.06em]"
              style={{
                color: colours[i % colours.length],
                WebkitTextStroke: `${small ? 1 : 2.2}px ${ink}`,
                paintOrder: "stroke fill",
                textShadow: small ? `0 2px 0 ${ink}` : `0 4px 0 ${ink}, 0 8px 16px rgba(0,0,0,0.35)`,
                transform: `rotate(${i % 2 ? 3 : -2}deg) ${i === 0 && !small ? "scale(1.08)" : ""}`,
              }}
            >
              {w}
            </span>
          )).flatMap((el, i) => (i ? [" ", el] : [el]))}
        </p>
      );
    }
    case "arcade": {
      const deep = ["#4b39c9", "#4535bb", "#3f30ad", "#38299e", "#30228b", "#271b77"];
      return (
        <p
          data-testid="poster-title"
          className={`${base} -rotate-2 leading-[0.95] text-white`}
          style={{
            fontFamily: OUTFIT,
            fontSize: size,
            WebkitTextStroke: `${small ? 0.75 : 1.5}px #ffd23f`,
            paintOrder: "stroke fill",
            textShadow: small
              ? "0 2px 0 #30228b"
              : `${deep.map((c, i) => `0 ${i + 1}px 0 ${c}`).join(", ")}, 0 10px 18px rgba(10,6,40,0.5)`,
          }}
        >
          {title}
        </p>
      );
    }
    case "sports": {
      const all = words(title);
      return (
        <div data-testid="poster-title" className="flex flex-col items-center" style={{ transform: "skewX(-9deg)" }}>
          <p className={`${base} leading-[0.9]`} style={{ fontFamily: GROTESK, fontSize: size * 1.05, letterSpacing: "-0.01em" }}>
            {all.map((w, i) => {
              const red = i % 2 === (all.length > 1 ? 1 : 0);
              return (
                <span
                  key={i}
                  className="inline-block px-[0.05em]"
                  style={{
                    color: red ? "#ff3d3d" : "#ffd23f",
                    WebkitTextStroke: `${small ? 1 : 2}px ${red ? "#ffd23f" : "#7a1500"}`,
                    paintOrder: "stroke fill",
                    textShadow: small ? "0 2px 0 #2a0800" : "0 4px 0 #2a0800, 0 8px 14px rgba(0,0,0,0.45)",
                  }}
                >
                  {w}
                </span>
              );
            }).flatMap((el, i) => (i ? [" ", el] : [el]))}
          </p>
          {small ? null : (
            <span
              aria-hidden
              className="mt-1.5 rounded-sm bg-[#1a47d6] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white"
              style={{ fontFamily: GROTESK, boxShadow: "0 2px 0 #0a1f70" }}
            >
              Quiz show
            </span>
          )}
        </div>
      );
    }
    case "neon": {
      const all = words(title);
      return (
        <p data-testid="poster-title" className={`${base} leading-[1.02]`} style={{ fontFamily: OUTFIT, fontSize: size * 0.95, letterSpacing: "0.02em" }}>
          {all.map((w, i) => {
            const glow = i % 2 ? "#ff4fd8" : "#3ee8ff";
            return (
              <span
                key={i}
                className="inline-block px-[0.05em]"
                style={{
                  color: "#f4feff",
                  WebkitTextStroke: `${small ? 0.5 : 1}px ${glow}`,
                  textShadow: small
                    ? `0 0 6px ${glow}`
                    : `0 0 2px #fff, 0 0 8px ${glow}, 0 0 18px ${glow}, 0 0 32px ${glow}`,
                }}
              >
                {w}
              </span>
            );
          }).flatMap((el, i) => (i ? [" ", el] : [el]))}
        </p>
      );
    }
    case "comic": {
      const colours = ["#ffffff", "#3ec7ff", "#ff4f8b", "#ffffff", "#6a57e5"];
      const ink = "#1b1240";
      let n = 0;
      return (
        <p data-testid="poster-title" className={`${base} leading-[1]`} style={{ fontFamily: OUTFIT, fontSize: size }}>
          {words(title).map((w, wi) => (
            <span key={wi} className="inline-block whitespace-nowrap px-[0.08em]">
              {[...w].map((ch, ci) => {
                const k = n++;
                return (
                  <span
                    key={ci}
                    className="inline-block"
                    style={{
                      color: colours[k % colours.length],
                      WebkitTextStroke: `${small ? 1 : 2}px ${ink}`,
                      paintOrder: "stroke fill",
                      textShadow: small ? `0 2px 0 ${ink}` : `2px 3px 0 ${ink}`,
                      transform: `rotate(${[-7, 5, -3, 6, -5, 3][k % 6]}deg) translateY(${[0, -2, 1, -1, 2, 0][k % 6]}px)`,
                    }}
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
          )).flatMap((el, i) => (i ? [" ", el] : [el]))}
        </p>
      );
    }
  }
}

// ---------- Backdrops (posters without a cover picture) ----------

export const BACKDROP: Record<PosterStyle, string> = {
  bubble: "#2140c4",
  arcade: "#5a47d4",
  sports: "#0d1b4a",
  neon: "#0a0f2c",
  comic: "#ffc531",
};

export function PosterBackdrop({ style }: { style: PosterStyle }) {
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice">
      {BACKDROPS[style]}
    </svg>
  );
}

const soft = "rgba(255,255,255,0.13)";
const star = "M0 -8 C1 -2 2 -1 8 0 C2 1 1 2 0 8 C-1 2 -2 1 -8 0 C-2 -1 -1 -2 0 -8 Z";

const confetti: [number, number, string, number][] = [
  [8, 10, "#ffd23f", 20], [22, 70, "#ff4f8b", -30], [90, 14, "#3ec7ff", 40], [78, 66, "#ffd23f", 10],
  [50, 6, "#ff8a3d", -15], [12, 44, "#3ec7ff", 60], [92, 42, "#ff4f8b", -45], [40, 74, "#ff8a3d", 25],
  [64, 9, "#ff4f8b", 35], [30, 18, "#3ec7ff", -50], [70, 76, "#3ec7ff", 15], [4, 72, "#ff8a3d", 30],
];

/** The backdrop drawings themselves (viewBox 0 0 100 80), also used by the shared-link card. */
export const BACKDROPS: Record<PosterStyle, ReactNode> = {
  bubble: (
    <>
      <circle cx="50" cy="40" r="30" fill="rgba(255,255,255,0.07)" />
      <circle cx="50" cy="40" r="20" fill="rgba(255,255,255,0.06)" />
      {confetti.map(([x, y, c, r], i) =>
        i % 3 === 0 ? (
          <circle key={i} cx={x} cy={y} r="1.3" fill={c} />
        ) : (
          <rect key={i} x={x} y={y} width="3" height="1.4" rx="0.4" fill={c} transform={`rotate(${r} ${x} ${y})`} />
        ),
      )}
    </>
  ),
  arcade: (
    <>
      <g fill={soft} opacity="0.6">
        <path d="M50 -4 L30 80 L38 80 Z" />
        <path d="M50 -4 L62 80 L70 80 Z" />
        <path d="M50 -4 L4 80 L12 80 Z" />
        <path d="M50 -4 L88 80 L96 80 Z" />
      </g>
      <circle cx="50" cy="40" r="26" fill="none" stroke={soft} strokeWidth="0.8" />
      <circle cx="50" cy="40" r="33" fill="none" stroke={soft} strokeWidth="0.5" strokeDasharray="1.5 2.5" />
      {[[10, 16, 30, -14], [86, 68, 34, 16]].map(([x, y, s, r], i) => (
        <text key={i} x={x} y={y} fontSize={s / 2.4} fontWeight={700} fontFamily={OUTFIT} fill={soft} transform={`rotate(${r} ${x} ${y})`} textAnchor="middle" dominantBaseline="middle">
          ?
        </text>
      ))}
      {[[80, 12, 0.7], [12, 62, 0.6], [90, 52, 0.4]].map(([x, y, s], i) => (
        <path key={i} d={star} fill="rgba(255,210,63,0.5)" transform={`translate(${x} ${y}) scale(${s})`} />
      ))}
    </>
  ),
  sports: (
    <>
      {/* Floodlights and their beams */}
      {[12, 88].map((x) => (
        <g key={x}>
          <path d={`M${x} 6 L${x < 50 ? 60 : 40} 80 L${x < 50 ? 30 : 70} 80 Z`} fill="rgba(255,255,255,0.06)" />
          <circle cx={x} cy="6" r="9" fill="rgba(255,255,255,0.08)" />
          <circle cx={x} cy="6" r="5" fill="rgba(255,255,255,0.16)" />
          <circle cx={x} cy="6" r="2.4" fill="#fff" opacity="0.85" />
        </g>
      ))}
      {/* Crowd and pitch */}
      <path d="M0 62 Q50 52 100 62 L100 80 L0 80 Z" fill="#14287a" />
      <path d="M0 68 Q50 60 100 68" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="0.6" />
      {Array.from({ length: 22 }, (_, i) => (
        <circle key={i} cx={2 + i * 4.6} cy={58 + (i % 3)} r="1.3" fill="rgba(255,255,255,0.12)" />
      ))}
    </>
  ),
  neon: (
    <>
      {Array.from({ length: 11 }, (_, i) => (
        <line key={`v${i}`} x1={i * 10} y1="0" x2={i * 10} y2="80" stroke="rgba(62,232,255,0.07)" strokeWidth="0.3" />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <line key={`h${i}`} x1="0" y1={i * 10} x2="100" y2={i * 10} stroke="rgba(62,232,255,0.07)" strokeWidth="0.3" />
      ))}
      {/* Neon frame */}
      <rect x="9" y="12" width="82" height="56" rx="7" fill="none" stroke="#ff4fd8" strokeOpacity="0.25" strokeWidth="3" />
      <rect x="9" y="12" width="82" height="56" rx="7" fill="none" stroke="#ff9cf0" strokeWidth="0.7" />
      <rect x="13" y="16" width="74" height="48" rx="5" fill="none" stroke="#3ee8ff" strokeOpacity="0.2" strokeWidth="2.4" />
      <rect x="13" y="16" width="74" height="48" rx="5" fill="none" stroke="#9ff6ff" strokeWidth="0.5" />
    </>
  ),
  comic: (
    <>
      {/* Sunburst */}
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const b = a + Math.PI / 16;
        const r = 90;
        return (
          <path
            key={i}
            d={`M50 40 L${50 + r * Math.cos(a)} ${40 + r * Math.sin(a)} L${50 + r * Math.cos(b)} ${40 + r * Math.sin(b)} Z`}
            fill={i % 2 ? "#ffb21f" : "rgba(255,255,255,0.18)"}
          />
        );
      })}
      {/* Halftone dots in the corners */}
      {Array.from({ length: 36 }, (_, i) => {
        const x = (i % 6) * 3.2;
        const y = Math.floor(i / 6) * 3.2;
        return (
          <g key={i} fill="rgba(255,79,139,0.35)">
            <circle cx={2 + x} cy={2 + y} r={1.2 - (x + y) / 30} />
            <circle cx={98 - x} cy={78 - y} r={1.2 - (x + y) / 30} />
          </g>
        );
      })}
    </>
  ),
};

/** Text colour for small labels sitting on the backdrop itself. */
export const factsTone = (style: PosterStyle): CSSProperties =>
  style === "comic" ? { color: "#1b1240" } : { color: "rgba(255,255,255,0.92)" };
