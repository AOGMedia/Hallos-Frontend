import type { QuizCard, QuizPage } from "./api";

/**
 * Coming back from card checkout: the gateway adds its reference to our return
 * link. Stripe: ?payment=done&session_id=cs_...; Paystack: ?payment=done&reference=LQR-...
 * (older Paystack links use trxref); Whop: ?payment=done&gateway=whop&reference=LQW-...
 * plus its own &payment=pay_...&status=succeeded|failed|canceled.
 * Null when this isn't a return from checkout.
 */
export function paymentReturn(params: URLSearchParams): { reference: string | null; cancelled: boolean } | null {
  const payment = params.get("payment");
  if (payment === "cancelled") return { reference: null, cancelled: true };
  if (params.get("gateway") === "whop" && params.get("status") === "canceled") return { reference: null, cancelled: true };
  if (payment !== "done") return null;
  const reference = params.get("session_id") || params.get("reference") || params.get("trxref");
  return { reference: reference && reference.length <= 120 ? reference : null, cancelled: false };
}

/** The link without the checkout leftovers, so a refresh doesn't verify again. */
export function withoutPaymentParams(href: string): string {
  const url = new URL(href);
  for (const key of ["payment", "session_id", "reference", "trxref", "gateway", "status", "currency"]) url.searchParams.delete(key);
  return url.pathname + url.search + url.hash;
}

export const placesLeft = (quiz: Pick<QuizCard, "registered" | "maxContestants">) => Math.max(0, quiz.maxContestants - quiz.registered);

/** "Today 6:00 PM", "Tomorrow 9:30 AM", "Sat 20 Dec, 6:00 PM". */
export function startLabel(iso: string, now = new Date()): string {
  const start = new Date(iso);
  const time = start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(start) - day(now)) / 86_400_000);
  if (diff === 0) return `Today ${time}`;
  if (diff === 1) return `Tomorrow ${time}`;
  return start.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** "in 3 h 20 min", "in 2 days", or null once it has started. */
export function countdown(iso: string, now = Date.now()): string | null {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return null;
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `in ${hours} h ${minutes % 60} min` : `in ${hours} h`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

/** Why registering isn't possible right now (shown instead of the button), or null. */
export function closedReason(quiz: QuizPage, now = Date.now()): string | null {
  if (quiz.isHost) return "You’re the host of this quiz.";
  if (quiz.status === "live") return "This quiz has started.";
  if (quiz.status === "ended") return "This quiz has ended.";
  if (quiz.status === "cancelled") return "This quiz was cancelled.";
  if (quiz.status !== "open") return "This quiz isn’t open for registration yet.";
  if (new Date(quiz.startsAt).getTime() <= now) return "This quiz has started.";
  if (placesLeft(quiz) === 0) return "This quiz is full.";
  return null;
}
