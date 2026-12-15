"use client";

import { memo, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useCall } from "@stream-io/video-react-sdk";
import { Clock, Info, ShieldCheck, UserX, VolumeX, Volume2 } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { newEventId } from "@/features/live/getstream/lib/events";
import { tap } from "../../lib/haptics";
import { roomApi } from "../api";
import { isRunner } from "../model";
import { useRoom } from "../store";
import { feedItems, onFeed } from "../feed";
import { ChatView, type ChatEntry, type ChatMessage } from "../components/ChatView";
import { SlowModeInfo } from "../components/SlowModeInfo";

/** Quiz chat rides on the call as its own event kind (not the class chat's). */
export const QUIZ_CHAT_EVENT = "hallos.quizchat";
const MAX_LENGTH = 300;
const MAX_MESSAGES = 150;
const SLOW_STEPS = [0, 5, 10, 30, 60];

type Message = ChatMessage;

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
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [text, setText] = useState("");
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [menu, setMenu] = useState<Message | null>(null);
  const [slowOpen, setSlowOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const blocked = useRef(new Set<number>());
  blocked.current = new Set(mutedIds.split(",").filter(Boolean).map(Number));

  const append = useCallback((m: ChatEntry) => setMessages((list) => [...list.slice(-(MAX_MESSAGES - 1)), m]), []);

  // The room's moments (joins, hands, right answers) appear between messages.
  useEffect(() => {
    const seen = new Set(feedItems().map((i) => i.id));
    return onFeed(() => {
      for (const item of feedItems()) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        append(item);
      }
    });
  }, [append]);

  useEffect(() => {
    if (!call) return;
    return call.on("custom", (event) => {
      const payload = event.custom as { kind?: string; id?: string; text?: string } | undefined;
      if (payload?.kind !== QUIZ_CHAT_EVENT || !payload.id || !payload.text) return;
      const userId = Number(event.user?.id);
      if (!Number.isFinite(userId) || userId === myId || blocked.current.has(userId)) return;
      append({
        id: payload.id,
        kind: "message",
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
    if (ids.size) setMessages((list) => list.filter((m) => m.kind !== "message" || m.mine || !ids.has(m.userId)));
  }, [mutedIds]);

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

  const sendText = async (raw: string, fromInput: boolean) => {
    const body = raw.trim().slice(0, MAX_LENGTH);
    if (!body || !call || muted || wait > 0) return;
    const message: Message = { id: newEventId(), kind: "message", userId: myId, name: "You", text: body, mine: true };
    append(message);
    if (fromInput) setText("");
    if (slow && !runner) {
      setWaitUntil(Date.now() + slow * 1000);
      setNow(Date.now());
    }
    try {
      await call.sendCustomEvent({ kind: QUIZ_CHAT_EVENT, id: message.id, text: body });
    } catch {
      setMessages((list) => list.map((m) => (m.id === message.id && m.kind === "message" ? { ...m, failed: true } : m)));
    }
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    void sendText(text, true);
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

  const menuMuted = menu ? blocked.current.has(menu.userId) : false;
  const menuCohost = menu ? cohostIds.split(",").includes(String(menu.userId)) : false;

  return (
    <ChatView
      variant={variant}
      entries={messages}
      hostId={hostId}
      cohostIds={cohostIds.split(",").filter(Boolean).map(Number)}
      slow={slow}
      onPick={setMenu}
      canModerate={(m) => runner && !m.mine && m.userId !== hostId}
      text={text}
      onText={setText}
      onSend={send}
      onQuick={(q) => void sendText(q, false)}
      muted={muted}
      wait={wait}
      maxLength={MAX_LENGTH}
      onSlowInfo={() => setInfoOpen(true)}
      slowButton={
        runner ? (
          <span className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setSlowOpen(true)}
              aria-label={slow ? `Slow mode ${slow} seconds` : "Slow mode"}
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white/80 hover:bg-black/60"
            >
              <Clock className="h-5 w-5" aria-hidden />
              {slow ? <span className="absolute -right-0.5 -top-0.5 rounded-full bg-[#3ee8ff] px-1 text-[9px] font-extrabold leading-4 text-[#0a1230]">{slow}</span> : null}
            </button>
            <button
              type="button"
              data-testid="slow-info"
              onClick={() => {
                tap();
                setInfoOpen(true);
              }}
              aria-label="What slow mode does"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <Info className="h-4 w-4" aria-hidden />
            </button>
          </span>
        ) : null
      }
    >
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

      <SlowModeInfo open={infoOpen} onClose={() => setInfoOpen(false)} seconds={slow} runner={runner} />
      <Sheet open={slowOpen} onClose={() => setSlowOpen(false)} title="Slow mode" icon={<Clock className="h-4 w-4 text-primary" aria-hidden />}>
        <p className="px-4 pb-3 text-sm text-white/65">
          Everyone waits this long between messages. You and co-hosts aren&apos;t slowed.{" "}
          <button type="button" onClick={() => { setSlowOpen(false); setInfoOpen(true); }} className="font-semibold text-[#3ee8ff]">
            More
          </button>
        </p>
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
    </ChatView>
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
