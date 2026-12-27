/**
 * Where to send a buyer once the backend has opened a checkout.
 *
 * Paystack and Stripe: their hosted page, as before. Whop: our own
 * /payments/checkout page, which embeds Whop's checkout inside Hallos, with
 * Whop's hosted page as the fallback if the embed can't load. The Whop sandbox
 * (payment test accounts) always uses the hosted page: Whop's embedded
 * checkout doesn't support the sandbox yet.
 */
export interface OpenedCheckout {
  gateway?: string;
  authorizationUrl?: string;
  checkoutUrl?: string;
  sessionUrl?: string;
  checkoutConfigurationId?: string;
  environment?: "production" | "sandbox";
  returnUrl?: string;
}

const WHOP_CONFIG = /^ch_[A-Za-z0-9]+$/;

export function checkoutDestination(opened: OpenedCheckout | undefined, details?: { title?: string; total?: number; currency?: string }): string | undefined {
  if (!opened) return undefined;
  const hosted = opened.authorizationUrl ?? opened.checkoutUrl ?? opened.sessionUrl;
  if (
    opened.gateway === "whop" &&
    opened.environment !== "sandbox" &&
    opened.checkoutConfigurationId &&
    WHOP_CONFIG.test(opened.checkoutConfigurationId) &&
    opened.returnUrl
  ) {
    const params = new URLSearchParams({ config: opened.checkoutConfigurationId, return: opened.returnUrl });
    if (hosted) params.set("fallback", hosted);
    if (details?.title) params.set("title", details.title.slice(0, 80));
    if (details?.total != null && details.currency) {
      params.set("total", String(details.total));
      params.set("currency", details.currency);
    }
    // Absolute: it's often assigned to a freshly opened (about:blank) payment tab.
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/payments/checkout?${params.toString()}`;
  }
  return hosted;
}

/** A Whop link is safe to follow only if it really is Whop's. */
export function isWhopUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "whop.com" || url.hostname.endsWith(".whop.com"));
  } catch {
    return false;
  }
}

/** Our own return link (this site, with or without www.), never somewhere else. */
export function isOwnUrl(value: string | null | undefined, origin: string): value is string {
  if (!value) return false;
  try {
    const target = new URL(value, origin);
    const here = new URL(origin);
    const bare = (host: string) => host.replace(/^www\./, "");
    return target.protocol === here.protocol && bare(target.host) === bare(here.host);
  } catch {
    return false;
  }
}

export const isWhopConfig = (value: string | null | undefined): value is string => Boolean(value && WHOP_CONFIG.test(value));
