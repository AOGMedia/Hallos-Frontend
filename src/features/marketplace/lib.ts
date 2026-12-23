import type { Currency, HoldReason, Order, OrderStage, ProblemReason, ProductType, PurchaseBlock, VendorStatus } from "./types";

/**
 * Pure helpers: money (kept in minor units, shown in naira or dollars),
 * order stages in each side's words, deadlines, idempotency keys.
 */

// ── Money ──────────────────────────────────────────────────────────────────

const SYMBOL: Record<Currency, string> = { NGN: "₦", USD: "$" };
export const currencySymbol = (currency: Currency) => SYMBOL[currency];

/** "₦25,000", "$12.50": whole amounts without decimals, others with two. */
export function formatMinor(minor: number, currency: Currency): string {
  const major = minor / 100;
  const whole = Number.isInteger(major);
  return `${SYMBOL[currency]}${major.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** What someone typed ("25,000", "12.5") → minor units, or null if it isn't a usable amount. */
export function parseMajor(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  const minor = Math.round(Number(clean) * 100);
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Minor units → the text an amount field starts with ("25000", "12.50"). */
export function minorToInput(minor: number): string {
  const major = minor / 100;
  return Number.isInteger(major) ? String(major) : major.toFixed(2);
}

// ── Statuses ───────────────────────────────────────────────────────────────

export type Tone = "neutral" | "info" | "warning" | "success" | "danger";
type Label = { label: string; tone: Tone };

export const TYPE_LABEL: Record<ProductType, string> = { digital: "Digital", service: "Service", physical: "Physical" };

export const TYPE_HINT: Record<ProductType, string> = {
  digital: "A file, template or anything you send online",
  service: "Coaching, a review or work you do for them",
  physical: "Something you post or hand over",
};

/** An order's stage in the buyer's words. */
const BUYER_STAGE: Record<OrderStage, Label> = {
  in_review: { label: "Being checked", tone: "info" },
  to_deliver: { label: "With the seller", tone: "info" },
  shipped: { label: "On the way", tone: "info" },
  delivered: { label: "Confirm you got it", tone: "warning" },
  problem: { label: "Problem reported", tone: "danger" },
  with_hallos: { label: "Hallos is deciding", tone: "neutral" },
  complete: { label: "Complete", tone: "success" },
  cancelled: { label: "Refunded", tone: "neutral" },
  refunded: { label: "Refunded", tone: "neutral" },
};

/** The same stages in the seller's words. */
const SELLER_STAGE: Record<OrderStage, Label> = {
  in_review: { label: "Being checked", tone: "info" },
  to_deliver: { label: "To deliver", tone: "warning" },
  shipped: { label: "Shipped", tone: "info" },
  delivered: { label: "Buyer confirming", tone: "info" },
  problem: { label: "Problem reported", tone: "danger" },
  with_hallos: { label: "Hallos is deciding", tone: "neutral" },
  complete: { label: "Paid", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  refunded: { label: "Refunded", tone: "neutral" },
};

/** The one label that best says where an order is, for lists, from the buyer's or the seller's side. */
export const orderHeadline = (order: Order, as: "buyer" | "seller" = "buyer"): Label => (as === "buyer" ? BUYER_STAGE : SELLER_STAGE)[order.stage];

/** Stages where the money is still held. */
export const isHeld = (order: Order) => order.escrow.state === "held";

/**
 * The seller's side of the money. While it's held: what they'll get if the buyer
 * confirms. Once settled: what actually reached them (released minus the fee),
 * so a refund shows 0 and a split shows only their part.
 */
export function sellerMoney(order: Order): { feeMinor: number; netMinor: number; settled: boolean } {
  if (isHeld(order)) return { feeMinor: order.grossMinor - order.sellerNetMinor, netMinor: order.sellerNetMinor, settled: false };
  return { feeMinor: order.escrow.feeMinor, netMinor: Math.max(0, order.escrow.releasedMinor - order.escrow.feeMinor), settled: true };
}

/** The buyer needs to confirm or report. */
export const needsBuyer = (order: Order) => order.stage === "delivered";

/** The seller has something to do: deliver, finish shipping or answer a problem. */
export const needsSeller = (order: Order) => order.stage === "to_deliver" || order.stage === "shipped" || order.stage === "problem";

/** The seller missed the delivery deadline, so the buyer can cancel for a full refund. */
export const isLate = (order: Order, now = Date.now()) =>
  order.stage === "to_deliver" && order.delivery.deliverBy !== null && Date.parse(order.delivery.deliverBy) < now;

export const HOLD_REASON: Record<HoldReason, { label: string; color: string }> = {
  confirming: { label: "Buyer confirming", color: "bg-primary" },
  to_deliver: { label: "To deliver", color: "bg-[#9f7f9d]" },
  problem: { label: "Problem open", color: "bg-[#ff7a80]" },
  with_hallos: { label: "With Hallos", color: "bg-white/35" },
};

/** Why an order's money is held, for the seller's earnings. */
export function holdReason(order: Order): HoldReason {
  if (order.stage === "problem") return "problem";
  if (order.stage === "with_hallos") return "with_hallos";
  if (order.stage === "delivered") return "confirming";
  return "to_deliver";
}

export const PROBLEM_LABEL: Record<ProblemReason, string> = {
  damaged: "It’s damaged",
  not_as_described: "Not what I ordered",
  wrong_item: "Wrong item",
  not_arrived: "It didn’t arrive",
  other: "Something else",
};

// ── Time ───────────────────────────────────────────────────────────────────

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** "3 days left", "5 hrs left", "Under an hour left", or "Overdue". */
export function timeLeft(iso: string, now = Date.now()): string {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return "Overdue";
  if (ms < HOUR) return "Under an hour left";
  if (ms < DAY) return `${Math.floor(ms / HOUR)} hr${ms < 2 * HOUR ? "" : "s"} left`;
  const days = Math.round(ms / DAY); // nearest day, so it agrees with the date shown beside it
  return `${days} day${days === 1 ? "" : "s"} left`;
}

/** How much of a window has gone, 0 to 1, for countdown rings. */
export function elapsed(startIso: string, endIso: string, now = Date.now()): number {
  const start = Date.parse(startIso);
  const span = Date.parse(endIso) - start;
  return span > 0 ? Math.min(1, Math.max(0, (now - start) / span)) : 1;
}

/** "Fri, 27 Dec". */
export function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** "today", "yesterday" or "on 21 Dec", to finish a sentence. */
export function relativeDay(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return "today";
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "yesterday";
  return `on ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

/** "09:40" today, "Yesterday", or "21 Dec". */
export function whenLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const VENDOR: Record<VendorStatus, Label> = {
  pending: { label: "In review", tone: "info" },
  approved: { label: "Open", tone: "success" },
  rejected: { label: "Not approved", tone: "danger" },
  suspended: { label: "Suspended", tone: "danger" },
};

export const BLOCK_TEXT: Record<PurchaseBlock, string> = {
  own_offer: "This is your offer.",
  sold_out: "Sold out.",
  store_closed: "This store is closed right now.",
  unavailable: "This isn’t available right now.",
};

/** "18 Dec 2026", or "18 Dec 2026, 4:05 pm" with the time. */
export function dateLabel(iso: string, withTime = false): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  });
}

// ── Actions ────────────────────────────────────────────────────────────────

/** A fresh key for one money-moving attempt; reuse it when retrying that same attempt. */
export function newIdempotencyKey(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

/** Sends a visitor to sign in and back here afterwards (the site's usual flow). */
export function signInAndReturn(push: (href: string) => void): void {
  const here = window.location.pathname + window.location.search;
  try {
    localStorage.setItem("auth_redirect", here);
  } catch {
    // Private mode: the redirect param still brings them back.
  }
  push(`/signin?redirect=${encodeURIComponent(here)}`);
}

/** Native share sheet, or copy the link where there isn't one. Returns true when it copied. */
export async function shareLink(title: string): Promise<boolean> {
  const url = window.location.origin + window.location.pathname;
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return false;
    }
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // Closing the share sheet isn't an error.
    return false;
  }
}
