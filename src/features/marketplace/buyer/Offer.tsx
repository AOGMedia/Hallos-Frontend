"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, CreditCard, Wallet } from "lucide-react";
import { useSignedIn } from "@/hooks/useSignedIn";
import { MarketApiError, marketApi, marketKeys, useOffer } from "../api";
import { BLOCK_TEXT, TYPE_LABEL, formatMinor, newIdempotencyKey, paymentReturn, signInAndReturn, withoutPaymentParams } from "../lib";
import { OfferCover, StoreMark } from "../components/cards";
import { MarketGate, QueryFailed } from "../components/states";
import { ErrorText, LinkButton, NoticeBar, PrimaryButton, Sheet, ShareButton, Stepper, success, tap, type Notice } from "../components/ui";
import type { CheckoutResult, Currency, MarketConfig, OfferPage as OfferData, Order, PayMethod, ProductType } from "../types";

/** One offer and buying it: the page, the buy bar, the checkout sheet, the card checkout return. */

const AFTER_BUYING: Record<ProductType, string> = {
  digital: "The seller delivers it to your order page, usually soon after you pay.",
  service: "The seller gets in touch through your order to arrange a time.",
  physical: "The seller arranges delivery and posts updates on your order.",
};

const orderHref = (order: Order, flag: "paid" | "review") => `/dashboard/orders/${encodeURIComponent(order.id)}?${flag}=1`;

/** After any purchase: the order is known, lists and stock are stale. */
function usePurchaseRefresh(offerId: string) {
  const queryClient = useQueryClient();
  return (order: Order) => {
    queryClient.setQueryData(marketKeys.order(order.id), order);
    void queryClient.invalidateQueries({ queryKey: marketKeys.myOrders() });
    void queryClient.invalidateQueries({ queryKey: marketKeys.offer(offerId) });
    void queryClient.invalidateQueries({ queryKey: [...marketKeys.all, "browse"] });
  };
}

/**
 * Back from card checkout (?payment=done&reference=…): ask how it went, once,
 * after the page has loaded. Paid goes straight to the order.
 */
function useCheckoutReturn(ready: boolean, onOrder: (order: Order) => void): Notice {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice>(null);
  const handled = useRef(false);
  const onOrderRef = useRef(onOrder);
  onOrderRef.current = onOrder;

  useEffect(() => {
    if (!ready || handled.current) return;
    const back = paymentReturn(new URLSearchParams(window.location.search));
    if (!back) return;
    handled.current = true;
    window.history.replaceState(window.history.state, "", withoutPaymentParams(window.location.href));
    if (back.cancelled) return setNotice({ tone: "info", text: "Payment cancelled. You haven’t been charged." });
    if (!back.reference) return setNotice({ tone: "info", text: "If you paid, your order appears in Your orders within a minute." });
    setNotice({ tone: "info", text: "Checking your payment…", busy: true });
    marketApi
      .verify(back.reference)
      .then((order) => {
        onOrderRef.current(order);
        if (order.paymentState !== "paid") {
          return setNotice({ tone: "info", text: "We haven’t received your payment yet. If you paid, your order appears in Your orders within a minute." });
        }
        success();
        router.replace(orderHref(order, "paid"));
      })
      .catch((e) => setNotice({ tone: "danger", text: e instanceof Error ? e.message : "We couldn’t check your payment yet." }));
  }, [ready, router]);

  return notice;
}

// ── /marketplace/offers/[id] ───────────────────────────────────────────────

export function OfferPage({ id }: { id: string }) {
  return (
    <MarketGate shell="public" wide>
      {(config) => (
        <div className="mx-auto max-w-3xl lg:max-w-none">
          <OfferDetail id={id} config={config} />
        </div>
      )}
    </MarketGate>
  );
}

function OfferDetail({ id, config }: { id: string; config: MarketConfig }) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const query = useOffer(id);
  const refresh = usePurchaseRefresh(id);
  const notice = useCheckoutReturn(query.isSuccess, refresh);
  const [buying, setBuying] = useState(false);
  const offer = query.data;

  if (query.isLoading) return <OfferSkeleton />;
  if (!offer) {
    return (
      <QueryFailed
        error={query.error}
        retry={() => void query.refetch()}
        failTitle="Couldn’t load this offer"
        missing={{ title: "This offer isn’t available", text: "It may have sold out for good, or the store took it down.", href: "/marketplace", cta: "Browse the marketplace" }}
      />
    );
  }

  const startBuying = () => {
    tap();
    if (signedIn) setBuying(true);
    else signInAndReturn(router.push);
  };

  return (
    <>
      <NoticeBar notice={notice} />
      <OfferColumns hero={<OfferHero offer={offer} />}>
        <OfferHeading offer={offer} />
        <DesktopBuy offer={offer} onBuy={startBuying} />
        <StoreLink offer={offer} />
        {offer.description ? (
          <InfoSection id="mkt-about" title={`About this ${offer.type === "service" ? "service" : "item"}`}>
            <p className="whitespace-pre-line">{offer.description}</p>
          </InfoSection>
        ) : null}
        <InfoSection id="mkt-after" title="After you buy">
          <p>{AFTER_BUYING[offer.type]} Payments are held by Hallos, and you can ask for a refund if it doesn’t arrive.</p>
        </InfoSection>
      </OfferColumns>
      <BuyBar offer={offer} onBuy={startBuying} />
      {buying ? (
        <CheckoutSheet
          offer={offer}
          cardEnabled={config.cardPayments[offer.currency]}
          onClose={() => setBuying(false)}
          onDone={(result) => {
            refresh(result.order);
            setBuying(false);
            if (result.status === "paid") success();
            router.push(orderHref(result.order, result.status === "paid" ? "paid" : "review"));
          }}
        />
      ) : null}
    </>
  );
}

/** One column on phones and tablets; on desktop the picture stays in view beside the details. */
function OfferColumns({ hero, children }: { hero: ReactNode; children: ReactNode }) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
      <div className="lg:sticky lg:top-24">{hero}</div>
      <div>{children}</div>
    </div>
  );
}

function OfferHero({ offer }: { offer: OfferData }) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/[0.06] bg-[#161c2b]">
      <OfferCover imageUrl={offer.imageUrl} type={offer.type} priority size="lg" className="aspect-[4/3] w-full sm:aspect-[16/10] lg:aspect-[4/3]" />
      <div className="absolute right-3 top-3">
        <ShareButton title={offer.title} label="Share this offer" className="bg-[#0b1020]/85 hover:bg-[#0b1020]" />
      </div>
    </div>
  );
}

function OfferHeading({ offer }: { offer: OfferData }) {
  const lowStock = offer.stock !== null && offer.stock > 0 && offer.stock <= 5;
  return (
    <div className="mt-6 space-y-2 lg:mt-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{TYPE_LABEL[offer.type]}</p>
      <h1 className="text-[26px] font-bold leading-tight">{offer.title}</h1>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-[28px] font-bold tabular-nums">{formatMinor(offer.priceMinor, offer.currency)}</p>
        {lowStock ? <p className="text-sm font-semibold text-[#ffc85c]">Only {offer.stock} left</p> : null}
      </div>
    </div>
  );
}

function StoreLink({ offer }: { offer: OfferData }) {
  return (
    <Link
      href={`/marketplace/stores/${encodeURIComponent(offer.store.slug)}`}
      className="mt-6 flex touch-manipulation items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#161c2b] p-3 transition hover:border-white/15 active:scale-[0.99] motion-reduce:transform-none"
    >
      <StoreMark store={offer.store} size="h-11 w-11 text-sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{offer.store.name}</p>
        <p className="text-[13px] text-white/50">
          {offer.store.offerCount} {offer.store.offerCount === 1 ? "offer" : "offers"} · Visit store
        </p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-white/40" aria-hidden />
    </Link>
  );
}

function InfoSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8 space-y-2">
      <h2 id={id} className="text-[17px] font-semibold">
        {title}
      </h2>
      <div className="text-[15px] leading-relaxed text-white/70">{children}</div>
    </section>
  );
}

/** Buy, or Edit on your own offer, or why it can't be bought. */
function BuyAction({ offer, onBuy }: { offer: OfferData; onBuy: () => void }) {
  const blocked = offer.purchase.reason;
  if (blocked === "own_offer") {
    return (
      <LinkButton href={`/dashboard/store/offers/${encodeURIComponent(offer.id)}`} tone="secondary" className="min-h-[52px] px-4">
        Edit offer
      </LinkButton>
    );
  }
  return (
    <PrimaryButton disabled={Boolean(blocked)} onClick={onBuy}>
      {blocked === "sold_out" ? "Sold out" : "Buy now"}
    </PrimaryButton>
  );
}

/** Desktop: Buy sits right under the price, no bar needed. */
function DesktopBuy({ offer, onBuy }: { offer: OfferData; onBuy: () => void }) {
  const blocked = offer.purchase.reason;
  return (
    <div className="mt-6 hidden max-w-sm lg:block">
      <BuyAction offer={offer} onBuy={onBuy} />
      {blocked && blocked !== "own_offer" ? <p className="mt-2 text-sm text-white/50">{BLOCK_TEXT[blocked]}</p> : null}
    </div>
  );
}

/** Phones and tablets: pinned to the bottom, price and Buy always in reach of a thumb. */
function BuyBar({ offer, onBuy }: { offer: OfferData; onBuy: () => void }) {
  const blocked = offer.purchase.reason;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0b1020] pb-[max(env(safe-area-inset-bottom),12px)] pt-3 lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-bold tabular-nums">{formatMinor(offer.priceMinor, offer.currency)}</p>
          <p className="truncate text-xs text-white/50">{blocked ? BLOCK_TEXT[blocked] : offer.store.name}</p>
        </div>
        <div className="w-44 shrink-0 sm:w-56">
          <BuyAction offer={offer} onBuy={onBuy} />
        </div>
      </div>
    </div>
  );
}

function OfferSkeleton() {
  const bone = "animate-pulse bg-white/[0.06]";
  return (
    <div aria-busy="true" aria-label="Loading">
      <OfferColumns hero={<div className={`aspect-[4/3] w-full rounded-3xl sm:aspect-[16/10] lg:aspect-[4/3] ${bone}`} />}>
        <div className={`mt-6 h-4 w-16 rounded-lg lg:mt-0 ${bone}`} />
        <div className={`mt-3 h-8 w-2/3 rounded-xl ${bone}`} />
        <div className={`mt-3 h-8 w-1/4 rounded-xl ${bone}`} />
        <div className={`mt-6 h-[68px] w-full rounded-2xl ${bone}`} />
      </OfferColumns>
    </div>
  );
}

// ── Checkout ───────────────────────────────────────────────────────────────

type Shortfall = { amountMinor: number; currency: Currency };

/**
 * How many (when it can be more than one), wallet or card, pay. Wallet
 * payments finish here; card payments leave for secure checkout and come back to
 * the offer page. One idempotency key per attempt: a retried tap never charges twice.
 */
function CheckoutSheet({
  offer,
  cardEnabled,
  onClose,
  onDone,
}: {
  offer: OfferData;
  cardEnabled: boolean;
  onClose: () => void;
  onDone: (result: Exclude<CheckoutResult, { status: "checkout" }>) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [method, setMethod] = useState<PayMethod>("wallet");
  const { pay, busy, error, shortfall, reset } = useCheckout(offer);
  const total = offer.priceMinor * quantity;
  const amount = formatMinor(total, offer.currency);

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    reset();
  };

  return (
    <Sheet
      title="Checkout"
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} onClick={() => void pay(quantity, method).then((r) => r && onDone(r))}>
          {method === "card" ? `Pay ${amount} by card` : `Pay ${amount} from wallet`}
        </PrimaryButton>
      }
    >
      <div className="space-y-6 pt-1">
        <LineItem offer={offer} />
        {offer.purchase.maxQuantity > 1 ? (
          <div className="rounded-2xl bg-[#0f1422] px-4">
            <Stepper label="Quantity" value={quantity} min={1} max={offer.purchase.maxQuantity} onChange={change(setQuantity)} />
          </div>
        ) : null}
        <PayMethodPicker value={method} cardEnabled={cardEnabled} onChange={change(setMethod)} />
        <Totals unitMinor={offer.priceMinor} quantity={quantity} currency={offer.currency} />
        <p className="text-[13px] leading-relaxed text-white/45">{AFTER_BUYING[offer.type]} If something goes wrong, you can ask for a refund from your order.</p>
        {error ? <ShortfallAlert error={error} shortfall={shortfall} canUseCard={cardEnabled && method !== "card"} onUseCard={() => change(setMethod)("card")} /> : null}
      </div>
    </Sheet>
  );
}

/** Sends the checkout and sorts out the answer. Card checkouts leave the page. */
function useCheckout(offer: OfferData) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shortfall, setShortfall] = useState<Shortfall | null>(null);
  // Same attempt (same quantity and method) keeps its key; changing either starts a new one.
  const attempt = useRef<{ sig: string; key: string } | null>(null);

  const reset = () => {
    setError(null);
    setShortfall(null);
  };

  const pay = async (quantity: number, method: PayMethod) => {
    const sig = `${quantity}:${method}`;
    if (attempt.current?.sig !== sig) attempt.current = { sig, key: newIdempotencyKey("mkt-checkout") };
    setBusy(true);
    reset();
    try {
      const result = await marketApi.checkout(offer.id, { quantity, method }, attempt.current.key);
      if (result.status === "checkout") {
        window.location.assign(result.url);
        return null;
      }
      return result;
    } catch (e) {
      if (e instanceof MarketApiError && e.status === 402 && typeof e.details?.shortfallMinor === "number") {
        setShortfall({ amountMinor: e.details.shortfallMinor as number, currency: offer.currency });
      }
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
      return null;
    }
  };

  return { pay, busy, error, shortfall, reset };
}

function LineItem({ offer }: { offer: OfferData }) {
  return (
    <div className="flex items-center gap-3">
      <OfferCover imageUrl={offer.imageUrl} type={offer.type} size="sm" className="h-12 w-12 shrink-0 overflow-hidden rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-white">{offer.title}</p>
        <p className="truncate text-[13px] text-white/50">{offer.store.name}</p>
      </div>
      <p className="shrink-0 text-[15px] font-semibold tabular-nums text-white">{formatMinor(offer.priceMinor, offer.currency)}</p>
    </div>
  );
}

function PayMethodPicker({ value, cardEnabled, onChange }: { value: PayMethod; cardEnabled: boolean; onChange: (method: PayMethod) => void }) {
  const options = [
    { value: "wallet" as const, label: "Wallet", hint: "Instant", Icon: Wallet, disabled: false },
    { value: "card" as const, label: "Card", hint: cardEnabled ? "Debit or credit" : "Not available", Icon: CreditCard, disabled: !cardEnabled },
  ];
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-white/90">Pay with</p>
      <div role="radiogroup" aria-label="Pay with" className="grid grid-cols-2 gap-2">
        {options.map(({ value: v, label, hint, Icon, disabled }) => {
          const selected = value === v;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => {
                tap();
                onChange(v);
              }}
              className={`flex min-h-[64px] touch-manipulation items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-40 motion-reduce:transform-none ${
                selected ? "border-primary bg-primary/15" : "border-white/10 bg-[#0f1422] hover:border-white/20"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0 text-white/70" aria-hidden />
              <span>
                <span className="block text-[15px] font-semibold text-white">{label}</span>
                <span className="block text-xs text-white/50">{hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Totals({ unitMinor, quantity, currency }: { unitMinor: number; quantity: number; currency: Currency }) {
  return (
    <dl className="space-y-2 border-t border-white/[0.06] pt-4 text-[15px]">
      {quantity > 1 ? (
        <div className="flex justify-between text-white/60">
          <dt>
            {quantity} × {formatMinor(unitMinor, currency)}
          </dt>
          <dd className="tabular-nums">{formatMinor(unitMinor * quantity, currency)}</dd>
        </div>
      ) : null}
      <div className="flex justify-between font-semibold text-white">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatMinor(unitMinor * quantity, currency)}</dd>
      </div>
    </dl>
  );
}

/** The error, plus top up / pay by card when the wallet was short. */
function ShortfallAlert({ error, shortfall, canUseCard, onUseCard }: { error: string; shortfall: Shortfall | null; canUseCard: boolean; onUseCard: () => void }) {
  if (!shortfall) return <ErrorText>{error}</ErrorText>;
  return (
    <div role="alert" className="space-y-2 rounded-2xl bg-[#f5313b]/10 px-4 py-3 text-sm text-[#ff7a80]">
      <p>{error}</p>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Link href="/dashboard/wallet" className="inline-flex min-h-10 items-center font-semibold text-white underline underline-offset-4">
          Top up {formatMinor(shortfall.amountMinor, shortfall.currency)}
        </Link>
        {canUseCard ? (
          <button type="button" onClick={onUseCard} className="inline-flex min-h-10 items-center font-semibold text-white underline underline-offset-4">
            Pay by card instead
          </button>
        ) : null}
      </div>
    </div>
  );
}
