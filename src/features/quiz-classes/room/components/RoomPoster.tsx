"use client";

import { memo, useSyncExternalStore, type ReactNode } from "react";
import { BACKDROP, PosterBackdrop, PosterTitle, styleFor } from "../../contestant/posterStyles";
import { useRoom } from "../store";

/**
 * The quiz's cover behind the room while the host's camera is off (or there's
 * no video here): the cover photo, or the poster design the host chose. Dimmed
 * so the question and chat stay easy to read. One image, no animation.
 */
const WIDE = "(min-width: 1024px)";
const onWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export const RoomPoster = memo(function RoomPoster({ children }: { children?: ReactNode }) {
  const id = useRoom((s) => s.id);
  const title = useRoom((s) => s.title);
  const coverUrl = useRoom((s) => s.coverUrl);
  const posterStyle = useRoom((s) => s.poster?.style ?? null);
  const hideTitle = useRoom((s) => Boolean(s.poster?.hideTitle));
  const style = styleFor(id, posterStyle);
  // Phones: the smaller title, clear of the camera strip and the side buttons.
  const wide = useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => false);

  return (
    <div data-testid="room-poster" className="relative h-full w-full overflow-hidden" style={{ backgroundColor: coverUrl ? "#0b0f1a" : BACKDROP[style] }}>
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- covers come from our own upload storage
        <img src={coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
      ) : (
        <PosterBackdrop style={style} />
      )}
      {/* Dims the art so overlays stay readable; darker at the bottom where the question sits. */}
      <div aria-hidden className="absolute inset-0 bg-black/35" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-black/30" />
      <div className="relative flex h-full flex-col items-center px-24 pt-[11dvh] text-center lg:px-6 lg:pt-[14dvh]">
        {!coverUrl && !hideTitle ? (
          <div className="mb-4 w-full max-w-md lg:mb-6">
            <PosterTitle title={title} style={style} small={!wide} />
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
});
