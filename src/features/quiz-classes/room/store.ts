"use client";

import { createContext, useContext, useRef, useSyncExternalStore } from "react";
import type { RoomState } from "./api";
import { applyEvent, clockOffset, type QuizEvent } from "./model";

/**
 * The room's state lives outside React. Components read just the slice they
 * draw (useRoom(selector)), so a hands update re-renders the hands list and
 * nothing else; the video stage never re-renders for quiz events.
 */

type Listener = () => void;
export type RoomSignal = "replaced" | "removed";

export interface RoomStore {
  get: () => RoomState;
  set: (state: RoomState) => void;
  /** Applies a server event. Returns whether the full state should be fetched. */
  apply: (event: QuizEvent) => { refetch: boolean; replaced?: boolean; removed?: boolean };
  subscribe: (listener: Listener) => () => void;
  /** Every quiz event as it arrives (gifts and other moments that aren't state). */
  onEvent: (listener: (event: QuizEvent) => void) => () => void;
  /** Server clock minus this device's clock. */
  offset: () => number;
  seatId: () => string | null;
  setSeat: (seat: string | null, seatId: string | null) => void;
  seat: () => string | null;
}

/** How far along the room is: a snapshot never moves it backwards. */
const stage = (status: RoomState["status"]) => (status === "live" ? 1 : status === "ended" || status === "cancelled" ? 2 : 0);

export function createRoomStore(initial: RoomState, { seat = null, seatId = null }: { seat?: string | null; seatId?: string | null } = {}): RoomStore {
  let state = initial;
  let offset = clockOffset(initial.serverTime);
  let mySeat = seat;
  let mySeatId = seatId;
  const listeners = new Set<Listener>();
  const eventListeners = new Set<(event: QuizEvent) => void>();
  const emit = () => listeners.forEach((l) => l());

  return {
    get: () => state,
    set: (next) => {
      // An older snapshot (a slow response) never overwrites newer events, and
      // never takes the room back a step (a poll sent before "go live" that
      // lands after it would show the lobby again).
      if (next.seq < state.seq && next.status === state.status) return;
      if (stage(next.status) < stage(state.status) && next.seq <= state.seq) return;
      state = next;
      offset = clockOffset(next.serverTime);
      emit();
    },
    apply: (event) => {
      const fresh = event.seq > state.seq;
      const result = applyEvent(state, event, { seatId: mySeatId });
      if (result.state !== state) {
        state = result.state;
        offset = clockOffset(event.serverTime);
        emit();
      }
      if (fresh) eventListeners.forEach((l) => l(event));
      return result;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onEvent: (listener) => {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    offset: () => offset,
    seat: () => mySeat,
    seatId: () => mySeatId,
    setSeat: (s, id) => {
      mySeat = s;
      mySeatId = id;
    },
  };
}

export const RoomStoreContext = createContext<RoomStore | null>(null);

export function useRoomStore(): RoomStore {
  const store = useContext(RoomStoreContext);
  if (!store) throw new Error("useRoomStore must be used inside the quiz room");
  return store;
}

/** Shallow-equal for small objects and arrays, so selectors returning objects don't loop. */
function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Reads one slice of the room's state; re-renders only when that slice changes. */
export function useRoom<T>(selector: (state: RoomState) => T): T {
  const store = useRoomStore();
  const cache = useRef<{ state: RoomState; value: T } | null>(null);
  const read = () => {
    const state = store.get();
    if (cache.current && cache.current.state === state) return cache.current.value;
    const value = selector(state);
    if (cache.current && shallowEqual(cache.current.value, value)) {
      cache.current = { state, value: cache.current.value };
      return cache.current.value;
    }
    cache.current = { state, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, read, read);
}
