"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, SendHorizontal, X } from "lucide-react";
import { marketApi } from "../api";
import { PROBLEM_LABEL, dayLabel, formatMinor, timeLeft, whenLabel } from "../lib";
import { shrinkPhoto } from "../vendor/Photos";
import type { MessageInput, Order, ProblemMessage } from "../types";
import { ErrorText, TextArea, success, tap } from "./ui";

/** A reported problem: the conversation, staff's decision, and a reply box while it's open. */

const MAX_PROOF = 4;

export function ProblemThread({ order, as, onSend }: { order: Order; as: "buyer" | "seller"; onSend: (input: MessageInput) => Promise<void> }) {
  const problem = order.problem;
  if (!problem) return null;
  const open = order.stage === "problem" || order.stage === "with_hallos";
  const mine: ProblemMessage["from"] = as;

  return (
    <section aria-labelledby="mkt-problem" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="mkt-problem" className="text-[13px] font-semibold text-white/45">
          Problem: {PROBLEM_LABEL[problem.reason]}
        </h2>
        {order.stage === "problem" ? <p className="text-xs text-white/40">Seller can reply until {dayLabel(problem.replyBy)}</p> : null}
      </div>
      <ol className="space-y-2">
        {problem.messages.map((m) => (
          <Bubble key={m.id} message={m} mine={m.from === mine} as={as} />
        ))}
      </ol>
      {order.decision ? <DecisionNote order={order} as={as} /> : null}
      {open ? <Composer as={as} replyBy={order.stage === "problem" ? problem.replyBy : null} onSend={onSend} /> : null}
    </section>
  );
}

const WHO: Record<"buyer" | "seller", Record<ProblemMessage["from"], string>> = {
  buyer: { buyer: "You", seller: "Seller", hallos: "Hallos" },
  seller: { buyer: "Buyer", seller: "You", hallos: "Hallos" },
};

function Bubble({ message, mine, as }: { message: ProblemMessage; mine: boolean; as: "buyer" | "seller" }) {
  const look = message.from === "hallos" ? "bg-[#1f6b4b]/25" : mine ? "ml-auto bg-primary/20" : "bg-[#161c2b]";
  return (
    <li className={`max-w-[88%] rounded-2xl px-3.5 py-3 ${look}`}>
      <p className="mb-1 flex items-center justify-between gap-3 text-xs font-semibold text-white/50">
        <span>{WHO[as][message.from]}</span>
        <span className="font-normal">{whenLabel(message.at)}</span>
      </p>
      {message.text ? <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-white/90">{message.text}</p> : null}
      {message.photos.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {message.photos.map((url) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" className="block h-16 w-16 overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element -- uploaded proof on our storage */}
              <img src={url} alt="Photo" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </a>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function DecisionNote({ order, as }: { order: Order; as: "buyer" | "seller" }) {
  const d = order.decision!;
  const money = (n: number) => formatMinor(n, order.currency);
  const text =
    d.outcome === "release"
      ? as === "buyer"
        ? "Hallos released the payment to the seller."
        : `Hallos released ${money(d.releaseMinor)} to your wallet.`
      : d.outcome === "refund"
        ? as === "buyer"
          ? `Hallos refunded ${money(d.refundMinor)} to your wallet.`
          : "Hallos refunded the buyer in full."
        : `Hallos split it: ${money(d.refundMinor)} back to the buyer, ${money(d.releaseMinor)} to the seller.`;
  return (
    <div role="status" className="rounded-2xl bg-white/[0.05] px-4 py-3">
      <p className="text-[15px] font-semibold text-white">{text}</p>
      {d.note ? <p className="mt-1 text-[13px] leading-relaxed text-white/60">{d.note}</p> : null}
    </div>
  );
}

/** Reply box: text and up to four photos. */
function Composer({ as, replyBy, onSend }: { as: "buyer" | "seller"; replyBy: string | null; onSend: (input: MessageInput) => Promise<void> }) {
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = (text.trim().length > 0 || photos.length > 0) && !uploading;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSend({ text: text.trim(), photos });
      setText("");
      setPhotos([]);
      success();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-[22px] bg-[#161c2b] p-3">
      <TextArea
        value={text}
        onChange={(v) => setText(v.slice(0, 1000))}
        aria-label="Your reply"
        placeholder={as === "seller" ? "Reply to the buyer. Offer a fix, a swap or a refund." : "Reply to the seller"}
      />
      <ProofPhotos photos={photos} onChange={setPhotos} onBusy={setUploading} onError={setError} />
      <ErrorText>{error}</ErrorText>
      <div className="flex items-center justify-between gap-3 pt-1">
        <p className="text-xs text-white/40">{replyBy && as === "seller" ? `${timeLeft(replyBy)} to reply, then Hallos decides` : "Hallos can see this conversation."}</p>
        <button
          type="button"
          disabled={!ready || busy}
          onClick={() => {
            tap();
            void send();
          }}
          className="flex h-11 shrink-0 touch-manipulation items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary/90 active:scale-[0.98] disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <SendHorizontal className="h-4 w-4" aria-hidden />}
          Send
        </button>
      </div>
    </div>
  );
}

/** Up to four photos as proof, shrunk on the device and uploaded as soon as they're picked. */
export function ProofPhotos({
  photos,
  onChange,
  onBusy,
  onError,
}: {
  photos: string[];
  onChange: (photos: string[]) => void;
  onBusy: (busy: boolean) => void;
  onError: (message: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const room = MAX_PROOF - photos.length - pending;
  // Read the latest list when uploads finish, whatever changed meanwhile.
  const latest = useRef(photos);
  latest.current = photos;

  useEffect(() => onBusy(pending > 0), [pending, onBusy]);

  const add = async (files: File[]) => {
    if (input.current) input.current.value = "";
    const batch = files.slice(0, Math.max(room, 0));
    if (!batch.length) return;
    onError(null);
    setPending((n) => n + batch.length);
    const urls = await Promise.all(
      batch.map(async (file) => {
        try {
          return await marketApi.uploadImage(await shrinkPhoto(file));
        } catch (e) {
          onError(e instanceof Error ? e.message : "Couldn’t upload a photo. Try again.");
          return null;
        }
      }),
    );
    setPending((n) => n - batch.length);
    onChange([...latest.current, ...urls.filter((u): u is string => Boolean(u))].slice(0, MAX_PROOF));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {photos.map((url) => (
        <div key={url} className="relative h-16 w-16 overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview of an upload */}
          <img src={url} alt="" className="h-full w-full object-cover" />
          <button
            type="button"
            aria-label="Remove photo"
            onClick={() => onChange(photos.filter((p) => p !== url))}
            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#0b1020]/85 text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      ))}
      {Array.from({ length: pending }, (_, i) => (
        <div key={`p${i}`} className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/[0.06]" aria-label="Uploading">
          <Loader2 className="h-5 w-5 animate-spin text-white/60" />
        </div>
      ))}
      {room > 0 ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex h-16 touch-manipulation items-center gap-2 rounded-xl border-[1.5px] border-dashed border-white/[0.18] px-4 text-[13px] font-semibold text-white/60 transition hover:border-primary/70 hover:text-white"
        >
          <Camera className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          {photos.length || pending ? "Add" : "Add photos"}
        </button>
      ) : null}
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void add(Array.from(e.target.files ?? []))} />
    </div>
  );
}
