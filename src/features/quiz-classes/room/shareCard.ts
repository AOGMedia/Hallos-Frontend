import { formatMoney, ordinal } from "../lib/draft";
import type { Currency } from "../api";

/**
 * The results share card: a 1080 × 1350 picture (the 4:5 shape WhatsApp status,
 * Instagram and X all show in full) drawn in the browser. No library, no server
 * round trip, nothing extra to download.
 */
export interface ShareCardInput {
  title: string;
  place: number;
  players: number;
  points: number;
  correct: number;
  prize?: { amount: number; currency: Currency } | null;
  team?: { name: string; colour: string } | null;
  /** Shown at the bottom, e.g. hallos.net */
  site: string;
}

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const BRAND = "#6a57e5";
const BACKGROUND = "#0d0f18";
const MEDALS: Record<number, string> = { 1: "#ffb020", 2: "#c7cbd6", 3: "#d08a52" };

/** The words on the card, kept apart from the drawing so they can be tested. */
export function shareCardText(input: ShareCardInput) {
  return {
    lead: "I finished",
    place: ordinal(input.place),
    outOf: `out of ${input.players} ${input.players === 1 ? "player" : "players"}`,
    stats: [
      { value: `${input.points}`, label: input.points === 1 ? "point" : "points" },
      { value: `${input.correct}`, label: input.correct === 1 ? "correct answer" : "correct answers" },
    ],
    prize: input.prize && input.prize.amount > 0 ? `Won ${formatMoney(input.prize.amount, input.prize.currency)}` : null,
    footer: `Play live quizzes on ${input.site}`,
  };
}

/** Splits text into at most `max` lines that fit `width`, ending the last with … if it's cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1];
  while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  kept[max - 1] = `${last.trimEnd()}…`;
  return kept;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * The site logo, recoloured for the dark card (its artwork is dark-on-light).
 * Null if it can't load; the card then writes the name instead.
 */
async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const svg = await (await fetch("/transparentlogo.svg")).text();
    // A white tile and white name; the H cut out in the card's background colour.
    const swapped = svg
      .replace(/fill="#1F2636"/gi, `fill="${BACKGROUND}"`)
      .replace(/fill="(white|#1F2937)"/gi, 'fill="#ffffff"');
    const url = URL.createObjectURL(new Blob([swapped], { type: "image/svg+xml" }));
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("logo"));
      img.src = url;
    });
    URL.revokeObjectURL(url);
    return img;
  } catch {
    return null;
  }
}

/** Draws the card onto a 2D context sized CARD_WIDTH × CARD_HEIGHT. */
export function drawShareCard(ctx: CanvasRenderingContext2D, input: ShareCardInput, fontFamily: string, logo: HTMLImageElement | null = null) {
  const text = shareCardText(input);
  const font = (weight: number, size: number) => `${weight} ${size}px ${fontFamily}`;
  const centre = CARD_WIDTH / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Top: the wordmark and what this is.
  ctx.textAlign = "left";
  if (logo) {
    ctx.drawImage(logo, 80, 80, 248, 74); // the logo's own 124 × 37, doubled
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.font = font(800, 60);
    ctx.fillText("Hallos", 80, 130);
  }
  ctx.textAlign = "right";
  ctx.font = font(700, 30);
  ctx.fillStyle = "#a99bff";
  ctx.fillText("LIVE QUIZ", CARD_WIDTH - 80, 124);
  ctx.textAlign = "center";

  // The brand card with the finish.
  const top = 240;
  const height = 700;
  roundRect(ctx, 80, top, CARD_WIDTH - 160, height, 56);
  ctx.fillStyle = BRAND;
  ctx.fill();

  // The medal sits on the card's top edge.
  const medal = MEDALS[input.place];
  ctx.beginPath();
  ctx.arc(centre, top, 74, 0, Math.PI * 2);
  ctx.fillStyle = BACKGROUND;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centre, top, 62, 0, Math.PI * 2);
  ctx.fillStyle = medal ?? "#ffffff";
  ctx.fill();
  ctx.fillStyle = medal ? "#1b1530" : BRAND;
  ctx.font = font(800, 60);
  ctx.textBaseline = "middle";
  ctx.fillText(String(input.place), centre, top + 4);
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = font(600, 46);
  ctx.fillText(text.lead, centre, top + 150);
  ctx.fillStyle = "#ffffff";
  ctx.font = font(800, 230);
  ctx.fillText(text.place, centre, top + 380);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = font(500, 42);
  ctx.fillText(text.outOf, centre, top + 450);

  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(160, top + 505, CARD_WIDTH - 320, 2);

  text.stats.forEach((stat, i) => {
    const x = CARD_WIDTH / 4 + (i * CARD_WIDTH) / 2 + (i === 0 ? 40 : -40);
    ctx.fillStyle = "#ffffff";
    ctx.font = font(800, 76);
    ctx.fillText(stat.value, x, top + 615);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = font(500, 34);
    ctx.fillText(stat.label, x, top + 665);
  });

  // Below the card: the quiz, the team, the prize.
  let y = top + height + 100;
  ctx.fillStyle = "#ffffff";
  ctx.font = font(700, 52);
  // With a team and a prize below it, the title keeps to one line so nothing crowds the footer.
  for (const line of wrap(ctx, input.title, CARD_WIDTH - 200, input.team && text.prize ? 1 : 2)) {
    ctx.fillText(line, centre, y);
    y += 64;
  }
  if (input.team) {
    ctx.font = font(600, 34);
    const label = `Team ${input.team.name}`;
    const w = ctx.measureText(label).width;
    ctx.beginPath();
    ctx.arc(centre - w / 2 - 22, y - 12, 12, 0, Math.PI * 2);
    ctx.fillStyle = input.team.colour;
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(label, centre + 10, y);
    y += 50;
  }
  if (text.prize) {
    ctx.font = font(800, 40);
    const w = ctx.measureText(text.prize).width + 72;
    roundRect(ctx, centre - w / 2, y - 6, w, 72, 36);
    ctx.fillStyle = "#ffb020";
    ctx.fill();
    ctx.fillStyle = "#1b1530";
    ctx.textBaseline = "middle";
    ctx.fillText(text.prize, centre, y + 31);
    ctx.textBaseline = "alphabetic";
  }

  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.font = font(500, 32);
  ctx.fillText(text.footer, centre, CARD_HEIGHT - 60);
}

/** The card as a PNG file, ready to share or save. */
export async function makeShareCard(input: ShareCardInput): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  // Use the site's own font once it has loaded.
  const [logo] = await Promise.all([loadLogo(), document.fonts?.ready]);
  const fontFamily = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  drawShareCard(ctx, input, fontFamily, logo);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("No image");
  return new File([blob], "hallos-quiz-result.png", { type: "image/png" });
}
