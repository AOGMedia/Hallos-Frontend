"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useSignedIn } from "@/hooks/useSignedIn";
import { useOffer } from "../api";
import { BLOCK_TEXT, TYPE_LABEL, formatMinor, signInAndReturn } from "../lib";
import { StoreMark } from "../components/cards";
import { MarketGate, QueryFailed } from "../components/states";
import { OfferGallery } from "./Gallery";
import { CheckoutSheet, usePurchaseRefresh, useResumeCheckout } from "./Checkout";
import { LinkButton, PrimaryButton, success, tap } from "../components/ui";
import type { MarketConfig, OfferPage as OfferData, Order, ProductType } from "../types";

/** One offer: the page, the buy bar on phones, and opening checkout. */

const AFTER_BUYING: Record<ProductType, string> = {
  digital: "The seller sends it to your order page within a day.",
  service: "The seller gets in touch through your order to arrange it.",
  physical: "The seller ships it and posts tracking on your order.",
};

const orderHref = (order: Order, flag: "paid" | "review") => `/dashboard/orders/${encodeURIComponent(order.id)}?${flag}=1`;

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
  const [buying, setBuying] = useState<{ quantity: number } | null>(null);
  // Back from topping up: checkout opens again where they left it.
  useResumeCheckout(query.isSuccess && signedIn, (quantity) => setBuying({ quantity }));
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
    if (signedIn) setBuying({ quantity: 1 });
    else signInAndReturn(router.push);
  };

  return (
    <>
      <OfferColumns hero={<OfferGallery offer={offer} />}>
        <OfferHeading offer={offer} />
        <DesktopBuy offer={offer} onBuy={startBuying} />
        <StoreLink offer={offer} />
        {offer.description ? (
          <InfoSection id="mkt-about" title={`About this ${offer.type === "service" ? "service" : "item"}`}>
            <p className="whitespace-pre-line">{offer.description}</p>
          </InfoSection>
        ) : null}
        <InfoSection id="mkt-after" title="After you buy">
          <p>{AFTER_BUYING[offer.type]} Hallos holds your payment until you confirm you got it. If it doesn’t come, your money goes back to your wallet.</p>
        </InfoSection>
      </OfferColumns>
      <BuyBar offer={offer} onBuy={startBuying} />
      {buying ? (
        <CheckoutSheet
          offer={offer}
          config={config}
          initialQuantity={buying.quantity}
          onClose={() => setBuying(null)}
          onDone={(result) => {
            refresh(result.order);
            setBuying(null);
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

