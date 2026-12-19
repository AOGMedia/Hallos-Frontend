import type { Currency, FulfillmentState, Order, PaymentState, ProductType, PurchaseBlock, RefundStatus, VendorStatus } from "./types";

/**
 * Pure helpers: money (kept in minor units, shown in naira or dollars),
 * status labels, idempotency keys. Card checkout returns are read the same
 * way quiz classes read them.
 */

export { paymentReturn, withoutPaymentParams } from "@/features/quiz-classes/contestant/lib";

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

export const PAYMENT: Record<PaymentState, Label> = {
  pending: { label: "Awaiting payment", tone: "warning" },
  manual_review: { label: "In review", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  failed: { label: "Not paid", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
  partially_refunded: { label: "Part refunded", tone: "neutral" },
};

export const FULFILLMENT: Record<FulfillmentState, Label> = {
  unfulfilled: { label: "To do", tone: "warning" },
  processing: { label: "In progress", tone: "info" },
  fulfilled: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const REFUND: Record<RefundStatus, Label> = {
  pending: { label: "Refund requested", tone: "warning" },
  processing: { label: "Refund on its way", tone: "info" },
  succeeded: { label: "Refunded", tone: "success" },
  failed: { label: "Refund failed", tone: "danger" },
  rejected: { label: "Refund declined", tone: "neutral" },
};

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

/** "To do" is the seller's word; the buyer sees the same state from their side. */
const BUYER_WAITING: Label = { label: "With the seller", tone: "info" };

/** The one label that best says where an order is, for lists, from the buyer's or the seller's side. */
export function orderHeadline(order: Order, as: "buyer" | "seller" = "buyer"): Label {
  const refund = order.refunds[0];
  if (refund && refund.status !== "rejected" && order.paymentState === "paid") return REFUND[refund.status];
  if (order.paymentState !== "paid") return PAYMENT[order.paymentState];
  if (as === "buyer" && order.fulfillment.state === "unfulfilled") return BUYER_WAITING;
  return FULFILLMENT[order.fulfillment.state];
}

/** Whether the buyer can still ask for their money back. */
export const canRequestRefund = (order: Order) =>
  order.paymentState === "paid" && !order.refunds.some((r) => r.status === "pending" || r.status === "processing" || r.status === "succeeded");

/** Paid and still waiting on the seller. */
export const isToDo = (order: Order) =>
  order.paymentState === "paid" && (order.fulfillment.state === "unfulfilled" || order.fulfillment.state === "processing");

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
