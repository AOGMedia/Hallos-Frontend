"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { loadWhop } from "@whop/elements";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { isOwnUrl, isWhopConfig, isWhopUrl } from "@/lib/payments/checkout";

/**
 * Whop's checkout, embedded in a Hallos page. The buyer never leaves Hallos to
 * pay; Whop sends them to the return link (our verify page) when they're done,
 * and the payment is confirmed there from Whop itself, never from this page.
 * If the embed can't load, the buyer is offered Whop's own secure page instead.
 */
export default function WhopCheckoutPage() {
  return (
    <Suspense fallback={<Shell><Loading /></Shell>}>
      <WhopCheckout />
    </Suspense>
  );
}

const LOAD_TIMEOUT_MS = 15000;
// Hallos is dark with a violet accent; Whop's closest theme.
const APPEARANCE = { theme: { appearance: "dark" as const, accentColor: "iris" as const, grayColor: "slate" as const } };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background-darker">
      <div className="container mx-auto max-w-xl px-4 py-6 lg:py-10">{children}</div>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-text-primary">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <div className="text-description">Loading secure checkout…</div>
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M7 10V7a5 5 0 0 1 10 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="4" y="10" width="16" height="11" rx="2.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function WhopCheckout() {
  const params = useSearchParams();
  const config = params.get("config");
  const returnUrl = params.get("return");
  const fallback = params.get("fallback");
  const title = params.get("title");
  const total = Number(params.get("total"));
  const currency = params.get("currency");

  const [origin, setOrigin] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);

  const safeFallback = isWhopUrl(fallback) ? fallback : null;
  const valid = origin !== null && isWhopConfig(config) && isOwnUrl(returnUrl, origin);
  // Load the SDK once per page, and only when there's something valid to show.
  const elements = useMemo(() => (valid ? loadWhop() : null), [valid]);

  // A checkout that never finishes loading is as bad as one that fails.
  useEffect(() => {
    if (!valid || !loading) return;
    const timer = window.setTimeout(() => setFailed(true), LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [valid, loading]);

  if (origin === null) return <Shell><Loading /></Shell>;

  if (!valid) {
    return (
      <Shell>
        <div className="rounded-2xl bg-[rgba(234,234,234,0.06)] p-6 text-center text-text-primary">
          <div className="text-medium font-semibold">This checkout link isn’t valid</div>
          <p className="mt-2 text-description">Go back and press pay again to start a new checkout.</p>
          {safeFallback ? (
            <a href={safeFallback} className="mt-5 inline-flex rounded-full bg-primary px-6 py-[12px] text-small text-white hover:opacity-90">
              Pay on Whop’s secure page
            </a>
          ) : null}
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mb-5 flex items-center justify-between gap-3">
        <button type="button" onClick={() => window.history.back()} className="text-regular hover:opacity-80">
          Back
        </button>
        <span className="inline-flex items-center gap-1.5 text-muted-small">
          <LockIcon /> Secure checkout by Whop
        </span>
      </div>

      {title || (Number.isFinite(total) && total > 0 && currency) ? (
        <div className="mb-4 flex items-start justify-between gap-4 rounded-2xl bg-[rgba(234,234,234,0.06)] px-5 py-4 text-text-primary">
          <div className="min-w-0">
            <div className="text-muted-small">You’re paying for</div>
            <div className="truncate text-medium font-semibold">{title ?? "Your purchase"}</div>
          </div>
          {Number.isFinite(total) && total > 0 && currency ? (
            <div className="shrink-0 text-right">
              <div className="text-muted-small">Total</div>
              <div className="text-medium font-semibold">{formatMoney(total, currency)}</div>
            </div>
          ) : null}
        </div>
      ) : null}

      {failed ? (
        <div className="rounded-2xl bg-[rgba(234,234,234,0.06)] p-6 text-center text-text-primary">
          <div className="text-medium font-semibold">The checkout is taking too long to load</div>
          <p className="mt-2 text-description">You can finish paying on Whop’s secure page. You’ll come straight back here afterwards.</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {safeFallback ? (
              <a href={safeFallback} className="rounded-full bg-primary px-6 py-[12px] text-small text-white hover:opacity-90">
                Continue on Whop
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full border border-[rgba(106,87,229,1)] px-6 py-[12px] text-small text-[#eaeaea] hover:bg-[rgba(106,87,229,0.05)]"
            >
              Try again
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-[rgba(234,234,234,0.04)] p-2 md:p-4">
          <WhopElements elements={elements} appearance={APPEARANCE} onLoadError={() => setFailed(true)}>
            <Checkout checkoutConfiguration={config} returnUrl={returnUrl} onLoadingChange={(isLoading) => setLoading(isLoading)} fallback={<Loading />}>
              <CheckoutElement fallback={<Loading />} />
            </Checkout>
          </WhopElements>
        </div>
      )}

      <p className="mt-4 text-center text-muted-small">
        Card, bank transfer and other methods Whop offers in your country. Hallos never sees your card details.
      </p>
    </Shell>
  );
}
