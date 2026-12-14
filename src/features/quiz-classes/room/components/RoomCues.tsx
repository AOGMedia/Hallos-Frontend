"use client";

import { useEffect, useRef } from "react";
import { tap } from "../../lib/haptics";
import type { RoomState } from "../api";
import { clearFeed, pushFeed } from "../feed";
import { playHand } from "../sounds";
import { useRoomStore } from "../store";

/**
 * Watches the room's state for moments the chat and the host should hear about:
 *   a new hand up: the host and co-hosts get a chime (and a buzz on phones);
 *   a round won: "Ada got it right · +10 pts" for everyone.
 * Works from the state, so it is the same with live events or polling.
 */
export function RoomCues() {
  const store = useRoomStore();
  const prev = useRef<RoomState>(store.get());

  useEffect(() => {
    clearFeed();
    // Hands already up when we arrived aren't news.
    const handsSeen = new Set<string>(store.get().hands.queue.map((h) => `${store.get().round?.id}:${h.userId}`));
    let lastChime = 0;

    return store.subscribe(() => {
      const before = prev.current;
      const now = store.get();
      prev.current = now;
      const runner = now.me.role === "host" || now.me.role === "cohost";

      if (runner && now.round) {
        let fresh = 0;
        for (const h of now.hands.queue) {
          const key = `${now.round.id}:${h.userId}`;
          if (handsSeen.has(key)) continue;
          handsSeen.add(key);
          fresh += 1;
          pushFeed({ kind: "hand", userId: h.userId, name: h.name });
        }
        // One chime for a burst of hands, at most every 1.5s.
        if (fresh && Date.now() - lastChime > 1500) {
          lastChime = Date.now();
          playHand();
          tap(30);
        }
      }

      const a = before.round;
      const b = now.round;
      if (b && a?.id === b.id && a.status !== "won" && b.status === "won" && b.winner) {
        pushFeed({ kind: "won", userId: b.winner.userId, name: b.winner.userId === now.me.userId ? "You" : b.winner.name, points: b.points });
      }
    });
  }, [store]);

  return null;
}
