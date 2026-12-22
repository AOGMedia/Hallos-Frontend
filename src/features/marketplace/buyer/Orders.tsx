"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, Clock, Copy, Download, Flag, Loader2, PackageCheck, Scale, ShoppingBag, Star, Truck, Wallet, type LucideIcon } from "lucide-react";
import { marketApi, marketKeys, useMarketEnabled, useMyOrders, useOrder } from "../api";
import { dayLabel, formatMinor, isLate, needsBuyer, relativeDay, timeLeft, whenLabel } from "../lib";
import { OfferCover, OrderList, RowsSkeleton } from "../components/cards";
import { MoneyTrail } from "../components/MoneyTrail";
import { ProblemThread } from "../components/Thread";
import { EmptyScene, LoadFailed, MarketGate, QueryFailed } from "../components/states";
import { LinkButton, NoticeBar, PageSpinner, PrimaryButton, success, tap, type Notice } from "../components/ui";
import { CancelSheet, ConfirmSheet, ReportSheet } from "./OrderSheets";
import type { Order } from "../types";

/**
 * The buyer's orders. Paid money is held by Hallos until they confirm, so the
 * order page leads with where the order is, where the money is, and the one
 * thing to do next, pinned to the bottom on phones.
 */

const orderHref = (order: Order) => `/dashboard/orders/${encodeURIComponent(order.id)}`;

// ── /dashboard/orders ──────────────────────────────────────────────────────

export function MyOrders() {
  return <MarketGate shell="dashboard">{() => <OrdersList />}</MarketGate>;
}

function OrdersList() {
  const orders = useMyOrders();
  const all = orders.data ?? [];
  const waiting = all.filter(needsBuyer);
  return (
    <>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Your orders</h1>
          <p className="mt-1 text-sm text-white/55">What you’ve bought on the marketplace.</p>
        </div>
        <LinkButton href="/marketplace" className="min-h-11 shrink-0 px-4 text-sm">
          Browse
        </LinkButton>
      </div>
      {orders.isLoading ? (
        <RowsSkeleton />
      ) : orders.isError ? (
        <LoadFailed title="Couldn’t load your orders" error={orders.error} retry={() => void orders.refetch()} />
      ) : all.length ? (
        <div className="space-y-7">
          {waiting.length ? (
            <section aria-labelledby="mkt-needs-you" className="space-y-2.5">
              <h2 id="mkt-needs-you" className="px-1 text-[13px] font-semibold text-white/45">
                Needs you
              </h2>
              {waiting.map((o) => (
                <ConfirmCard key={o.id} order={o} />
              ))}
            </section>
          ) : null}
          <section aria-label="All orders" className="space-y-2.5">
            {waiting.length ? <h2 className="px-1 text-[13px] font-semibold text-white/45">All orders</h2> : null}
            <OrderList orders={all} hrefFor={orderHref} />
          </section>
        </div>
      ) : (
        <EmptyScene
          kind="no-orders"
          title="No orders yet"
          text="When you buy something on the marketplace, it shows up here with its delivery updates."
          action={<LinkButton href="/marketplace">Browse the marketplace</LinkButton>}
        />
      )}
    </>
  );
}

/** "Did your order arrive?" with the two answers, for the orders list and the dashboard. */
export function ConfirmCard({ order }: { order: Order }) {
  return (
    <div className="rounded-[22px] border border-primary/30 bg-[#161c2b] p-4">
      <div className="flex items-center gap-3">
        <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-2xl" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold">Did your order arrive?</p>
          <p className="truncate text-[13px] text-white/60">
            {order.offer.title} · {order.delivery.confirmBy ? `confirm by ${dayLabel(order.delivery.confirmBy)}` : "delivered"}
          </p>
        </div>
      </div>
      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <LinkButton href={`${orderHref(order)}?confirm=1`} className="min-h-[46px] px-3 text-[14.5px]">
          <Check className="h-4 w-4" aria-hidden /> I got it
        </LinkButton>
        <LinkButton href={orderHref(order)} tone="secondary" className="min-h-[46px] px-3 text-[14.5px]">
          See order
        </LinkButton>
      </div>
    </div>
  );
}

/** For the dashboard home: orders waiting on the buyer, if any. Renders nothing otherwise. */
export function OrdersNeedingYou({ className = "" }: { className?: string }) {
  const orders = useMyOrders(useMarketEnabled());
  const waiting = (orders.data ?? []).filter(needsBuyer);
  if (!waiting.length) return null;
  return (
    <section aria-label="Orders waiting for you" className={`space-y-2.5 text-white ${className}`}>
      {waiting.slice(0, 2).map((o) => (
        <ConfirmCard key={o.id} order={o} />
      ))}
    </section>
  );
}

// ── /dashboard/orders/[id] ─────────────────────────────────────────────────

export function OrderPage({ id }: { id: string }) {
  return <MarketGate shell="dashboard">{() => <OrderDetail id={id} />}</MarketGate>;
}

type SheetName = "confirm" | "report" | "cancel" | null;

/** Arrived from paying (?paid=1, ?review=1) or from "I got it" on a card (?confirm=1): act once, then tidy the address. */
function useArrival(order: Order | undefined, open: (sheet: SheetName) => void): [Notice, (n: Notice) => void] {
  const [notice, setNotice] = useState<Notice>(null);
  const read = useRef(false);
  useEffect(() => {
    if (read.current || !order) return;
    read.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has("paid")) setNotice({ tone: "success", text: "Paid. Hallos holds your money until you confirm you got it." });
    else if (params.has("review")) setNotice({ tone: "info", text: "Large orders get a quick check by our team. Your wallet isn’t charged until it’s approved." });
    else if (params.has("confirm") && needsBuyer(order)) open("confirm");
    else return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [order, open]);
  return [notice, setNotice];
}

function OrderDetail({ id }: { id: string }) {
  const query = useOrder(id);
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<SheetName>(null);
  const order = query.data;
  const [notice, setNotice] = useArrival(order, setSheet);

  if (query.isLoading) return <PageSpinner />;
  if (!order) {
    return (
      <QueryFailed
        error={query.error}
        retry={() => void query.refetch()}
        failTitle="Couldn’t load this order"
        missing={{ title: "We can’t find that order", text: "It may belong to another account. Your orders are all in one place.", href: "/dashboard/orders", cta: "See your orders" }}
      />
    );
  }

  const update = (next: Order, text: string) => {
    queryClient.setQueryData(marketKeys.order(next.id), next);
    void queryClient.invalidateQueries({ queryKey: marketKeys.myOrders() });
    void queryClient.invalidateQueries({ queryKey: marketKeys.wallet() });
    setSheet(null);
    success();
    setNotice({ tone: "success", text });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-xl pb-28 lg:pb-0">
      <Link href="/dashboard/orders" className="-ml-2 mb-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-white/60 transition hover:text-white">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Your orders
      </Link>
      <NoticeBar notice={notice} />
      <StageHero order={order} />
      <OrderActions order={order} onOpen={setSheet} />
      <div className="space-y-6">
        <MoneyTrail order={order} as="buyer" />
        <ItemRow order={order} />
        <DownloadCard order={order} />
        <SellerNote order={order} />
        <ProblemThread
          order={order}
          as="buyer"
          onSend={async (input) => {
            queryClient.setQueryData(marketKeys.order(order.id), await marketApi.sendMessage(order.id, input));
          }}
        />
        {order.review ? <ReviewCard order={order} /> : null}
        <Updates order={order} />
        <Details order={order} />
      </div>
      {sheet === "confirm" ? <ConfirmSheet order={order} onClose={() => setSheet(null)} onDone={(o) => update(o, `Thanks! ${o.store.name} has been paid.`)} /> : null}
      {sheet === "report" ? <ReportSheet order={order} onClose={() => setSheet(null)} onDone={(o) => update(o, "Sent. Your money stays held while you sort it out.")} /> : null}
      {sheet === "cancel" ? <CancelSheet order={order} onClose={() => setSheet(null)} onDone={(o) => update(o, `Cancelled. ${formatMinor(o.grossMinor, o.currency)} is back in your wallet.`)} /> : null}
    </div>
  );
}

// ── The top: where the order is ────────────────────────────────────────────

type Tone = "violet" | "green" | "amber" | "red" | "grey";
const BADGE: Record<Tone, string> = {
  violet: "bg-primary/[0.16] text-[#b3a7ff]",
  green: "bg-[#4fe3a0]/[0.12] text-[#4fe3a0]",
  amber: "bg-[#ffc46b]/[0.12] text-[#ffc46b]",
  red: "bg-[#f5313b]/[0.13] text-[#ff7a80]",
  grey: "bg-white/[0.07] text-white/70",
};

const BY_WORD = { physical: "Ships by", digital: "Arrives by", service: "Done by" } as const;

function heroFor(order: Order): { Icon: LucideIcon; tone: Tone; title: string; text: ReactNode } {
  const store = <b className="font-semibold text-white">{order.store.name}</b>;
  const amount = formatMinor(order.grossMinor, order.currency);
  const wallet = order.currency === "NGN" ? "naira" : "dollar";
  const d = order.delivery;
  switch (order.stage) {
    case "in_review":
      return { Icon: Clock, tone: "grey", title: "Being checked", text: "Large orders get a quick check by our team. Your wallet isn’t charged until it’s approved." };
    case "to_deliver":
      if (isLate(order)) {
        return { Icon: Flag, tone: "red", title: "The seller is late", text: <>{store} didn’t deliver by {dayLabel(d.deliverBy!)}. You can cancel and get {amount} back at once, or keep waiting.</> };
      }
      return {
        Icon: Clock,
        tone: "amber",
        title: `${BY_WORD[order.offer.type]} ${dayLabel(d.deliverBy!)}`,
        text: <>{store} has {timeLeft(d.deliverBy!).replace(" left", "")}. If they don’t deliver in time, you can cancel and get your money back at once.</>,
      };
    case "shipped":
      return { Icon: Truck, tone: "violet", title: "On the way", text: <>Shipped {d.shippedAt ? relativeDay(d.shippedAt) : ""}. Tap “I got it” when it arrives, or tell us if it doesn’t.</> };
    case "delivered":
      return {
        Icon: PackageCheck,
        tone: "violet",
        title: d.deliveredAt ? `${order.offer.type === "service" ? "Done" : "Delivered"} ${relativeDay(d.deliveredAt)}` : "Delivered",
        text: (
          <>
            Check your {order.offer.title.toLowerCase()}. When you confirm, Hallos pays {store}.{d.confirmBy ? ` Please answer by ${dayLabel(d.confirmBy)}.` : ""}
          </>
        ),
      };
    case "problem":
      return { Icon: Flag, tone: "red", title: "You reported a problem", text: <>{store} can reply until {dayLabel(order.problem!.replyBy)}. If you can’t agree, Hallos decides. Your money stays held.</> };
    case "with_hallos":
      return order.problem
        ? { Icon: Scale, tone: "grey", title: "Hallos is deciding", text: "Our team is looking at the conversation and the proof. Your money stays held until they decide, and we’ll let you know." }
        : { Icon: Scale, tone: "grey", title: "Did you get it?", text: "You didn’t answer in time, so our team is checking the seller’s proof. You can still confirm or report a problem." };
    case "complete":
      return order.decision
        ? { Icon: Check, tone: "green", title: "Settled", text: <>Hallos released the payment to {store}.</> }
        : { Icon: Check, tone: "green", title: "All done", text: <>Thanks for confirming. {store} has been paid.</> };
    case "cancelled":
      return { Icon: Wallet, tone: "green", title: "Refunded", text: `${amount} is back in your ${wallet} wallet.` };
    case "refunded":
      return order.escrow.state === "split"
        ? { Icon: Wallet, tone: "green", title: "Partly refunded", text: `${formatMinor(order.escrow.refundedMinor, order.currency)} came back to your ${wallet} wallet. The rest went to the seller.` }
        : { Icon: Wallet, tone: "green", title: "Refunded", text: `${amount} is back in your ${wallet} wallet.` };
  }
}

function StageHero({ order }: { order: Order }) {
  const { Icon, tone, title, text } = heroFor(order);
  return (
    <header className="px-1 pb-5 pt-2">
      <span className={`mb-4 flex h-[52px] w-[52px] items-center justify-center rounded-[18px] ${BADGE[tone]}`}>
        <Icon className="h-[26px] w-[26px]" strokeWidth={1.9} aria-hidden />
      </span>
      <h1 className="text-[26px] font-bold leading-tight tracking-[-0.01em]">{title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-white/65">{text}</p>
    </header>
  );
}

/**
 * The next step. Pinned to the bottom on phones and tablets, inline on desktop.
 * Nothing is shown when there's nothing to do.
 */
function OrderActions({ order, onOpen }: { order: Order; onOpen: (sheet: SheetName) => void }) {
  const canAnswer = order.stage === "delivered" || order.stage === "shipped" || (order.stage === "with_hallos" && !order.problem);
  const late = isLate(order);
  let main: ReactNode = null;
  let extra: ReactNode = null;
  if (canAnswer) {
    main = (
      <PrimaryButton onClick={() => onOpen("confirm")}>
        <Check className="h-5 w-5" aria-hidden /> I got it
      </PrimaryButton>
    );
    extra = <QuietButton onClick={() => onOpen("report")}>{order.stage === "shipped" ? "It hasn’t arrived" : "Report a problem"}</QuietButton>;
  } else if (late) {
    main = <PrimaryButton onClick={() => onOpen("cancel")}>Cancel and get my money back</PrimaryButton>;
    extra = <p className="py-2 text-center text-[13px] text-white/45">Or keep waiting. You can cancel any time until it’s delivered.</p>;
  } else if (order.stage === "complete" || order.stage === "cancelled" || order.stage === "refunded") {
    main = (
      <LinkButton href={`/marketplace/offers/${encodeURIComponent(order.offer.id)}`} tone="secondary">
        <ShoppingBag className="h-5 w-5" aria-hidden /> {order.stage === "complete" ? "Buy again" : "See the offer"}
      </LinkButton>
    );
  }
  if (!main) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0b1020] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 lg:static lg:mb-6 lg:border-0 lg:bg-transparent lg:p-0">
      <div className="mx-auto grid max-w-xl gap-1 lg:max-w-none lg:grid-cols-2 lg:gap-2">
        {main}
        {extra}
      </div>
    </div>
  );
}

function QuietButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => {
        tap();
        onClick();
      }}
      className="flex min-h-11 touch-manipulation items-center justify-center rounded-2xl px-4 text-[15px] font-semibold text-white/65 transition hover:text-white lg:min-h-[52px] lg:border lg:border-white/12 lg:bg-white/[0.04]"
    >
      {children}
    </button>
  );
}

// ── The rest of the page ───────────────────────────────────────────────────

function ItemRow({ order }: { order: Order }) {
  return (
    <Link
      href={`/marketplace/offers/${encodeURIComponent(order.offer.id)}`}
      className="flex touch-manipulation items-center gap-3 rounded-[20px] bg-[#161c2b] p-3 pr-4 transition hover:bg-[#1a2133] active:scale-[0.99] motion-reduce:transform-none"
    >
      <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[14px]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{order.offer.title}</p>
        <p className="truncate text-[13px] text-white/45">
          {order.store.name} · Qty {order.quantity}
        </p>
      </div>
      <p className="shrink-0 text-[15px] font-bold tabular-nums">{formatMinor(order.grossMinor, order.currency)}</p>
    </Link>
  );
}

/** Digital orders: the download, fetched fresh each time (and each open is recorded). */
function DownloadCard({ order }: { order: Order }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  if (!order.delivery.download || !order.delivery.deliveredAt || order.stage === "cancelled" || order.stage === "refunded") return null;

  const open = async () => {
    tap();
    // Opened before the request so phones don't treat it as a pop-up.
    const tab = window.open("", "_blank");
    setBusy(true);
    setError(null);
    try {
      const { url } = await marketApi.openDownload(order.id);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      void queryClient.invalidateQueries({ queryKey: marketKeys.order(order.id) });
    } catch (e) {
      tab?.close();
      setError(e instanceof Error ? e.message : "Couldn’t open it. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-[#161c2b] p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-primary/[0.16] text-[#b3a7ff]">
        <Download className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">Your download</p>
        <p className="text-[13px] text-white/45">{error ?? "Ready from the seller"}</p>
      </div>
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy}
        className="flex h-10 shrink-0 touch-manipulation items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Open
      </button>
    </div>
  );
}

function SellerNote({ order }: { order: Order }) {
  const { note, tracking } = order.delivery;
  if (!note && !tracking) return null;
  return (
    <section aria-labelledby="mkt-note" className="space-y-2">
      <h2 id="mkt-note" className="px-1 text-[13px] font-semibold text-white/45">
        From the seller
      </h2>
      <div className="space-y-2 rounded-[20px] bg-[#161c2b] p-4">
        {tracking ? (
          <p className="flex items-center gap-2 text-[15px]">
            <Truck className="h-4 w-4 text-white/50" aria-hidden /> Tracking <span className="font-semibold tabular-nums">{tracking}</span>
          </p>
        ) : null}
        {note ? <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-white/85">{note}</p> : null}
      </div>
    </section>
  );
}

function ReviewCard({ order }: { order: Order }) {
  const r = order.review!;
  return (
    <section aria-labelledby="mkt-review" className="space-y-2">
      <h2 id="mkt-review" className="px-1 text-[13px] font-semibold text-white/45">
        Your rating
      </h2>
      <div className="rounded-[20px] bg-[#161c2b] p-4">
        <div className="flex gap-0.5" aria-label={`${r.stars} out of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className={`h-[18px] w-[18px] ${n <= r.stars ? "fill-[#ffc46b] text-[#ffc46b]" : "text-white/20"}`} strokeWidth={1.6} aria-hidden />
          ))}
        </div>
        {r.comment ? <p className="mt-2 text-[15px] leading-relaxed text-white/80">“{r.comment}”</p> : null}
        <p className="mt-2 text-xs text-white/40">Shown on {order.store.name}’s store</p>
      </div>
    </section>
  );
}

/** What happened, newest first, from the order's own dates. */
function Updates({ order }: { order: Order }) {
  const d = order.delivery;
  const wallet = order.currency === "NGN" ? "naira" : "dollar";
  const events: Array<{ at: string; title: string; sub?: string }> = [];
  if (order.paidAt) events.push({ at: order.paidAt, title: `Paid from your ${wallet} wallet` });
  if (d.shippedAt) events.push({ at: d.shippedAt, title: "Shipped", sub: d.tracking ? `Tracking ${d.tracking}` : undefined });
  if (d.deliveredAt) events.push({ at: d.deliveredAt, title: order.offer.type === "service" ? "Marked done by the seller" : order.offer.type === "digital" ? "Sent by the seller" : "Delivered" });
  if (d.download?.lastOpenedAt) events.push({ at: d.download.lastOpenedAt, title: "You opened the download", sub: d.download.opens > 1 ? `${d.download.opens} times` : undefined });
  if (order.problem) events.push({ at: order.problem.openedAt, title: "You reported a problem" });
  if (order.escrow.settledAt) {
    const s = order.escrow;
    const title =
      s.state === "released" ? (order.review ? `You confirmed and rated it ${order.review.stars} stars` : order.decision ? "Hallos released the payment" : "You confirmed it") : s.state === "split" ? "Hallos split the payment" : "Refunded to your wallet";
    events.push({ at: s.settledAt!, title });
  }
  events.sort((a, b) => b.at.localeCompare(a.at));
  if (!events.length) return null;
  return (
    <section aria-labelledby="mkt-updates" className="space-y-2">
      <h2 id="mkt-updates" className="px-1 text-[13px] font-semibold text-white/45">
        Updates
      </h2>
      <ol className="divide-y divide-white/[0.06] rounded-[20px] bg-[#161c2b]">
        {events.map((e, i) => (
          <li key={`${e.title}-${i}`} className="flex gap-3 px-4 py-3">
            <span className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-primary text-white">
              <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium">{e.title}</p>
              {e.sub ? <p className="mt-0.5 text-[12.5px] text-white/45">{e.sub}</p> : null}
            </div>
            <time dateTime={e.at} className="shrink-0 text-[12.5px] text-white/40">
              {whenLabel(e.at)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Details({ order }: { order: Order }) {
  return (
    <section aria-labelledby="mkt-details" className="space-y-2">
      <h2 id="mkt-details" className="px-1 text-[13px] font-semibold text-white/45">
        Details
      </h2>
      <dl className="divide-y divide-white/[0.06] rounded-[20px] bg-[#161c2b] text-[14.5px]">
        <Row label="Order">
          <CopyText text={order.reference} />
        </Row>
        <Row label="Paid from">{order.currency === "NGN" ? "Naira wallet" : "Dollar wallet"}</Row>
        {order.quantity > 1 ? <Row label="Quantity">{order.quantity}</Row> : null}
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <dt className="font-bold text-white">Total</dt>
          <dd className="text-lg font-extrabold tabular-nums">{formatMinor(order.grossMinor, order.currency)}</dd>
        </div>
      </dl>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-4 py-2">
      <dt className="text-white/55">{label}</dt>
      <dd className="text-right text-white/80">{children}</dd>
    </div>
  );
}

/** A reference people can tap to copy for support. */
function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        tap();
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          // Clipboard blocked: the text is still on screen.
        }
      }}
      aria-label={copied ? "Copied" : `Copy ${text}`}
      className="-mr-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 font-mono text-sm text-white transition hover:bg-white/[0.06]"
    >
      {text}
      {copied ? <Check className="h-4 w-4 text-[#4fe3a0]" aria-hidden /> : <Copy className="h-4 w-4 text-white/40" aria-hidden />}
    </button>
  );
}

