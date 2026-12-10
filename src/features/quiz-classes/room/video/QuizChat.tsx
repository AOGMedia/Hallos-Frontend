"use client";

import { memo, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useCall } from "@stream-io/video-react-sdk";
import { Clock, MessageCircle, Send, ShieldCheck, UserX, VolumeX, Volume2 } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { newEventId } from "@/features/live/getstream/lib/events";
import { tap } from "../../lib/haptics";
import { roomApi } from "../api";
import { isRunner } from "../model";
import { useRoom } from "../store";

/** Quiz chat rides on the call as its own event kind (not the class chat's). */
export const QUIZ_CHAT_EVENT = "hallos.quizchat";
const MAX_LENGTH = 300;
const MAX_MESSAGES = 150;
const SLOW_STEPS = [0, 5, 10, 30, 60];

interface Message {
  id: string;
  userId: number;
  name: string;
  text: string;
  mine: boolean;
  failed?: boolean;
}

/**
 * Chat for the quiz. Who may talk (muted people, slow mode) comes from the
 * room's state, which the server owns; muted people's messages are dropped
 * here too. Hosts and co-hosts tap a name to mute, remove or promote.
 */
export const QuizChat = memo(function QuizChat({ id, variant, onError }: { id: string; variant: "panel" | "overlay"; onError: (message: string) => void }) {
  const call = useCall();
  const myId = useRoom((s) => s.me.userId);
  const runner = useRoom(isRunner);
  const isHost = useRoom((s) => s.me.role === "host");
  const muted = useRoom((s) => s.chat.muted);
  const slow = useRoom((s) => s.chat.slowModeSeconds);
  const mutedIds = useRoom((s) => (s.chat.mutedUserIds ?? []).join(","));
  const cohostIds = useRoom((s) => s.cohosts.map((c) => c.userId).join(","));
  const hostId = useRoom((s) => s.host.id);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [menu, setMenu] = useState<Message | null>(null);
  const [slowOpen, setSlowOpen] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const blocked = useRef(new Set<number>());
  blocked.current = new Set(mutedIds.split(",").filter(Boolean).map(Number));

  const append = useCallback((m: Message) => setMessages((list) => [...list.slice(-(MAX_MESSAGES - 1)), m]), []);

  useEffect(() => {
    if (!call) return;
    return call.on("custom", (event) => {
      const payload = event.custom as { kind?: string; id?: string; text?: string } | undefined;
      if (payload?.kind !== QUIZ_CHAT_EVENT || !payload.id || !payload.text) return;
      const userId = Number(event.user?.id);
      if (!Number.isFinite(userId) || userId === myId || blocked.current.has(userId)) return;
      append({
        id: payload.id,
        userId,
        name: (event.user as { name?: string } | undefined)?.name || "Guest",
        text: String(payload.text).slice(0, MAX_LENGTH),
        mine: false,
      });
    });
  }, [call, myId, append]);

  // Someone just got muted or removed: their messages go too.
  useEffect(() => {
    const ids = blocked.current;
    if (ids.size) setMessages((list) => list.filter((m) => m.mine || !ids.has(m.userId)));
  }, [mutedIds]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  // Slow mode countdown on the send button.
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= waitUntil) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [waitUntil]);

  const wait = Math.max(0, Math.ceil((waitUntil - now) / 1000));

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim().slice(0, MAX_LENGTH);
    if (!body || !call || muted || wait > 0) return;
    const message = { id: newEventId(), userId: myId, name: "You", text: body, mine: true };
    append(message);
    setText("");
    if (slow && !runner) {
      setWaitUntil(Date.now() + slow * 1000);
      setNow(Date.now());
    }
    try {
      await call.sendCustomEvent({ kind: QUIZ_CHAT_EVENT, id: message.id, text: body });
    } catch {
      setMessages((list) => list.map((m) => (m.id === message.id ? { ...m, failed: true } : m)));
    }
  };

  const moderate = async (action: "mute_chat" | "unmute_chat" | "remove", userId: number) => {
    setMenu(null);
    try {
      await roomApi.moderate(id, { action, userId });
    } catch (error) {
      onError(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };
  const setCohost = async (userId: number, on: boolean) => {
    setMenu(null);
    try {
      await roomApi.cohost(id, userId, on);
    } catch (error) {
      onError(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };
  const setSlow = async (seconds: number) => {
    setSlowOpen(false);
    try {
      await roomApi.moderate(id, { action: "slow_mode", seconds });
    } catch (error) {
      onError(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };

  const overlay = variant === "overlay";
  const menuMuted = menu ? blocked.current.has(menu.userId) : false;
  const menuCohost = menu ? cohostIds.split(",").includes(String(menu.userId)) : false;

  return (
    <section aria-label="Chat" data-testid="quiz-chat" className={overlay ? "flex max-h-[22dvh] flex-col" : "flex h-full flex-col bg-[#0f1422]"}>
      {!overlay ? (
        <header className="flex items-center justify-between gap-2 px-4 py-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">
            <MessageCircle className="h-4 w-4 text-primary" aria-hidden /> Chat
          </h2>
          {slow ? (
            <span className="flex items-center gap-1 text-xs text-white/55">
              <Clock className="h-3.5 w-3.5" aria-hidden /> Slow mode {slow}s
            </span>
          ) : null}
        </header>
      ) : null}

      <ol
        ref={listRef}
        className={`min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-3 ${
          overlay ? "[mask-image:linear-gradient(to_bottom,transparent,black_28%)] pt-6" : "pb-2"
        }`}
      >
        {messages.length === 0 && !overlay ? (
          <li className="px-2 py-8 text-center text-sm text-white/45">Say hi. Chat is for everyone in the room.</li>
        ) : null}
        {messages.map((m) => {
          const canModerate = runner && !m.mine && m.userId !== hostId;
          const line = (
            <>
              <span className="mr-1.5 font-semibold text-white/90">{m.name}</span>
              <span className="break-words text-white/85">{m.text}</span>
              {m.failed ? <span className="ml-1.5 text-xs text-[#ff7a80]">Not sent</span> : null}
            </>
          );
          return (
            <li key={m.id} className="text-[14px] leading-snug">
              {canModerate ? (
                <button
                  type="button"
                  onClick={() => setMenu(m)}
                  className={`w-fit max-w-full rounded-2xl px-3 py-1.5 text-left ${overlay ? "bg-black/40" : "hover:bg-white/[0.05]"}`}
                >
                  {line}
                </button>
              ) : (
                <div className={`w-fit max-w-full rounded-2xl px-3 py-1.5 ${overlay ? "bg-black/40" : ""}`}>{line}</div>
              )}
            </li>
          );
        })}
      </ol>

      <form onSubmit={(e) => void send(e)} className="flex items-center gap-2 px-3 pb-2 pt-1.5">
        <label className="sr-only" htmlFor={`quiz-chat-${variant}`}>
          Message
        </label>
        <input
          id={`quiz-chat-${variant}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_LENGTH}
          disabled={muted}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={muted ? "The host turned off your chat" : "Say something…"}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-black/45 px-4 text-[15px] text-white placeholder:text-white/45 focus:border-primary focus:outline-none disabled:opacity-60"
        />
        {runner ? (
          <button
            type="button"
            onClick={() => setSlowOpen(true)}
            aria-label={slow ? `Slow mode ${slow} seconds` : "Slow mode"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 text-white/80 hover:bg-black/60"
          >
            <Clock className="h-5 w-5" aria-hidden />
          </button>
        ) : null}
        <button
          type="submit"
          disabled={!text.trim() || muted || wait > 0}
          aria-label="Send"
          className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-primary px-3 text-sm font-semibold text-white disabled:opacity-40"
        >
          {wait > 0 ? `${wait}s` : <Send className="h-5 w-5" aria-hidden />}
        </button>
      </form>

      <Sheet open={Boolean(menu)} onClose={() => setMenu(null)} title={menu?.name ?? ""}>
        {menu ? (
          <div className="space-y-1 px-3 pb-[max(env(safe-area-inset-bottom),16px)]">
            <MenuItem
              icon={menuMuted ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
              label={menuMuted ? "Let them chat again" : "Turn off their chat"}
              onClick={() => void moderate(menuMuted ? "unmute_chat" : "mute_chat", menu.userId)}
            />
            {isHost ? (
              <MenuItem
                icon={<ShieldCheck className="h-5 w-5" aria-hidden />}
                label={menuCohost ? "Remove as co-host" : "Make co-host"}
                onClick={() => void setCohost(menu.userId, !menuCohost)}
              />
            ) : null}
            <MenuItem icon={<UserX className="h-5 w-5" aria-hidden />} label="Remove from the room" danger onClick={() => void moderate("remove", menu.userId)} />
          </div>
        ) : null}
      </Sheet>

      <Sheet open={slowOpen} onClose={() => setSlowOpen(false)} title="Slow mode" icon={<Clock className="h-4 w-4 text-primary" aria-hidden />}>
        <div className="grid grid-cols-5 gap-2 px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
          {SLOW_STEPS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={slow === s}
              onClick={() => void setSlow(s)}
              className={`min-h-12 rounded-2xl text-sm font-semibold ${slow === s ? "bg-primary text-white" : "bg-white/[0.06] text-white/85 hover:bg-white/10"}`}
            >
              {s ? `${s}s` : "Off"}
            </button>
          ))}
        </div>
      </Sheet>
    </section>
  );
});

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        tap();
        onClick();
      }}
      className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-[15px] font-medium hover:bg-white/[0.06] ${danger ? "text-[#ff7a80]" : "text-white"}`}
    >
      {icon}
      {label}
    </button>
  );
}
