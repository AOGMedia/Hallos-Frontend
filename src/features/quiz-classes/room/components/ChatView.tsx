"use client";

import { memo, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Clock, Hand, Info, LogIn, MessageCircle, Send } from "lucide-react";
import type { FeedItem } from "../feed";
import { SCORE_SHORT } from "../score";

/**
 * How the quiz chat looks (no video SDK here, so tests and the demo use the
 * real thing). Names keep one bright colour per person, the host and co-hosts
 * wear a badge, and the room's moments (joins, hands, right answers) sit
 * between messages in their own style.
 */

/** Bright on the dark room, readable over video, never the brand purple (that's the host's). */
const NAME_COLOURS = ["#ff6b81", "#ffb020", "#3ee39a", "#4cc9ff", "#c08cff", "#ff7ac6", "#ffd93d", "#5ef1d4", "#ff9f43", "#8fb8ff"];

export const nameColour = (userId: number) => NAME_COLOURS[Math.abs(Math.trunc(userId)) % NAME_COLOURS.length];

export interface ChatMessage {
  id: string;
  kind: "message";
  userId: number;
  name: string;
  text: string;
  mine: boolean;
  failed?: boolean;
}

export type ChatEntry = ChatMessage | FeedItem;

const QUICK = ["🔥", "👏", "😂", "GG"];

export interface ChatViewProps {
  variant: "panel" | "overlay";
  entries: ChatEntry[];
  hostId: number;
  cohostIds: number[];
  slow: number;
  /** Tap a name to moderate (hosts and co-hosts only). */
  onPick?: (m: ChatMessage) => void;
  canModerate?: (m: ChatMessage) => boolean;
  text: string;
  onText: (text: string) => void;
  onSend: (e: FormEvent) => void;
  onQuick?: (text: string) => void;
  muted: boolean;
  wait: number;
  maxLength: number;
  /** The slow-mode button, for hosts. */
  slowButton?: ReactNode;
  /** Opens what slow mode does (from the "Slow mode" pill). */
  onSlowInfo?: () => void;
  /** Sheets (moderation, slow mode) rendered after the chat. */
  children?: ReactNode;
}

export const ChatView = memo(function ChatView({
  variant,
  entries,
  hostId,
  cohostIds,
  slow,
  onPick,
  canModerate,
  text,
  onText,
  onSend,
  onQuick,
  muted,
  wait,
  maxLength,
  slowButton,
  onSlowInfo,
  children,
}: ChatViewProps) {
  const overlay = variant === "overlay";
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries.length]);

  return (
    <section
      aria-label="Chat"
      data-testid="quiz-chat"
      className={overlay ? "flex max-h-[24dvh] flex-col" : "flex h-full flex-col bg-[#0b1020]"}
    >
      {!overlay ? (
        <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-tight">
            <MessageCircle className="h-4 w-4 text-[#a99bff]" aria-hidden /> Live chat
            <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-[#3ee39a] motion-reduce:animate-none" />
          </h2>
          {slow ? (
            <button
              type="button"
              onClick={onSlowInfo}
              disabled={!onSlowInfo}
              aria-label={`Slow mode ${slow} seconds. What it does`}
              className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white/70 transition hover:bg-white/[0.12] disabled:cursor-default"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden /> Slow mode {slow}s
              {onSlowInfo ? <Info className="h-3.5 w-3.5 text-[#3ee8ff]" aria-hidden /> : null}
            </button>
          ) : null}
        </header>
      ) : null}

      <ol
        ref={listRef}
        aria-live="polite"
        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${
          overlay ? "space-y-1 px-3 pt-6 [mask-image:linear-gradient(to_bottom,transparent,black_28%)]" : "space-y-0.5 px-2 py-2"
        }`}
      >
        {entries.length === 0 && !overlay ? (
          <li className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <EmptyArt />
            <p className="text-sm font-semibold text-white/80">The chat is quiet</p>
            <p className="text-[13px] text-white/50">Say hi and cheer the players on.</p>
          </li>
        ) : null}
        {entries.map((e) =>
          e.kind === "message" ? (
            <MessageLine
              key={e.id}
              m={e}
              overlay={overlay}
              role={e.userId === hostId ? "host" : cohostIds.includes(e.userId) ? "cohost" : null}
              onPick={onPick && canModerate?.(e) ? () => onPick(e) : undefined}
            />
          ) : (
            <MomentLine key={e.id} item={e} overlay={overlay} />
          )
        )}
      </ol>

      {!overlay && onQuick && !muted ? (
        <div className="flex gap-1.5 px-3 pt-1">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              disabled={wait > 0}
              onClick={() => onQuick(q)}
              className="min-h-9 touch-manipulation rounded-full bg-white/[0.06] px-3 text-sm font-bold text-white/85 transition hover:bg-white/[0.12] active:scale-95 disabled:opacity-40 motion-reduce:transform-none"
            >
              {q}
            </button>
          ))}
        </div>
      ) : null}

      <form onSubmit={onSend} className="flex items-center gap-2 px-3 pb-2 pt-2">
        <label className="sr-only" htmlFor={`quiz-chat-${variant}`}>
          Message
        </label>
        <input
          id={`quiz-chat-${variant}`}
          value={text}
          onChange={(e) => onText(e.target.value)}
          maxLength={maxLength}
          disabled={muted}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={muted ? "The host turned off your chat" : "Send a message"}
          className={`min-h-11 min-w-0 flex-1 rounded-full border px-4 text-[15px] text-white placeholder:text-white/45 focus:border-[#a99bff] focus:outline-none disabled:opacity-60 ${
            overlay ? "border-white/10 bg-black/45" : "border-white/[0.08] bg-white/[0.05]"
          }`}
        />
        {slowButton}
        {overlay && !slowButton && slow && onSlowInfo ? (
          <button
            type="button"
            onClick={onSlowInfo}
            aria-label={`Slow mode ${slow} seconds. What it does`}
            data-testid="slow-info"
            className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-white/10 bg-black/45 px-3 text-[12px] font-bold text-white/85 transition active:scale-95 motion-reduce:transform-none"
          >
            <Clock className="h-3.5 w-3.5" aria-hidden /> {slow}s
            <Info className="h-3.5 w-3.5 text-[#3ee8ff]" aria-hidden />
          </button>
        ) : null}
        <button
          type="submit"
          disabled={!text.trim() || muted || wait > 0}
          aria-label="Send"
          className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-primary px-3 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-40 motion-reduce:transform-none"
        >
          {wait > 0 ? `${wait}s` : <Send className="h-5 w-5" aria-hidden />}
        </button>
      </form>
      {children}
    </section>
  );
});

function MessageLine({ m, overlay, role, onPick }: { m: ChatMessage; overlay: boolean; role: "host" | "cohost" | null; onPick?: () => void }) {
  const colour = role === "host" ? "#b9adff" : nameColour(m.userId);
  const body = (
    <>
      {role ? (
        <span
          className={`mr-1.5 inline-block translate-y-[-1px] rounded px-1 py-px align-middle text-[9px] font-extrabold uppercase tracking-wider text-white ${
            role === "host" ? "bg-primary" : "bg-[#3e8bff]"
          }`}
        >
          {role === "host" ? "Host" : "Co-host"}
        </span>
      ) : null}
      <span className="mr-1.5 font-bold" style={{ color: colour }} data-testid="chat-name">
        {m.mine ? "You" : m.name}
      </span>
      <span className="break-words" style={{ color: `color-mix(in srgb, ${colour} 30%, white)` }} data-testid="chat-text">
        {m.text}
      </span>
      {m.failed ? <span className="ml-1.5 text-xs font-semibold text-[#ff7a80]">Not sent</span> : null}
    </>
  );
  const box = `w-fit max-w-full rounded-2xl px-3 py-1.5 text-left ${overlay ? "bg-black/45 [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]" : ""}`;
  return (
    <li className="text-[14px] leading-snug" data-testid="chat-line">
      {onPick ? (
        <button type="button" onClick={onPick} className={`${box} ${overlay ? "" : "hover:bg-white/[0.05]"}`}>
          {body}
        </button>
      ) : (
        <div className={`${box} ${overlay ? "" : "hover:bg-white/[0.03]"}`}>{body}</div>
      )}
    </li>
  );
}

const MOMENT = {
  join: { icon: LogIn, colour: "#3ee39a", text: (i: FeedItem) => `${i.name} joined` },
  hand: { icon: Hand, colour: "#ffc85c", text: (i: FeedItem) => `${i.name} raised a hand` },
  won: { icon: CheckCircle2, colour: "#3ee39a", text: (i: FeedItem) => `${i.name} got it right${i.kind === "won" && i.points ? ` · +${i.points} ${SCORE_SHORT}` : ""}` },
} as const;

function MomentLine({ item, overlay }: { item: FeedItem; overlay: boolean }) {
  const m = MOMENT[item.kind];
  const Icon = m.icon;
  return (
    <li data-testid={`chat-moment-${item.kind}`} className={overlay ? "" : "px-1 py-0.5"}>
      <span
        className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
          overlay ? "bg-black/45" : "bg-white/[0.04]"
        }`}
        style={{ color: m.colour }}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate">{m.text(item)}</span>
      </span>
    </li>
  );
}

/** A small speech-bubble scene for the empty chat (SVG, no image to load). */
function EmptyArt() {
  return (
    <svg viewBox="0 0 120 80" className="h-16 w-auto" aria-hidden>
      <rect x="8" y="10" width="64" height="40" rx="14" fill="#6a57e5" />
      <path d="M24 50 l-6 14 l18 -14z" fill="#6a57e5" />
      <circle cx="28" cy="30" r="4" fill="#fff" />
      <circle cx="40" cy="30" r="4" fill="#fff" />
      <circle cx="52" cy="30" r="4" fill="#fff" />
      <rect x="56" y="34" width="56" height="34" rx="12" fill="#ffb020" />
      <path d="M98 68 l6 10 l-16 -10z" fill="#ffb020" />
      <path d="M72 51 h28" stroke="#1b1240" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
