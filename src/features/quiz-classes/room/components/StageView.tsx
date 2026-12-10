"use client";

import { memo, type ReactNode, type Ref } from "react";
import { Hand } from "lucide-react";
import { RoomAvatar } from "@/features/live/getstream/components/RoomAvatar";
import { useRoom } from "../store";

/** One camera on the stage. `video` is whatever draws it (the SDK's view, or a still). */
export interface StageTile {
  key: string;
  userId: string;
  name: string;
  speaking?: boolean;
  video: ReactNode;
}

/**
 * The stage's layout, with no video SDK in it: the host full size, the
 * contestant answering in a spotlight window, and a strip of contestants'
 * cameras showing who has a hand up. Stage.tsx feeds it live video.
 */
export const StageView = memo(function StageView({
  host,
  spotlight,
  strip,
  stripRef,
}: {
  host: StageTile | null;
  spotlight: StageTile | null;
  strip: StageTile[];
  stripRef?: Ref<HTMLDivElement>;
}) {
  const hostName = useRoom((s) => s.host.name);
  const answererName = useRoom((s) => (s.round?.status === "answering" ? s.round.answerer?.name ?? null : null));
  const handOrder = useRoom((s) => s.hands.queue.map((h) => String(h.userId)).join(","));
  const handPosition = (userId: string) => {
    const i = handOrder ? handOrder.split(",").indexOf(userId) : -1;
    return i >= 0 ? i + 1 : null;
  };

  return (
    <div className="relative h-full w-full bg-[#0b0f1a]">
      {host ? (
        <div className="absolute inset-0">{host.video}</div>
      ) : (
        <div className="flex h-full flex-col items-center justify-start gap-3 px-6 pt-[16dvh] text-center text-white/70">
          <RoomAvatar name={hostName} image={null} speaking={false} className="h-24 w-24 text-3xl ring-1 ring-white/10" />
          <p className="text-sm">Waiting for {hostName}&apos;s camera…</p>
        </div>
      )}

      {spotlight ? (
        <div
          data-testid="spotlight"
          className="absolute left-3 top-[calc(max(env(safe-area-inset-top),10px)+64px)] z-10 aspect-[3/4] w-[34%] max-w-[220px] overflow-hidden rounded-3xl shadow-[0_12px_40px_rgba(0,0,0,0.5)] ring-2 ring-[#14c877] animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none lg:w-[22%]"
        >
          {spotlight.video}
          <span className="absolute inset-x-2 bottom-2 truncate rounded-full bg-black/65 px-2.5 py-1 text-center text-xs font-semibold text-white">
            {(answererName ?? spotlight.name).split(" ")[0]} is answering
          </span>
        </div>
      ) : null}

      <div
        ref={stripRef}
        aria-label="Contestants"
        className="absolute left-3 top-[calc(max(env(safe-area-inset-top),10px)+64px)] z-[5] flex max-h-[45%] flex-col gap-2 overflow-y-auto [scrollbar-width:none] data-[spot=true]:hidden lg:max-h-[60%]"
        data-spot={Boolean(spotlight)}
      >
        {strip.map((tile) => {
          const hand = handPosition(tile.userId);
          return (
            <div key={tile.key} className="relative aspect-[3/4] w-16 shrink-0 overflow-hidden rounded-2xl bg-[#151b2a] ring-1 ring-white/15 sm:w-20">
              {tile.video}
              <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-black/60 px-1.5 py-0.5 text-center text-[10px] font-semibold text-white">
                {tile.name.split(" ")[0]}
              </span>
              {hand ? (
                <span
                  className="absolute right-1 top-1 flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full bg-[#ffb020] px-1 text-[11px] font-bold text-[#1d1400]"
                  aria-label={`Hand up, ${hand} in line`}
                >
                  <Hand className="h-3 w-3" aria-hidden />
                  {hand}
                </span>
              ) : null}
              {tile.speaking ? <span className="absolute inset-0 rounded-2xl ring-2 ring-[#14c877]" aria-hidden /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
});
