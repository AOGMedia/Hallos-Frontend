import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import { BACKDROP, BACKDROPS, type PosterStyle } from "../contestant/posterStyles";
import type { Fact, FactIcon, Tag } from "./text";

/**
 * The 1200 × 630 picture apps show under a shared quiz link. Three looks:
 *  - "arena": the quiz has a cover. Our arena stage on the left (tag, title,
 *    prize, entry, host), the cover framed on the right.
 *  - "poster": no cover. The quiz's own poster (the same style as its card on
 *    the quiz classes page), title big in the middle, facts along the bottom.
 *  - "plain": the quiz can't be shown (not public, or the API is down).
 * Drawn on the server by next/og; pictures arrive as data URLs already checked
 * (see fetchPicture), so a bad upload can never break the card.
 */

export const CARD = { width: 1200, height: 630 };

export interface CardModel {
  look: "arena" | "poster" | "plain";
  title: string;
  /** Kind line over the brand, e.g. "Quiz classes" or "Quiz show". */
  kicker: string;
  tag: Tag | null;
  facts: Fact[];
  host: { name: string; avatar: string | null } | null;
  cover: string | null;
  style: PosterStyle;
}

const NAVY = "#0a1230";
const CYAN = "#3ee8ff";
const GOLD = "#ffc531";
const BRAND = "#6a57e5";
const OUTFIT = "Outfit";
const JAKARTA = "Jakarta";

// Bundled with the route (OFL fonts). If loading fails the card still draws in the default font.
const fonts = Promise.all([
  font(new URL("./fonts/outfit-700.ttf", import.meta.url), OUTFIT, 700),
  font(new URL("./fonts/jakarta-500.ttf", import.meta.url), JAKARTA, 500),
  font(new URL("./fonts/jakarta-700.ttf", import.meta.url), JAKARTA, 700),
]).then((list) => list.filter((f): f is NonNullable<typeof f> => f !== null));

// The Hallos app icon, bundled the same way.
const logo = bytes(new URL("../../../../public/icon-192.png", import.meta.url)).then((b) =>
  b ? `data:image/png;base64,${Buffer.from(b).toString("base64")}` : null,
);

/** A bundled file: read from disk on the server, fetched where it's a web URL. */
async function bytes(url: URL): Promise<ArrayBuffer | null> {
  try {
    if (url.protocol === "file:") {
      const [{ readFile }, { fileURLToPath }] = await Promise.all([import("node:fs/promises"), import("node:url")]);
      const b = await readFile(fileURLToPath(url));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    }
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

async function font(url: URL, name: string, weight: 500 | 700) {
  const data = await bytes(url);
  return data ? { name, data, weight, style: "normal" as const } : null;
}

/**
 * WhatsApp skips preview pictures that are too heavy (around 300 KB), and a
 * PNG with a photo is ~700 KB. So the card goes out as a JPEG (~100 KB) when
 * sharp (installed with Next) is there, and as the PNG when it isn't.
 */
async function toJpeg(png: ArrayBuffer): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(Buffer.from(png)).flatten({ background: NAVY }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  } catch {
    return null;
  }
}

/**
 * The finished picture. Drawn in full before answering, so if anything goes wrong
 * (an odd picture, a font) the plain Hallos card goes out instead of a broken image.
 */
export async function renderCard(model: CardModel, cacheSeconds = 300): Promise<Response> {
  const [list, icon] = await Promise.all([fonts, logo]);
  const draw = async (m: CardModel) =>
    new ImageResponse(<Card model={m} logo={icon} />, { ...CARD, fonts: list }).arrayBuffer();
  let png: ArrayBuffer;
  let seconds = cacheSeconds;
  try {
    png = await draw(model);
  } catch {
    png = await draw({ ...model, look: "plain", cover: null });
    seconds = 60;
  }
  const jpeg = await toJpeg(png);
  return new Response(jpeg ? new Uint8Array(jpeg) : png, {
    headers: {
      "Content-Type": jpeg ? "image/jpeg" : "image/png",
      "Cache-Control": `public, max-age=${seconds}, s-maxage=${seconds}, stale-while-revalidate=86400`,
    },
  });
}

export function Card({ model, logo = null }: { model: CardModel; logo?: string | null }) {
  if (model.look === "arena") return <ArenaCard model={model} logo={logo} />;
  if (model.look === "poster") return <PosterCard model={model} logo={logo} />;
  return <PlainCard model={model} logo={logo} />;
}

type Props = { model: CardModel; logo: string | null };

// ---------- Arena: a quiz with a cover ----------

function ArenaCard({ model, logo }: Props) {
  return (
    <Root background={NAVY}>
      <ArenaBackground />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 690, height: "100%", padding: "52px 0 52px 64px" }}>
        <Brand model={model} logo={logo} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          {model.tag ? <TagBox tag={model.tag} /> : null}
          <TwoTone title={model.title} size={titleSize(model.title, [76, 66, 56, 48, 42])} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <Facts facts={model.facts} />
          {model.host ? <Host host={model.host} /> : null}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, height: "100%", paddingRight: 24 }}>
        <div style={{ display: "flex", position: "relative", width: 430, height: 470 }}>
          <div
            style={{
              position: "absolute",
              left: -18,
              top: 18,
              width: 430,
              height: 470,
              borderRadius: 40,
              border: `2px solid ${GOLD}`,
              opacity: 0.55,
              transform: "rotate(-4deg)",
            }}
          />
          <div
            style={{
              display: "flex",
              width: 430,
              height: 470,
              borderRadius: 36,
              overflow: "hidden",
              border: `3px solid ${CYAN}`,
              boxShadow: `0 0 40px rgba(62,232,255,0.4), 0 24px 40px rgba(0,0,0,0.45)`,
              transform: "rotate(2deg)",
              backgroundColor: "#111a40",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img */}
            <img src={model.cover ?? ""} width={430} height={470} alt="" style={{ width: 430, height: 470, objectFit: "cover" }} />
          </div>
        </div>
      </div>
    </Root>
  );
}

// ---------- Poster: no cover ----------

function PosterCard({ model, logo }: Props) {
  const light = model.style === "comic";
  return (
    <Root background={BACKDROP[model.style]}>
      {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img */}
      <img src={backdropUrl(model.style)} width={CARD.width} height={CARD.height} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "44px 56px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {model.tag ? <TagPill tag={model.tag} /> : <div style={{ display: "flex" }} />}
          <Brand model={model} logo={logo} compact />
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", padding: "8px 40px" }}>
          <PosterTitle title={model.title} style={model.style} />
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 24,
            padding: "16px 22px",
            borderRadius: 28,
            backgroundColor: light ? "rgba(27,18,64,0.88)" : "rgba(6,10,30,0.72)",
            border: "1px solid rgba(255,255,255,0.14)",
          }}
        >
          <Facts facts={model.facts} compact />
          {model.host ? <Host host={model.host} compact /> : null}
        </div>
      </div>
    </Root>
  );
}

/** The poster's backdrop drawing as an SVG picture (the card renderer can't take React fragments inside an svg). */
function backdropUrl(style: PosterStyle): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice"><rect x="-50" y="-50" width="200" height="180" fill="${BACKDROP[style]}"/>${toMarkup(BACKDROPS[style])}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const ATTR: Record<string, string> = { strokeWidth: "stroke-width", strokeOpacity: "stroke-opacity", strokeDasharray: "stroke-dasharray", fontSize: "font-size", fontWeight: "font-weight", fontFamily: "font-family", textAnchor: "text-anchor", dominantBaseline: "dominant-baseline" };
const escape = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Plain SVG elements (and fragments, arrays, text) to markup. Enough for the poster drawings. */
function toMarkup(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return escape(String(node));
  if (Array.isArray(node)) return node.map(toMarkup).join("");
  if (typeof node === "object" && "props" in node) {
    const el = node as { type: unknown; props: Record<string, unknown> };
    const { children, ...rest } = el.props;
    if (typeof el.type !== "string") return toMarkup(children as ReactNode);
    const attrs = Object.entries(rest)
      .filter(([, v]) => v !== undefined && v !== null && typeof v !== "object" && typeof v !== "function")
      .map(([k, v]) => ` ${ATTR[k] ?? k}="${escape(String(v))}"`)
      .join("");
    return `<${el.type}${attrs}>${toMarkup(children as ReactNode)}</${el.type}>`;
  }
  return "";
}

// ---------- Plain: nothing to show ----------

function PlainCard({ model, logo }: Props) {
  return (
    <Root background={NAVY}>
      <ArenaBackground />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", gap: 26 }}>
        <Brand model={model} logo={logo} />
        <TagBox tag={{ text: "Win Morgan Points", tone: "gold" }} />
        <div style={{ display: "flex", fontFamily: OUTFIT, fontSize: 96, fontWeight: 700, letterSpacing: -1, lineHeight: 1 }}>
          <span style={{ color: "#fff" }}>QUIZ&nbsp;</span>
          <span style={{ color: CYAN }}>CLASSES</span>
        </div>
        <div style={{ display: "flex", fontFamily: JAKARTA, fontSize: 30, fontWeight: 500, color: "rgba(255,255,255,0.78)" }}>
          Play live with friends. Answer fast. Climb the board.
        </div>
      </div>
    </Root>
  );
}

// ---------- Pieces ----------

function Root({ background, children }: { background: string; children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: CARD.width,
        height: CARD.height,
        backgroundColor: background,
        color: "#fff",
        fontFamily: JAKARTA,
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  );
}

/** The leaderboard's stage: hex grid, two light beams, a cyan rim, soft glows. */
function ArenaBackground() {
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: CARD.width,
          height: CARD.height,
          backgroundImage: `radial-gradient(circle at 18% 12%, rgba(62,232,255,0.16), rgba(62,232,255,0) 45%), radial-gradient(circle at 82% 70%, rgba(106,87,229,0.42), rgba(106,87,229,0) 55%)`,
        }}
      />
      <svg width={CARD.width} height={CARD.height} viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          <pattern id="hex" width="36" height="62.4" patternUnits="userSpaceOnUse">
            <path d="M18 0 L36 10.2 L36 31.2 L18 41.4 L0 31.2 L0 10.2 Z" fill="none" stroke="rgba(62,232,255,0.07)" strokeWidth="1.4" />
          </pattern>
        </defs>
        <rect width="1200" height="630" fill="url(#hex)" />
        <path d="M120 0 L420 630 L250 630 Z" fill="rgba(120,170,255,0.06)" />
        <path d="M1080 0 L780 630 L950 630 Z" fill="rgba(120,170,255,0.06)" />
        <rect x="0" y="0" width="1200" height="5" fill={CYAN} opacity="0.7" />
      </svg>
    </>
  );
}

function Brand({ model, logo, compact = false }: Props & { compact?: boolean }) {
  const light = model.look === "poster" && model.style === "comic";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        ...(compact ? { padding: "8px 16px 8px 8px", borderRadius: 999, backgroundColor: light ? "rgba(27,18,64,0.88)" : "rgba(6,10,30,0.6)" } : {}),
      }}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img
        <img src={logo} width={44} height={44} alt="" style={{ borderRadius: 12 }} />
      ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, backgroundColor: BRAND, fontFamily: OUTFIT, fontSize: 26, fontWeight: 700 }}>
          H
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.05 }}>
        <span style={{ fontFamily: OUTFIT, fontSize: 28, fontWeight: 700, color: "#fff" }}>Hallos</span>
        <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, letterSpacing: 3, color: CYAN, textTransform: "uppercase" }}>{model.kicker}</span>
      </div>
    </div>
  );
}

const TONE: Record<Tag["tone"], { fg: string; border: string; bg: string }> = {
  live: { fg: "#fff", border: "#ff3b5c", bg: "rgba(255,59,92,0.9)" },
  cyan: { fg: CYAN, border: CYAN, bg: "rgba(62,232,255,0.08)" },
  gold: { fg: GOLD, border: GOLD, bg: "rgba(255,197,49,0.1)" },
  muted: { fg: "rgba(255,255,255,0.85)", border: "rgba(255,255,255,0.4)", bg: "rgba(255,255,255,0.06)" },
  team: { fg: "#fff", border: "#fff", bg: "rgba(255,255,255,0.08)" },
};

/** The boxed uppercase tag from the leaderboard heading. */
function TagBox({ tag }: { tag: Tag }) {
  const t = TONE[tag.tone];
  const border = tag.tone === "team" && tag.colour ? tag.colour : t.border;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        marginBottom: 22,
        padding: "8px 18px",
        borderRadius: 10,
        border: `2px solid ${border}`,
        backgroundColor: t.bg,
        color: t.fg,
        fontFamily: OUTFIT,
        fontSize: 24,
        fontWeight: 700,
        letterSpacing: 3,
        textTransform: "uppercase",
      }}
    >
      {tag.tone === "live" ? <div style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: "#fff" }} /> : null}
      {tag.tone === "team" ? <div style={{ width: 16, height: 16, borderRadius: 99, backgroundColor: tag.colour ?? CYAN }} /> : null}
      {tag.text}
    </div>
  );
}

/** The same tag as a dark pill, to sit on a poster. */
function TagPill({ tag }: { tag: Tag }) {
  const live = tag.tone === "live";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 22px",
        borderRadius: 999,
        backgroundColor: live ? "#ff3b5c" : "rgba(6,10,30,0.78)",
        border: `2px solid ${live ? "#ff3b5c" : tag.tone === "team" && tag.colour ? tag.colour : "rgba(62,232,255,0.7)"}`,
        color: "#fff",
        fontFamily: OUTFIT,
        fontSize: 24,
        fontWeight: 700,
        letterSpacing: 2,
        textTransform: "uppercase",
      }}
    >
      {live ? <div style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: "#fff" }} /> : null}
      {tag.tone === "team" ? <div style={{ width: 16, height: 16, borderRadius: 99, backgroundColor: tag.colour ?? CYAN }} /> : null}
      {tag.text}
    </div>
  );
}

function titleSize(title: string, steps: [number, number, number, number, number]) {
  const n = title.length;
  return n <= 14 ? steps[0] : n <= 24 ? steps[1] : n <= 36 ? steps[2] : n <= 52 ? steps[3] : steps[4];
}

const words = (title: string) => title.trim().split(/\s+/).filter(Boolean);

/** Bold uppercase, the last word in cyan: the leaderboard heading. */
function TwoTone({ title, size }: { title: string; size: number }) {
  const all = words(title);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", fontFamily: OUTFIT, fontSize: size, fontWeight: 700, lineHeight: 1.02, letterSpacing: -0.5, textTransform: "uppercase", maxWidth: 640 }}>
      {all.map((w, i) => (
        <span key={i} style={{ color: i === all.length - 1 && all.length > 1 ? CYAN : "#fff", marginRight: i === all.length - 1 ? 0 : size * 0.24 }}>
          {w}
        </span>
      ))}
    </div>
  );
}

/** A thick outline from eight shadows (the card renderer has no text stroke). */
function outline(colour: string, w: number, extra = "") {
  const d = [
    [w, 0], [-w, 0], [0, w], [0, -w], [w, w], [-w, -w], [w, -w], [-w, w],
  ];
  return [...d.map(([x, y]) => `${x}px ${y}px 0 ${colour}`), extra].filter(Boolean).join(", ");
}

/** The poster's title in its style, simplified for the card renderer. */
function PosterTitle({ title, style }: { title: string; style: PosterStyle }) {
  const size = titleSize(title, [112, 96, 80, 66, 56]);
  const all = words(title);
  const base: CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    fontFamily: OUTFIT,
    fontSize: size,
    fontWeight: 700,
    lineHeight: 1.04,
    textTransform: "uppercase",
    textAlign: "center",
    maxWidth: 1000,
  };
  const word = (w: string, i: number, look: CSSProperties) => (
    <span key={i} style={{ margin: `0 ${size * 0.12}px`, ...look }}>
      {w}
    </span>
  );
  switch (style) {
    case "bubble": {
      const colours = ["#ffd23f", "#ff8a3d", "#ff4f8b", "#3ec7ff"];
      const ink = "#1b1240";
      return (
        <div style={{ ...base, transform: "rotate(-3deg)" }}>
          {all.map((w, i) =>
            word(w, i, { color: colours[i % colours.length], textShadow: outline(ink, 4, `0 10px 0 ${ink}`), transform: `rotate(${i % 2 ? 3 : -2}deg)` }),
          )}
        </div>
      );
    }
    case "arcade": {
      const deep = ["#4b39c9", "#4535bb", "#3f30ad", "#38299e", "#30228b", "#271b77", "#20166a"];
      return (
        <div style={{ ...base, transform: "rotate(-2deg)" }}>
          {all.map((w, i) => word(w, i, { color: "#fff", textShadow: `${outline("#ffd23f", 2)}, ${deep.map((c, k) => `0 ${(k + 1) * 2 + 2}px 0 ${c}`).join(", ")}` }))}
        </div>
      );
    }
    case "sports":
      return (
        <div style={{ ...base, transform: "skewX(-9deg)" }}>
          {all.map((w, i) => {
            const red = i % 2 === (all.length > 1 ? 1 : 0);
            return word(w, i, { color: red ? "#ff3d3d" : "#ffd23f", textShadow: outline(red ? "#ffd23f" : "#7a1500", 3, "0 9px 0 #2a0800") });
          })}
        </div>
      );
    case "neon":
      return (
        <div style={base}>
          {all.map((w, i) => {
            const glow = i % 2 ? "#ff4fd8" : "#3ee8ff";
            return word(w, i, { color: "#f4feff", textShadow: `0 0 3px #fff, 0 0 12px ${glow}, 0 0 24px ${glow}` });
          })}
        </div>
      );
    case "comic": {
      const colours = ["#ffffff", "#3ec7ff", "#ff4f8b", "#6a57e5"];
      const ink = "#1b1240";
      return (
        <div style={base}>
          {all.map((w, i) => word(w, i, { color: colours[i % colours.length], textShadow: outline(ink, 4, `5px 8px 0 ${ink}`), transform: `rotate(${[-4, 3, -2, 4][i % 4]}deg)` }))}
        </div>
      );
    }
  }
}

function Facts({ facts, compact = false }: { facts: Fact[]; compact?: boolean }) {
  if (!facts.length) return <div style={{ display: "flex" }} />;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: compact ? 12 : 14 }}>
      {facts.map((f, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: compact ? "8px 16px" : "10px 18px",
            borderRadius: 14,
            border: `2px solid ${f.gold ? "rgba(255,197,49,0.75)" : "rgba(110,140,255,0.3)"}`,
            backgroundColor: f.gold ? "rgba(255,197,49,0.12)" : "rgba(255,255,255,0.05)",
            color: f.gold ? GOLD : "#fff",
            fontFamily: f.gold ? OUTFIT : JAKARTA,
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          <Icon name={f.icon} colour={f.gold ? GOLD : CYAN} />
          {f.text}
        </div>
      ))}
    </div>
  );
}

function Host({ host, compact = false }: { host: NonNullable<CardModel["host"]>; compact?: boolean }) {
  const size = compact ? 46 : 52;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {host.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img
        <img src={host.avatar} width={size} height={size} alt="" style={{ borderRadius: 99, border: `2px solid ${CYAN}`, objectFit: "cover" }} />
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: size,
            height: size,
            borderRadius: 99,
            backgroundColor: BRAND,
            border: `2px solid ${CYAN}`,
            fontFamily: OUTFIT,
            fontSize: 24,
            fontWeight: 700,
          }}
        >
          {host.name.trim().charAt(0).toUpperCase() || "H"}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
        <span style={{ fontSize: 17, fontWeight: 500, color: "rgba(255,255,255,0.6)" }}>Hosted by</span>
        <span style={{ fontSize: 24, fontWeight: 700, color: "#fff" }}>{host.name.length > 26 ? `${host.name.slice(0, 25)}…` : host.name}</span>
      </div>
    </div>
  );
}

/** Lucide-style icons as paths (24 × 24). */
const ICONS: Record<FactIcon, string[]> = {
  trophy: ["M6 9H4.5a2.5 2.5 0 0 1 0-5H6", "M18 9h1.5a2.5 2.5 0 0 0 0-5H18", "M4 22h16", "M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22", "M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22", "M18 2H6v7a6 6 0 0 0 12 0V2Z"],
  ticket: ["M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z", "M13 5v2", "M13 17v2", "M13 11v2"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  play: ["M6 3l14 9-14 9V3z"],
};

function Icon({ name, colour }: { name: FactIcon; colour: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={colour} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
