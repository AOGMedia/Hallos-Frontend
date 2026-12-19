"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { marketApi, marketKeys, useMyOrders, useOrder } from "../api";
import { FULFILLMENT, PAYMENT, REFUND, canRequestRefund, dateLabel, formatMinor, newIdempotencyKey } from "../lib";
import { OfferCover, OrderList, RowsSkeleton } from "../components/cards";
import { EmptyScene, LoadFailed, MarketGate, QueryFailed } from "../components/states";
import {
  ErrorText,
  Eyebrow,
  Field,
  LinkButton,
  NoticeBar,
  PageSpinner,
  Pill,
  PrimaryButton,
  SecondaryButton,
  Sheet,
  TextArea,
  success,
  surface,
  tap,
  type Notice,
} from "../components/ui";
import type { Order, Refund } from "../types";

/** The buyer's orders: the list, one order with its progress and receipt, and asking for a refund. */

// ── /dashboard/orders ──────────────────────────────────────────────────────

export function MyOrders() {
  return <MarketGate shell="dashboard">{() => <OrdersList />}</MarketGate>;
}

function OrdersList() {
  const orders = useMyOrders();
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
      ) : orders.data?.length ? (
        <OrderList orders={orders.data} hrefFor={(o) => `/dashboard/orders/${encodeURIComponent(o.id)}`} />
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

// ── /dashboard/orders/[id] ─────────────────────────────────────────────────

export function OrderPage({ id }: { id: string }) {
  return <MarketGate shell="dashboard">{() => <OrderDetail id={id} />}</MarketGate>;
}

/** Arrived straight from paying (?paid=1 or ?review=1): say so once, then tidy the address. */
function useArrivalNotice(): [Notice, (n: Notice) => void] {
  const [notice, setNotice] = useState<Notice>(null);
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has("paid")) setNotice({ tone: "success", text: "Payment received. Your order is with the seller." });
    else if (params.has("review")) setNotice({ tone: "info", text: "Large orders get a quick check by our team before payment. We’ll email you when it’s ready." });
    else return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  return [notice, setNotice];
}

function OrderDetail({ id }: { id: string }) {
  const query = useOrder(id);
  const queryClient = useQueryClient();
  const [notice, setNotice] = useArrivalNotice();
  const [refunding, setRefunding] = useState(false);
  const order = query.data;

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

  return (
    <>
      <Link href="/dashboard/orders" className="-ml-2 mb-3 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-white/60 transition hover:text-white">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Your orders
      </Link>
      <NoticeBar notice={notice} />
      <OrderHeader order={order} />
      <div className="mt-6 space-y-3">
        <OrderProgress order={order} />
        <SellerNote order={order} />
        <Receipt order={order} />
        {order.refunds.length ? <RefundHistory order={order} /> : null}
      </div>
      {canRequestRefund(order) ? (
        <SecondaryButton className="mt-6 w-full sm:w-auto" onClick={() => setRefunding(true)}>
          {order.refunds[0]?.status === "rejected" ? "Ask again for a refund" : "Ask for a refund"}
        </SecondaryButton>
      ) : null}
      {refunding ? (
        <RefundSheet
          order={order}
          onClose={() => setRefunding(false)}
          onSent={(refund) => {
            queryClient.setQueryData(marketKeys.order(order.id), { ...order, refunds: [refund, ...order.refunds.filter((r) => r.id !== refund.id)] });
            void queryClient.invalidateQueries({ queryKey: marketKeys.myOrders() });
            setRefunding(false);
            success();
            setNotice({ tone: "success", text: "Refund requested. We’ll email you when it’s decided." });
          }}
        />
      ) : null}
    </>
  );
}

function OrderHeader({ order }: { order: Order }) {
  return (
    <header className="flex items-start gap-4">
      <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="text-[22px] font-semibold leading-tight">{order.offer.title}</h1>
        <Link href={`/marketplace/stores/${encodeURIComponent(order.store.slug)}`} className="inline-flex min-h-8 items-center gap-1 text-sm text-white/60 transition hover:text-white">
          {order.store.name} <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </header>
  );
}

const STEPS = ["Paid", "In progress", "Delivered"] as const;

/** Paid → In progress → Delivered, or a plain line when it isn't on that path. */
function OrderProgress({ order }: { order: Order }) {
  const paid = order.paymentState === "paid" || order.paymentState === "partially_refunded" || order.paymentState === "refunded";
  if (!paid || order.fulfillment.state === "cancelled") {
    const status = paid ? FULFILLMENT.cancelled : PAYMENT[order.paymentState];
    const text = paid
      ? "The seller cancelled this order. Ask for a refund below if you haven’t been refunded yet."
      : order.paymentState === "manual_review"
        ? "Our team is checking this order before payment."
        : order.paymentState === "failed"
          ? "This payment didn’t go through. You haven’t been charged."
          : "Waiting for your payment to arrive.";
    return (
      <section aria-label="Progress" className={`${surface} flex items-center justify-between gap-3 p-5`}>
        <p className="text-[15px] text-white/80">{text}</p>
        <Pill tone={status.tone}>{status.label}</Pill>
      </section>
    );
  }
  const step = order.fulfillment.state === "fulfilled" ? 2 : order.fulfillment.state === "processing" ? 1 : 0;
  return (
    <section aria-label="Progress" className={`${surface} p-5`}>
      <ol className="grid grid-cols-3 gap-2">
        {STEPS.map((label, i) => {
          const done = i <= step;
          return (
            <li key={label} className="space-y-2" aria-current={i === step ? "step" : undefined}>
              <span className={`block h-1.5 rounded-full transition-colors ${done ? "bg-primary" : "bg-white/10"}`} />
              <span className={`flex items-center gap-1.5 text-[13px] font-semibold ${done ? "text-white" : "text-white/40"}`}>
                {done ? <Check className="h-3.5 w-3.5 text-primary" aria-hidden /> : null}
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function SellerNote({ order }: { order: Order }) {
  if (!order.fulfillment.note) return null;
  return (
    <section aria-labelledby="mkt-note" className={`${surface} space-y-2 p-5`}>
      <Eyebrow id="mkt-note">From the seller</Eyebrow>
      <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-white/85">{order.fulfillment.note}</p>
      {order.fulfillment.updatedAt ? <p className="text-xs text-white/40">{dateLabel(order.fulfillment.updatedAt, true)}</p> : null}
    </section>
  );
}

function Receipt({ order }: { order: Order }) {
  const unit = order.grossMinor / order.quantity;
  return (
    <section aria-labelledby="mkt-receipt" className={`${surface} p-5`}>
      <div className="mb-3">
        <Eyebrow id="mkt-receipt">Receipt</Eyebrow>
      </div>
      <dl className="space-y-2.5 text-[15px]">
        <ReceiptRow label={`${order.quantity} × ${formatMinor(unit, order.currency)}`} value={formatMinor(order.grossMinor, order.currency)} />
        <ReceiptRow label="Paid with" value={order.method === "wallet" ? "Hallos wallet" : "Card"} />
        <ReceiptRow label="Ordered" value={dateLabel(order.createdAt, true)} />
        <div className="flex items-center justify-between gap-3">
          <dt className="text-white/55">Reference</dt>
          <dd>
            <CopyText text={order.reference} />
          </dd>
        </div>
        <div className="flex justify-between border-t border-white/[0.06] pt-3 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatMinor(order.grossMinor, order.currency)}</dd>
        </div>
      </dl>
    </section>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-white/55">{label}</dt>
      <dd className="text-right tabular-nums text-white">{value}</dd>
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

function refundText(refund: Refund, order: Order): string {
  switch (refund.status) {
    case "pending":
      return "Our team is looking at it. Most requests are answered within 2 working days.";
    case "processing":
      return "On its way back to you.";
    case "succeeded":
      return order.method === "wallet" ? "Back in your Hallos wallet." : "Sent back to your card. Banks can take up to 10 working days to show it.";
    case "rejected":
      return "This request was declined. Reply to the email we sent if you have more to add.";
    case "failed":
      return "The refund couldn’t be sent. Our team will retry and contact you.";
  }
}

function RefundHistory({ order }: { order: Order }) {
  return (
    <section aria-labelledby="mkt-refunds" className={`${surface} space-y-4 p-5`}>
      <Eyebrow id="mkt-refunds">Refund</Eyebrow>
      {order.refunds.map((r) => (
        <div key={r.id} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <Pill tone={REFUND[r.status].tone}>{REFUND[r.status].label}</Pill>
            <p className="text-[15px] font-semibold tabular-nums">{formatMinor(r.amountMinor, order.currency)}</p>
          </div>
          <p className="text-[13px] leading-relaxed text-white/55">{refundText(r, order)}</p>
        </div>
      ))}
    </section>
  );
}

const REASON_MIN = 10;

function RefundSheet({ order, onClose, onSent }: { order: Order; onClose: () => void; onSent: (refund: Refund) => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef(newIdempotencyKey("mkt-refund"));
  const ready = reason.trim().length >= REASON_MIN;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      onSent(await marketApi.requestRefund(order.id, reason.trim(), key.current));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t send your request. Try again.");
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Ask for a refund"
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} disabled={!ready} onClick={send}>
          Send request
        </PrimaryButton>
      }
    >
      <div className="space-y-5 pt-1">
        <p className="text-[15px] leading-relaxed text-white/65">
          Tell us what went wrong. If it’s approved, {formatMinor(order.grossMinor, order.currency)} goes back {order.method === "wallet" ? "to your Hallos wallet" : "to your card"}.
        </p>
        <Field label="What happened?" htmlFor="mkt-refund-reason" hint={ready ? `${reason.length}/1000` : `At least ${REASON_MIN} characters.`}>
          <TextArea id="mkt-refund-reason" value={reason} onChange={setReason} maxLength={1000} placeholder="For example: it never arrived, or it isn’t what was described." />
        </Field>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
