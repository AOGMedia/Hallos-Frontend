"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { MarketApiError, marketApi, marketKeys, useWalletBalances } from "../api";
import { currencySymbol, formatMinor, newIdempotencyKey } from "../lib";
import { OfferCover } from "../components/cards";
import { ErrorText, PrimaryButton, Sheet, Stepper } from "../components/ui";
import type { CheckoutResult, Currency, MarketConfig, OfferPage, Order } from "../types";

/**
 * Checkout: wallet only, from the wallet in the offer's currency. When it's
 * short, one button tops up the difference with the normal wallet top-up and
 * comes back here (?resume=1) to finish. Hallos holds the payment until the
 * buyer confirms.
 */

/** The wallet top-up's own minimums (see TopUpModal), in minor units. */
const MIN_TOP_UP: Record<Currency, number> = { NGN: 140_000, USD: 100 };
const WALLET_NAME: Record<Currency, string> = { NGN: "Naira wallet", USD: "Dollar wallet" };

/** After any purchase: the order is known, lists, stock and the wallet are stale. */
export function usePurchaseRefresh(offerId: string) {
  const queryClient = useQueryClient();
  return (order: Order) => {
    queryClient.setQueryData(marketKeys.order(order.id), order);
    void queryClient.invalidateQueries({ queryKey: marketKeys.myOrders() });
    void queryClient.invalidateQueries({ queryKey: marketKeys.offer(offerId) });
    void queryClient.invalidateQueries({ queryKey: marketKeys.wallet() });
    void queryClient.invalidateQueries({ queryKey: [...marketKeys.all, "browse"] });
  };
}

/** Back from a top-up (?resume=1&qty=2): reopen checkout once, then tidy the address. */
export function useResumeCheckout(ready: boolean, open: (quantity: number) => void) {
  const done = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    if (!ready || done.current) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("resume")) return;
    done.current = true;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    openRef.current(Math.max(1, Number(params.get("qty")) || 1));
  }, [ready]);
}

export function CheckoutSheet({
  offer,
  config,
  initialQuantity,
  onClose,
  onDone,
}: {
  offer: OfferPage;
  config: MarketConfig;
  initialQuantity: number;
  onClose: () => void;
  onDone: (result: CheckoutResult) => void;
}) {
  const [quantity, setQuantity] = useState(Math.min(initialQuantity, offer.purchase.maxQuantity));
  const balances = useWalletBalances();
  const { pay, topUp, busy, error, reset } = useCheckout(offer);
  const total = offer.priceMinor * quantity;
  const balance = balances.data?.[offer.currency];
  const short = balance === undefined ? 0 : Math.max(0, total - balance);
  const topUpBy = short ? Math.max(short, MIN_TOP_UP[offer.currency]) : 0;
  const days = config.timings.deliverDays[offer.type];

  return (
    <Sheet
      title="Checkout"
      onClose={onClose}
      footer={
        short ? (
          <PrimaryButton busy={busy} onClick={() => void topUp(topUpBy, quantity)}>
            Top up {formatMinor(topUpBy, offer.currency)} and pay
          </PrimaryButton>
        ) : (
          <PrimaryButton busy={busy} disabled={balance === undefined} onClick={() => void pay(quantity).then((r) => r && onDone(r))}>
            Pay {formatMinor(total, offer.currency)}
          </PrimaryButton>
        )
      }
    >
      <div className="space-y-5 pt-1">
        <div className="flex items-center gap-3">
          <OfferCover imageUrl={offer.imageUrl} type={offer.type} size="sm" className="h-12 w-12 shrink-0 overflow-hidden rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-white">{offer.title}</p>
            <p className="truncate text-[13px] text-white/50">
              {offer.store.name} · {offer.type === "physical" ? "Ships" : "Delivered"} within {days} {days === 1 ? "day" : "days"}
            </p>
          </div>
        </div>
        {offer.purchase.maxQuantity > 1 ? (
          <div className="rounded-2xl bg-[#0f1422] px-4">
            <Stepper
              label="Quantity"
              value={quantity}
              min={1}
              max={offer.purchase.maxQuantity}
              onChange={(q) => {
                setQuantity(q);
                reset();
              }}
            />
          </div>
        ) : null}
        <WalletCard currency={offer.currency} balance={balance} total={total} short={short} failed={balances.isError} />
        <dl className="space-y-2 border-t border-white/[0.06] pt-4 text-[15px]">
          {quantity > 1 ? (
            <div className="flex justify-between text-white/60">
              <dt>
                {quantity} × {formatMinor(offer.priceMinor, offer.currency)}
              </dt>
              <dd className="tabular-nums">{formatMinor(total, offer.currency)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-bold text-white">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatMinor(total, offer.currency)}</dd>
          </div>
        </dl>
        <p className="flex gap-2.5 rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-relaxed text-white/60">
          <ShieldCheck className="mt-px h-[18px] w-[18px] shrink-0 text-[#b3a7ff]" aria-hidden />
          Hallos holds your payment until you confirm you got it. If something’s wrong, it comes back to your wallet.
        </p>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}

/** The wallet that pays: its balance, and how far short it is. */
function WalletCard({ currency, balance, total, short, failed }: { currency: Currency; balance: number | undefined; total: number; short: number; failed: boolean }) {
  const other: Currency = currency === "NGN" ? "USD" : "NGN";
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-white/90">Pay from</p>
      <div className="rounded-[20px] border border-primary/50 bg-primary/[0.07] p-4">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-primary text-[17px] font-extrabold">
            {currencySymbol(currency)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{WALLET_NAME[currency]}</p>
            <p className="text-[13px] text-white/45">This item is priced in {currency === "NGN" ? "naira" : "dollars"}</p>
          </div>
          <div className="text-right">
            {balance === undefined ? (
              failed ? (
                <p className="text-[13px] text-white/45">Balance unavailable</p>
              ) : (
                <span className="block h-5 w-16 animate-pulse rounded-md bg-white/10" aria-label="Loading balance" />
              )
            ) : (
              <p className="text-[17px] font-bold tabular-nums">{formatMinor(balance, currency)}</p>
            )}
            <p className="text-xs text-white/40">Balance</p>
          </div>
        </div>
        {short && balance !== undefined ? (
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={balance} aria-label="Wallet balance towards the total">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, Math.min(100, (balance / total) * 100))}%` }} />
            </div>
            <p className="mt-2 flex justify-between gap-3 text-[13px] text-white/45">
              <span className="tabular-nums">
                {formatMinor(balance, currency)} of {formatMinor(total, currency)}
              </span>
              <b className="font-bold tabular-nums text-[#ffc46b]">{formatMinor(short, currency)} short</b>
            </p>
          </div>
        ) : null}
      </div>
      <p className="px-1 text-[13px] text-white/40">Your {other === "USD" ? "dollar" : "naira"} wallet can’t pay for {currency === "NGN" ? "naira" : "dollar"} items.</p>
    </div>
  );
}

/** Pays from the wallet, or starts a top-up that comes back here. One key per attempt. */
function useCheckout(offer: OfferPage) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Same quantity keeps its key; a new quantity is a new attempt.
  const attempt = useRef<{ quantity: number; key: string } | null>(null);
  const reset = () => setError(null);

  const pay = async (quantity: number): Promise<CheckoutResult | null> => {
    if (attempt.current?.quantity !== quantity) attempt.current = { quantity, key: newIdempotencyKey("mkt-checkout") };
    setBusy(true);
    reset();
    try {
      return await marketApi.checkout(offer.id, { quantity }, attempt.current.key);
    } catch (e) {
      // Short after all (spent elsewhere meanwhile): show the real balance and the top-up button.
      if (e instanceof MarketApiError && e.status === 402) void queryClient.invalidateQueries({ queryKey: marketKeys.wallet() });
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
      return null;
    }
  };

  const topUp = async (amountMinor: number, quantity: number) => {
    setBusy(true);
    reset();
    try {
      const back = `/marketplace/offers/${encodeURIComponent(offer.id)}?resume=1&qty=${quantity}`;
      const { url } = await marketApi.startTopUp(offer.currency, amountMinor, back);
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t start the top-up. Try again.");
      setBusy(false);
    }
  };

  return { pay, topUp, busy, error, reset };
}
