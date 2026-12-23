"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Download, Send, Truck } from "lucide-react";
import { marketApi, marketKeys, useVendorOrders } from "../api";
import { dayLabel, elapsed, formatMinor, needsSeller, newIdempotencyKey, sellerMoney, timeLeft } from "../lib";
import { OfferCover, OrderList, RowsSkeleton } from "../components/cards";
import { MoneyTrail } from "../components/MoneyTrail";
import { ProblemThread } from "../components/Thread";
import { EmptyScene, LoadFailed } from "../components/states";
import { Chips, ErrorText, Field, NoticeBar, PrimaryButton, Sheet, TextArea, TextInput, success, tap, type Notice } from "../components/ui";
import type { DeliverInput, Order } from "../types";
import { VendorFrame } from "./Store";

/** The seller's orders: what needs doing, delivering each one, and answering problems. */

type Filter = "todo" | "waiting" | "done" | "all";
const isWaiting = (o: Order) => o.stage === "delivered" || o.stage === "with_hallos" || o.stage === "in_review";

export function VendorOrders() {
  return <VendorFrame>{() => <OrdersBoard />}</VendorFrame>;
}

function OrdersBoard() {
  const orders = useVendorOrders();
  const [filter, setFilter] = useState<Filter>("todo");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  if (orders.isLoading) return <RowsSkeleton />;
  if (orders.isError) return <LoadFailed title="Couldn’t load your orders" error={orders.error} retry={() => void orders.refetch()} />;
  const all = orders.data ?? [];
  if (!all.length) {
    return <EmptyScene kind="no-orders" title="No orders yet" text="When someone buys from your store, it shows up here so you can deliver it." />;
  }
  const toDo = all.filter(needsSeller);
  const waiting = all.filter(isWaiting);
  const done = all.filter((o) => !needsSeller(o) && !isWaiting(o));
  const shown = { todo: toDo, waiting, done, all }[filter];
  const open = all.find((o) => o.id === openId) ?? null;

  return (
    <div className="space-y-4">
      <NoticeBar notice={notice} />
      <Chips
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "todo", label: "To do", count: toDo.length },
          { value: "waiting", label: "Waiting", count: waiting.length },
          { value: "done", label: "Done", count: done.length },
          { value: "all", label: "All", count: all.length },
        ]}
      />
      {shown.length ? (
        <OrderList orders={shown} as="seller" onOpen={(o) => setOpenId(o.id)} />
      ) : (
        <EmptyScene
          kind="no-orders"
          title={filter === "todo" ? "All caught up" : "Nothing here yet"}
          text={filter === "todo" ? "Every paid order has been delivered." : filter === "waiting" ? "Orders waiting for the buyer to confirm show up here." : "Paid and cancelled orders show up here."}
        />
      )}
      {open ? (
        <SellerOrderSheet
          order={open}
          onClose={() => setOpenId(null)}
          onSaved={(text) => {
            setOpenId(null);
            setNotice({ tone: "success", text });
          }}
        />
      ) : null}
    </div>
  );
}

/** One order: who bought what, the deadline, where the money is, and the next step. */
function SellerOrderSheet({ order, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: (text: string) => void }) {
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const replace = (updated: Order) => {
    queryClient.setQueryData<Order[]>(marketKeys.vendorOrders(), (list) => list?.map((o) => (o.id === updated.id ? updated : o)));
    void queryClient.invalidateQueries({ queryKey: marketKeys.earnings() });
  };

  return (
    <Sheet title={order.offer.title} onClose={onClose}>
      <div className="space-y-5 pt-1">
        <BuyerLine order={order} />
        <Deadline order={order} />
        <MoneyTrail order={order} as="seller" />
        <Figures order={order} />
        {order.delivery.download && order.delivery.deliveredAt ? <DownloadProof order={order} /> : null}
        <ProblemThread
          order={order}
          as="seller"
          onSend={async (input) => {
            replace(await marketApi.vendorMessage(order.id, input));
          }}
        />
        {cancelling ? (
          <CancelForm
            order={order}
            onBack={() => setCancelling(false)}
            onDone={(o) => {
              replace(o);
              success();
              onSaved("Cancelled. The buyer has their money back.");
            }}
          />
        ) : order.stage === "to_deliver" || order.stage === "shipped" ? (
          <DeliverForm
            order={order}
            onCancel={() => setCancelling(true)}
            onDone={(o, text) => {
              replace(o);
              success();
              onSaved(text);
            }}
          />
        ) : null}
        <p className="text-center text-xs text-white/35">Reference {order.reference}</p>
      </div>
    </Sheet>
  );
}

function BuyerLine({ order }: { order: Order }) {
  const b = order.buyer;
  return (
    <div className="flex items-center gap-3">
      <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-12 w-12 shrink-0 overflow-hidden rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">
          {order.quantity > 1 ? `${order.quantity} × ` : ""}Bought by {b?.name ?? "a buyer"}
        </p>
        {b ? (
          <p className="truncate text-[13px] text-white/45">
            {b.orders} {b.orders === 1 ? "order" : "orders"} on Hallos · {b.problems ? `${b.problems} ${b.problems === 1 ? "problem" : "problems"}` : "no problems"}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** A ring that empties as the deadline nears, with what it's for. */
function Deadline({ order }: { order: Order }) {
  const d = order.delivery;
  let end: string | null = null;
  let start = order.paidAt ?? order.createdAt;
  let title = "";
  let sub = "";
  if ((order.stage === "to_deliver" || order.stage === "shipped") && d.deliverBy) {
    end = d.deliverBy;
    title = `${order.stage === "shipped" ? "Deliver" : order.offer.type === "physical" ? "Ship" : "Deliver"} by ${dayLabel(end)}`;
    sub = `${timeLeft(end)}. After that the buyer can cancel.`;
  } else if (order.stage === "delivered" && d.confirmBy) {
    end = d.confirmBy;
    start = d.deliveredAt ?? start;
    title = "Waiting for the buyer";
    sub = `They have until ${dayLabel(end)} to confirm. If they don’t answer, Hallos checks your proof.`;
  } else if (order.stage === "problem" && order.problem) {
    end = order.problem.replyBy;
    start = order.problem.openedAt;
    title = "The buyer reported a problem";
    sub = `Reply by ${dayLabel(end)}. If you can’t agree, Hallos decides.`;
  } else if (order.stage === "with_hallos") {
    title = "Hallos is deciding";
    sub = "Our team is checking the order. The money stays held until they decide.";
  }
  if (!title) return null;
  const share = end ? 1 - elapsed(start, end) : 0;
  const late = end ? Date.parse(end) < Date.now() : false;
  const c = 2 * Math.PI * 25;
  const tone = late || order.stage === "problem" ? "#ff7a80" : share < 0.34 ? "#ffc46b" : "#6a57e5";
  return (
    <div className="flex items-center gap-3.5 rounded-[20px] bg-[#0f1422] p-4">
      {end ? (
        <svg viewBox="0 0 58 58" className="h-[52px] w-[52px] shrink-0 -rotate-90" aria-hidden>
          <circle cx="29" cy="29" r="25" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="5" />
          <circle cx="29" cy="29" r="25" fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - share)} />
        </svg>
      ) : null}
      <div className="min-w-0">
        <p className="text-[15px] font-bold">{title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-white/55">{sub}</p>
      </div>
    </div>
  );
}

function Figures({ order }: { order: Order }) {
  const money = sellerMoney(order);
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-[#0f1422] p-3 text-center">
      <Figure label="Paid" value={formatMinor(order.grossMinor, order.currency)} />
      <Figure label="Hallos fee" value={formatMinor(money.feeMinor, order.currency)} />
      <Figure label={money.settled ? "You got" : "You get"} value={formatMinor(money.netMinor, order.currency)} strong />
    </dl>
  );
}

function Figure({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-white/45">{label}</dt>
      <dd className={`text-[15px] tabular-nums ${strong ? "font-bold text-[#4fe3a0]" : "font-semibold text-white"}`}>{value}</dd>
    </div>
  );
}

/** Proof that matters if the buyer goes quiet: whether they opened the download. */
function DownloadProof({ order }: { order: Order }) {
  const dl = order.delivery.download!;
  return (
    <p className="flex items-center gap-2.5 rounded-2xl bg-white/[0.04] px-4 py-3 text-[13px] text-white/65">
      <Download className="h-4 w-4 shrink-0 text-white/45" aria-hidden />
      {dl.opens ? `The buyer opened the download ${dl.opens === 1 ? "once" : `${dl.opens} times`}.` : "The buyer hasn’t opened the download yet."}
    </p>
  );
}

const NOTE_EXAMPLE = {
  digital: "Anything they should know, like how to install it.",
  service: "What you did, and anything they should do next.",
  physical: "Anything they should know about the delivery.",
} as const;

/** Ship (physical), then deliver. Digital needs the download link. */
function DeliverForm({ order, onCancel, onDone }: { order: Order; onCancel: () => void; onDone: (order: Order, text: string) => void }) {
  const ship = order.offer.type === "physical" && order.stage === "to_deliver";
  const digital = order.offer.type === "digital";
  const [tracking, setTracking] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linkOk = !digital || /^https?:\/\/\S+\.\S+/.test(link.trim());

  const send = async () => {
    setBusy(true);
    setError(null);
    const input: DeliverInput = ship
      ? { action: "ship", tracking: tracking.trim() || null, note: note.trim() || null }
      : { action: "deliver", note: note.trim() || null, ...(digital ? { downloadUrl: link.trim() } : {}) };
    try {
      const updated = await marketApi.deliver(order.id, input);
      onDone(updated, ship ? "Marked shipped. The buyer can see the tracking." : "Delivered. You’ll be paid when the buyer confirms.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t update it. Try again.");
      setBusy(false);
    }
  };

  const label = ship ? "Mark as shipped" : order.offer.type === "service" ? "Mark as done" : digital ? "Send the download" : "Mark as delivered";
  const Icon = ship ? Truck : digital ? Send : Check;

  return (
    <div className="space-y-4 border-t border-white/[0.06] pt-5">
      {ship ? (
        <Field label="Tracking number" htmlFor="mkt-tracking" optional>
          <TextInput id="mkt-tracking" value={tracking} onChange={(v) => setTracking(v.slice(0, 60))} placeholder="GL-48211" autoComplete="off" />
        </Field>
      ) : null}
      {digital ? (
        <Field label="Download link" htmlFor="mkt-link" error={link && !linkOk ? "Paste the full link, starting with https://" : null} hint="Only the buyer sees it. We record when they open it.">
          <TextInput id="mkt-link" value={link} onChange={(v) => setLink(v.slice(0, 500))} placeholder="https://" inputMode="url" invalid={Boolean(link) && !linkOk} />
        </Field>
      ) : null}
      <Field label="Note for the buyer" htmlFor="mkt-note-seller" optional>
        <TextArea id="mkt-note-seller" value={note} onChange={(v) => setNote(v.slice(0, 1000))} placeholder={NOTE_EXAMPLE[order.offer.type]} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton busy={busy} disabled={!linkOk || (digital && !link.trim())} onClick={send}>
        <Icon className="h-5 w-5" aria-hidden /> {label}
      </PrimaryButton>
      <button
        type="button"
        onClick={() => {
          tap();
          onCancel();
        }}
        className="mx-auto flex min-h-10 items-center px-3 text-sm font-semibold text-white/50 transition hover:text-white"
      >
        Can’t deliver it? Cancel and refund
      </button>
    </div>
  );
}

function CancelForm({ order, onBack, onDone }: { order: Order; onBack: () => void; onDone: (order: Order) => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => newIdempotencyKey("mkt-vendor-cancel"));
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await marketApi.vendorCancel(order.id, reason.trim(), key));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t cancel it. Try again.");
      setBusy(false);
    }
  };
  return (
    <Block>
      <p className="text-[15px] leading-relaxed text-white/70">
        {order.buyer?.name ?? "The buyer"} gets all {formatMinor(order.grossMinor, order.currency)} back, and you aren’t paid for this order.
      </p>
      <Field label="Tell the buyer why" htmlFor="mkt-cancel-reason">
        <TextArea id="mkt-cancel-reason" value={reason} onChange={(v) => setReason(v.slice(0, 500))} placeholder="For example: it sold out in my shop before I could ship it." />
      </Field>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton tone="danger" busy={busy} disabled={reason.trim().length < 5} onClick={send}>
        Cancel and refund the buyer
      </PrimaryButton>
      <button type="button" onClick={onBack} className="mx-auto flex min-h-10 items-center px-3 text-sm font-semibold text-white/50 transition hover:text-white">
        Keep the order
      </button>
    </Block>
  );
}

function Block({ children }: { children: ReactNode }) {
  return <div className="space-y-4 border-t border-white/[0.06] pt-5">{children}</div>;
}

