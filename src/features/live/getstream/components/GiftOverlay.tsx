"use client";

import { memo, useCallback, useRef, useState } from "react";
import type { GiftDefinition } from "../api";
import { describeGiftEvent, giftLook, useGiftEvents } from "../hooks/useGifts";
import type { GiftEventPayload } from "../lib/events";
import { GiftBurst, type ShowingGift } from "./GiftBurst";

const MAX_QUEUED = 8;

/**
 * Plays gifts one after another in the middle of the stage. Listens to the
 * room itself, so gift bursts never re-render the video stage or controls.
 */
export const GiftOverlay = memo(function GiftOverlay({
  catalog,
  selfId,
}: {
  catalog: GiftDefinition[] | undefined;
  selfId: string;
}) {
  const [queue, setQueue] = useState<ShowingGift[]>([]);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;

  useGiftEvents((event: GiftEventPayload) => {
    const look = giftLook(event.code, catalogRef.current);
    const line = describeGiftEvent(event, selfId, look.name);
    // A burst of gifts: keep the newest few so it never falls minutes behind.
    setQueue((prev) => [...prev, { id: event.id, emoji: look.emoji, animation: look.animation, line }].slice(-MAX_QUEUED));
  });

  const done = useCallback(() => setQueue((prev) => prev.slice(1)), []);
  const current = queue[0];
  if (!current) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden" aria-live="polite">
      <GiftBurst key={current.id} gift={current} onDone={done} />
    </div>
  );
});
