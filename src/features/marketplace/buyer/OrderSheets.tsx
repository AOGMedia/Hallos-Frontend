"use client";

import { useRef, useState } from "react";
import { Ban, CircleHelp, PackageX, Repeat2, Star } from "lucide-react";
import { marketApi } from "../api";
import { PROBLEM_LABEL, formatMinor, newIdempotencyKey } from "../lib";
import { OfferCover } from "../components/cards";
import { ProofPhotos } from "../components/Thread";
import { ErrorText, Field, PrimaryButton, Sheet, TextArea, tap } from "../components/ui";
import type { Order, ProblemReason, ProductType } from "../types";

/** What a buyer does on a held order: confirm and rate, report a problem, or cancel a late one. */

/** Runs one money action with a key that stays the same if it's retried. */
function useOrderAction(prefix: string, onDone: (order: Order) => void) {
  const key = useRef(newIdempotencyKey(prefix));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (send: (key: string) => Promise<Order>) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await send(key.current));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  };
  return { run, busy, error };
}

// ── Confirm and rate ───────────────────────────────────────────────────────

const WORDS = ["", "Poor", "Not great", "Okay", "Good", "Excellent"];
const TAGS: Record<ProductType, string[]> = {
  physical: ["As described", "Good quality", "Fast delivery", "Well packed"],
  digital: ["As described", "Good quality", "Easy to use", "Great value"],
  service: ["As described", "Professional", "On time", "Great value"],
};

export function ConfirmSheet({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (order: Order) => void }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const { run, busy, error } = useOrderAction("mkt-confirm", onDone);
  const amount = formatMinor(order.grossMinor, order.currency);

  return (
    <Sheet
      title="Confirm you got it"
      onClose={onClose}
      footer={
        <PrimaryButton
          busy={busy}
          onClick={() => run((key) => marketApi.confirmReceived(order.id, { stars: stars || null, tags: stars ? tags : [], comment: stars && comment.trim() ? comment.trim() : null }, key))}
        >
          Confirm and pay {amount}
        </PrimaryButton>
      }
    >
      <div className="space-y-6 pt-1">
        <p className="text-[15px] leading-relaxed text-white/65">Only confirm if it’s what you ordered. The payment then goes to the seller and you can’t report a problem.</p>
        <div className="flex items-center gap-3 rounded-2xl bg-[#0f1422] p-3">
          <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-11 w-11 shrink-0 overflow-hidden rounded-xl" />
          <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">To {order.store.name}</p>
          <p className="shrink-0 text-[17px] font-bold tabular-nums">{amount}</p>
        </div>
        <div className="space-y-3">
          <p className="flex items-baseline justify-between text-sm font-medium text-white/90">
            How was it? <span className="text-xs font-normal text-white/40">Optional</span>
          </p>
          <StarPicker value={stars} onChange={setStars} />
          {stars ? (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="What was good">
                {TAGS[order.offer.type].map((tag) => {
                  const on = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        tap();
                        setTags((list) => (on ? list.filter((t) => t !== tag) : [...list, tag]));
                      }}
                      className={`min-h-9 touch-manipulation rounded-full border px-3.5 text-[13px] font-semibold transition ${on ? "border-primary/60 bg-primary/20 text-white" : "border-transparent bg-white/[0.06] text-white/70"}`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <TextArea value={comment} onChange={(v) => setComment(v.slice(0, 500))} aria-label="Comment" placeholder="Add a comment for other buyers" />
            </>
          ) : null}
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}

function StarPicker({ value, onChange }: { value: number; onChange: (stars: number) => void }) {
  return (
    <div>
      <div role="radiogroup" aria-label="Rating" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => {
              tap();
              onChange(value === n ? 0 : n);
            }}
            className="flex h-12 w-12 touch-manipulation items-center justify-center rounded-xl transition active:scale-90 motion-reduce:transform-none"
          >
            <Star className={`h-[34px] w-[34px] transition-colors ${n <= value ? "fill-[#ffc46b] text-[#ffc46b]" : "text-white/25"}`} strokeWidth={1.5} />
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-[13px] font-semibold text-[#ffc46b]">{WORDS[value]}</p>
    </div>
  );
}

// ── Report a problem ───────────────────────────────────────────────────────

const REASON_ICON: Record<ProblemReason, typeof PackageX> = { damaged: PackageX, not_as_described: Repeat2, wrong_item: Repeat2, not_arrived: Ban, other: CircleHelp };
const TEXT_MIN = 10;

export function ReportSheet({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (order: Order) => void }) {
  const reasons: ProblemReason[] =
    order.offer.type === "physical"
      ? order.stage === "shipped"
        ? ["not_arrived", "damaged", "wrong_item", "other"]
        : ["damaged", "not_as_described", "wrong_item", "not_arrived", "other"]
      : ["not_as_described", "not_arrived", "other"];
  const [reason, setReason] = useState<ProblemReason>(reasons[0]);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const { run, busy, error } = useOrderAction("mkt-problem", onDone);
  const ready = text.trim().length >= TEXT_MIN && !uploading;

  return (
    <Sheet
      title="What’s wrong?"
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} disabled={!ready} onClick={() => run((key) => marketApi.reportProblem(order.id, { reason, text: text.trim(), photos }, key))}>
          Send to {order.store.name}
        </PrimaryButton>
      }
    >
      <div className="space-y-6 pt-1">
        <p className="text-[15px] leading-relaxed text-white/65">Your money stays held while you sort it out with the seller. If you can’t agree, Hallos steps in.</p>
        <div role="radiogroup" aria-label="What’s wrong" className="space-y-2">
          {reasons.map((r) => {
            const Icon = REASON_ICON[r];
            const on = r === reason;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  tap();
                  setReason(r);
                }}
                className={`flex min-h-14 w-full touch-manipulation items-center gap-3 rounded-2xl border-[1.5px] px-3.5 text-left text-[15px] font-semibold transition ${on ? "border-primary bg-primary/[0.08]" : "border-transparent bg-[#0f1422]"}`}
              >
                <span className={`flex h-[34px] w-[34px] items-center justify-center rounded-[11px] ${on ? "bg-primary/20 text-[#b3a7ff]" : "bg-white/[0.06] text-white/60"}`}>
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="flex-1">{PROBLEM_LABEL[r]}</span>
                <span aria-hidden className={`h-[22px] w-[22px] rounded-full transition-all ${on ? "border-[7px] border-primary" : "border-2 border-white/20"}`} />
              </button>
            );
          })}
        </div>
        <Field label="Tell the seller what happened" htmlFor="mkt-problem-text" hint={text.trim().length >= TEXT_MIN ? `${text.length}/1000` : `At least ${TEXT_MIN} characters.`}>
          <TextArea id="mkt-problem-text" value={text} onChange={(v) => setText(v.slice(0, 1000))} placeholder="For example: the handle came off and there’s a tear on one side." />
        </Field>
        <div className="space-y-2">
          <p className="flex items-baseline justify-between text-sm font-medium text-white/90">
            Photos <span className="text-xs font-normal text-white/40">Helps a lot</span>
          </p>
          <ProofPhotos photos={photos} onChange={setPhotos} onBusy={setUploading} onError={setPhotoError} />
        </div>
        <ErrorText>{error ?? photoError}</ErrorText>
      </div>
    </Sheet>
  );
}

// ── Cancel a late order ────────────────────────────────────────────────────

export function CancelSheet({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (order: Order) => void }) {
  const { run, busy, error } = useOrderAction("mkt-cancel", onDone);
  const amount = formatMinor(order.grossMinor, order.currency);
  return (
    <Sheet
      title="Cancel this order?"
      onClose={onClose}
      footer={
        <PrimaryButton tone="danger" busy={busy} onClick={() => run((key) => marketApi.cancelLate(order.id, key))}>
          Cancel and refund {amount}
        </PrimaryButton>
      }
    >
      <div className="space-y-4 pt-1">
        <p className="text-[15px] leading-relaxed text-white/65">
          {order.store.name} didn’t deliver in time. {amount} goes straight back to your {order.currency === "NGN" ? "naira" : "dollar"} wallet, and the seller isn’t paid.
        </p>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
