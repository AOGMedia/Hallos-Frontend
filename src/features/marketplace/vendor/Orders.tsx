"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { marketApi, marketKeys, useVendorOrders } from "../api";
import { FULFILLMENT, dateLabel, formatMinor, isToDo } from "../lib";
import { OfferCover, OrderList, RowsSkeleton } from "../components/cards";
import { EmptyScene, LoadFailed } from "../components/states";
import { Chips, ErrorText, Field, NoticeBar, PrimaryButton, Sheet, TextArea, success, tap, type Notice } from "../components/ui";
import type { FulfillmentState, Order, ProductType } from "../types";
import { VendorFrame } from "./Store";

/** The seller's orders: what needs doing, and updating the buyer on each one. */

type Filter = "todo" | "done" | "all";

const NOTE_EXAMPLE: Record<ProductType, string> = {
  digital: "Here’s your download link: …",
  service: "I’ll message you on WhatsApp today to book a time.",
  physical: "Shipped today. Tracking number: …",
};

export function VendorOrders() {
  return <VendorFrame>{() => <OrdersBoard />}</VendorFrame>;
}

function OrdersBoard() {
  const orders = useVendorOrders();
  const [filter, setFilter] = useState<Filter>("todo");
  const [open, setOpen] = useState<Order | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  if (orders.isLoading) return <RowsSkeleton />;
  if (orders.isError) return <LoadFailed title="Couldn’t load your orders" error={orders.error} retry={() => void orders.refetch()} />;
  const all = orders.data ?? [];
  if (!all.length) {
    return <EmptyScene kind="no-orders" title="No orders yet" text="When someone buys from your store, it shows up here so you can deliver it." />;
  }
  const toDo = all.filter(isToDo);
  const shown = filter === "todo" ? toDo : filter === "done" ? all.filter((o) => !isToDo(o)) : all;

  return (
    <div className="space-y-4">
      <NoticeBar notice={notice} />
      <Chips
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "todo", label: "To do", count: toDo.length },
          { value: "done", label: "Done", count: all.length - toDo.length },
          { value: "all", label: "All", count: all.length },
        ]}
      />
      {shown.length ? (
        <OrderList orders={shown} as="seller" onOpen={setOpen} />
      ) : (
        <EmptyScene kind="no-orders" title={filter === "todo" ? "All caught up" : "Nothing here yet"} text={filter === "todo" ? "Every paid order has been delivered." : "Delivered and cancelled orders show up here."} />
      )}
      {open ? (
        <FulfilSheet
          order={open}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            setNotice({ tone: "success", text: "Order updated. The buyer can see it now." });
          }}
        />
      ) : null}
    </div>
  );
}

const STATES: Array<{ value: FulfillmentState; hint: string }> = [
  { value: "unfulfilled", hint: "You haven’t started yet" },
  { value: "processing", hint: "You’re working on it or it’s on the way" },
  { value: "fulfilled", hint: "They have it" },
  { value: "cancelled", hint: "You can’t deliver it. They can ask for a refund." },
];

/** One order: who bought what, your share, and where it's at with a note for the buyer. */
function FulfilSheet({ order, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<FulfillmentState>(order.fulfillment.state);
  const [note, setNote] = useState(order.fulfillment.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paid = order.paymentState === "paid";
  const changed = state !== order.fulfillment.state || note.trim() !== (order.fulfillment.note ?? "");

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await marketApi.setFulfillment(order.id, state, note.trim() || null);
      queryClient.setQueryData<Order[]>(marketKeys.vendorOrders(), (list) => list?.map((o) => (o.id === updated.id ? updated : o)));
      success();
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t update it. Try again.");
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Order"
      onClose={onClose}
      footer={
        paid ? (
          <PrimaryButton busy={busy} disabled={!changed} onClick={save}>
            Update buyer
          </PrimaryButton>
        ) : undefined
      }
    >
      <div className="space-y-6 pt-1">
        <OrderSummary order={order} />
        {paid ? (
          <>
            <StatePicker value={state} onChange={setState} />
            <Field label="Note for the buyer" htmlFor="mkt-fulfil-note" optional hint="A download link, tracking number, or when you’ll be in touch.">
              <TextArea id="mkt-fulfil-note" value={note} onChange={(v) => setNote(v.slice(0, 1000))} placeholder={NOTE_EXAMPLE[order.offer.type]} />
            </Field>
            <ErrorText>{error}</ErrorText>
          </>
        ) : (
          <p className="rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-white/60">This order isn’t paid, so there’s nothing to deliver.</p>
        )}
      </div>
    </Sheet>
  );
}

function OrderSummary({ order }: { order: Order }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-12 w-12 shrink-0 overflow-hidden rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-white">
            {order.quantity > 1 ? `${order.quantity} × ` : ""}
            {order.offer.title}
          </p>
          <p className="truncate text-[13px] text-white/50">
            {order.buyer?.name ?? "A buyer"} · {dateLabel(order.createdAt, true)}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-[#0f1422] p-3 text-center">
        <Figure label="Paid" value={formatMinor(order.grossMinor, order.currency)} />
        <Figure label="Hallos fee" value={formatMinor(order.commissionMinor, order.currency)} />
        <Figure label="You get" value={formatMinor(order.vendorNetMinor, order.currency)} strong />
      </dl>
      <p className="text-xs text-white/40">Reference {order.reference}</p>
    </div>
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

/** Where the order is at: a list of choices, like a phone's settings. */
function StatePicker({ value, onChange }: { value: FulfillmentState; onChange: (state: FulfillmentState) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-white/90">Where it’s at</p>
      <div role="radiogroup" aria-label="Where it’s at" className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl bg-[#0f1422]">
        {STATES.map((s) => {
          const selected = s.value === value;
          return (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                tap();
                onChange(s.value);
              }}
              className="flex min-h-[60px] w-full touch-manipulation items-center gap-3 px-4 py-2.5 text-left transition active:bg-white/[0.04]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-white">{FULFILLMENT[s.value].label}</span>
                <span className="block text-xs text-white/50">{s.hint}</span>
              </span>
              <span
                aria-hidden
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${selected ? "border-primary bg-primary" : "border-white/25"}`}
              >
                {selected ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} /> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
