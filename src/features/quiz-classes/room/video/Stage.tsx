"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import {
  hasVideo,
  ParticipantView,
  useCall,
  useCallStateHooks,
  type StreamVideoParticipant,
  type VideoPlaceholderProps,
} from "@stream-io/video-react-sdk";
import { RoomAvatar } from "@/features/live/getstream/components/RoomAvatar";
import { useRoom } from "../store";
import { StageView, type StageTile } from "../components/StageView";

const STRIP_MAX = 8;
const VIDEO_CLASS = "!h-full !w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover";

function Placeholder({ participant }: VideoPlaceholderProps) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#151b2a]">
      <RoomAvatar
        name={participant.name || participant.userId}
        image={participant.image}
        speaking={participant.isSpeaking}
        className="aspect-square w-[34%] min-w-12 max-w-40 text-xl ring-1 ring-white/10 sm:text-3xl"
      />
    </div>
  );
}

const tileOf = (p: StreamVideoParticipant): StageTile => ({
  key: p.sessionId,
  userId: p.userId,
  name: p.name || "Guest",
  speaking: p.isSpeaking,
  hasVideo: hasVideo(p),
  video: <ParticipantView participant={p} trackType="videoTrack" VideoPlaceholder={Placeholder} ParticipantViewUI={null} className={VIDEO_CLASS} />,
});

/**
 * Live video for the stage (layout in StageView). Only what's on screen is
 * subscribed (setViewport), so a big room stays light on data.
 */
export const Stage = memo(function Stage() {
  const call = useCall();
  const { useParticipants } = useCallStateHooks();
  const participants = useParticipants();
  const hostId = useRoom((s) => String(s.host.id));
  const answererId = useRoom((s) => (s.round?.status === "answering" && s.round.answererId != null ? String(s.round.answererId) : null));
  const cohostIds = useRoom((s) => s.cohosts.map((c) => String(c.userId)).join(","));
  const stripRef = useRef<HTMLDivElement>(null);

  const host = participants.find((p) => p.userId === hostId);
  const spotlight = answererId ? participants.find((p) => p.userId === answererId) : undefined;
  const strip = useMemo(() => {
    const cohosts = new Set(cohostIds.split(",").filter(Boolean));
    return participants
      .filter((p) => p.userId !== hostId && p.userId !== answererId && (p.publishedTracks.length > 0 || cohosts.has(p.userId)))
      .sort((a, b) => Number(cohosts.has(b.userId)) - Number(cohosts.has(a.userId)) || Number(b.isSpeaking) - Number(a.isSpeaking))
      .slice(0, STRIP_MAX)
      .map(tileOf);
  }, [participants, hostId, answererId, cohostIds]);

  useEffect(() => {
    const el = stripRef.current;
    if (!el || !call) return;
    return call.setViewport(el);
  }, [call]);

  return <StageView host={host ? tileOf(host) : null} spotlight={spotlight ? tileOf(spotlight) : null} strip={strip} stripRef={stripRef} />;
});
