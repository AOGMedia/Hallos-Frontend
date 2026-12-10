"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Call } from "@stream-io/video-react-sdk";
import { QuizApiError } from "../api";
import { roomApi } from "./api";
import { isQuizEvent, msLeft } from "./model";
import type { RoomStore } from "./store";

/**
 * Keeps the room's store in step with the server:
 *  - quiz events from the call (only from the Hallos system user)
 *  - a full fetch when an event skips ahead, after reconnecting, or when a
 *    countdown has run out and no event came to close it
 *  - without a call (video unavailable, or the lobby before the call opens),
 *    a gentle poll instead
 */
export function useRoomSync({
  id,
  store,
  call,
  onSignal,
}: {
  id: string;
  store: RoomStore;
  call: Call | null;
  onSignal: (signal: "replaced" | "removed") => void;
}) {
  const fetching = useRef<Promise<void> | null>(null);
  const signal = useRef(onSignal);
  signal.current = onSignal;

  const refetch = useCallback(() => {
    if (fetching.current) return fetching.current;
    fetching.current = roomApi
      .state(id)
      .then((next) => store.set(next))
      .catch((error) => {
        if (error instanceof QuizApiError && error.status === 403) signal.current("removed");
      })
      .finally(() => {
        fetching.current = null;
      });
    return fetching.current;
  }, [id, store]);

  // Events from the call.
  useEffect(() => {
    if (!call) return;
    return call.on("custom", (event) => {
      const payload = event.custom;
      if (!isQuizEvent(payload, event.user?.id, id)) return;
      const result = store.apply(payload);
      if (result.replaced) signal.current("replaced");
      if (result.removed) signal.current("removed");
      if (result.refetch) void refetch();
    });
  }, [call, id, store, refetch]);

  // Back from the background or offline: catch up.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    window.addEventListener("online", refetch);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", refetch);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refetch]);

  // A countdown ran out a few seconds ago and nothing closed it: ask once.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastKey = "";
    const arm = () => {
      const { round, paused, status } = store.get();
      const deadline = round?.status === "answering" ? round.answerDeadlineAt : round?.status === "open" ? round.deadlineAt : null;
      const key = `${round?.id}:${round?.status}:${deadline}:${Boolean(paused)}`;
      if (key === lastKey) return;
      lastKey = key;
      if (timer) clearTimeout(timer);
      if (!deadline || paused || status !== "live") return;
      timer = setTimeout(() => void refetch(), msLeft(deadline, store.offset()) + 3500);
    };
    arm();
    const unsubscribe = store.subscribe(arm);
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [store, refetch]);

  // Hosts and co-hosts pick from the raised hands. Hand updates are batched
  // events, so while a question is open a quiet re-read keeps the list right
  // even if one of those updates goes missing.
  useEffect(() => {
    if (!call) return;
    const timer = setInterval(() => {
      const s = store.get();
      const runner = s.me.role === "host" || s.me.role === "cohost";
      if (runner && s.status === "live" && s.round?.status === "open" && document.visibilityState === "visible") void refetch();
    }, 5000);
    return () => clearInterval(timer);
  }, [call, store, refetch]);

  // No call: poll (quick while live, slow in the lobby).
  useEffect(() => {
    if (call) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let armedFor = store.get().status;
    const gap = () => (store.get().status === "live" ? 3000 : 20000);
    const arm = () => {
      if (timer) clearTimeout(timer);
      armedFor = store.get().status;
      timer = setTimeout(tick, gap());
    };
    const tick = async () => {
      if (stopped) return;
      const { status } = store.get();
      if (status === "ended" || status === "cancelled") return;
      if (document.visibilityState === "visible") await refetch();
      if (!stopped) arm();
    };
    arm();
    // Going live from the lobby: switch to the quick pace straight away.
    const unsubscribe = store.subscribe(() => {
      if (store.get().status !== armedFor) arm();
    });
    return () => {
      stopped = true;
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [call, store, refetch]);

  return refetch;
}

/** The host and co-hosts tell the server they're still running the room. */
export function useHeartbeat(id: string, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const beat = () => void roomApi.heartbeat(id).catch(() => {});
    beat();
    const timer = setInterval(beat, 15_000);
    return () => clearInterval(timer);
  }, [id, active]);
}

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "error" | "success";
}

/** Small, polite messages at the top of the room. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const show = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const toast = { id: next.current++, text, tone };
    setToasts((list) => [...list.slice(-2), toast]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== toast.id)), 3800);
  }, []);
  return { toasts, show };
}

/**
 * Wraps one room action: no double sends while it runs, a friendly message
 * when the server says no, and (for the host's actions) a fresh state after.
 */
export function useAction<A extends unknown[], R>(
  run: (...args: A) => Promise<R>,
  { onError, after }: { onError: (message: string) => void; after?: (result: R) => void },
) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const go = useCallback(
    async (...args: A): Promise<R | undefined> => {
      if (running.current) return undefined;
      running.current = true;
      setBusy(true);
      try {
        const result = await run(...args);
        after?.(result);
        return result;
      } catch (error) {
        onError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
        return undefined;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [run, onError, after],
  );
  return [go, busy] as const;
}
