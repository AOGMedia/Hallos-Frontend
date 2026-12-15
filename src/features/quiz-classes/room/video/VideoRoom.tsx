"use client";

import "@stream-io/video-react-sdk/dist/css/styles.css";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ParticipantView,
  ParticipantsAudio,
  StreamCall,
  StreamTheme,
  StreamVideo,
  StreamVideoClient,
  VideoPreview,
  useCall,
  useCallStateHooks,
  type Call,
} from "@stream-io/video-react-sdk";
import { Camera, CameraOff, Eye, Loader2, Mic, MicOff, SmilePlus } from "lucide-react";
import { ReactionBar } from "@/features/live/getstream/components/ReactionBar";
import { ReactionsOverlay } from "@/features/live/getstream/components/ReactionsOverlay";
import { RoomAvatar } from "@/features/live/getstream/components/RoomAvatar";
import { useSendReaction, type ReactionBus } from "@/features/live/getstream/hooks/useReactions";
import { tap } from "../../lib/haptics";
import type { JoinResult, VideoCredentials } from "../api";
import { useRoomSync } from "../engine";
import { useRoom, useRoomStore, type RoomSignal } from "../store";
import { RoomShell } from "../RoomShell";
import { QuizChat } from "./QuizChat";
import { WatchingButton } from "../components/Watching";
import { pushFeed, uniquePeople } from "../feed";
import { playJoin } from "../sounds";
import { setOthersHere } from "../presence";
import { Stage } from "./Stage";

const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * The room with video (loaded on demand, so the SDK only downloads here).
 * Contestants show their camera with the mic off; the mic turns on by itself
 * while they answer. Viewers never publish anything.
 */
export function VideoRoom({
  id,
  credentials,
  onJoined,
  onSignal,
  onFailed,
}: {
  id: string;
  credentials: VideoCredentials;
  onJoined: (result: JoinResult) => void;
  onSignal: (signal: RoomSignal) => void;
  onFailed: () => void;
}) {
  const { apiKey, token, callId, callType, userId } = credentials;
  const name = useRoom((s) => (s.me.role === "host" ? s.host.name : ""));
  const [client, setClient] = useState<StreamVideoClient>();
  const [call, setCall] = useState<Call>();
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    let videoClient: StreamVideoClient;
    try {
      videoClient = new StreamVideoClient({ apiKey, user: { id: userId, name: name || undefined }, token });
    } catch {
      onFailed();
      return;
    }
    const videoCall = videoClient.call(callType, callId);
    void (async () => {
      if (isTouch()) await videoCall.camera.selectTargetResolution({ width: 640, height: 480 }).catch(() => {});
      await videoCall.camera.disable().catch(() => {});
      await videoCall.microphone.disable().catch(() => {});
    })();
    setClient(videoClient);
    setCall(videoCall);
    return () => {
      videoCall.leave().catch(() => {});
      videoClient.disconnectUser().catch(() => {});
      setClient(undefined);
      setCall(undefined);
      setJoined(false);
    };
    // The name is only a label: a change mustn't reconnect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, token, callId, callType, userId, onFailed]);

  if (!client || !call) return <Loading text="Getting the room ready…" />;

  return (
    <StreamVideo client={client}>
      <StreamCall call={call}>
        <StreamTheme className="h-full">
          {joined ? (
            <Joined id={id} onJoined={onJoined} onSignal={onSignal} />
          ) : (
            <PreJoin onJoined={() => setJoined(true)} onFailed={onFailed} />
          )}
        </StreamTheme>
      </StreamCall>
    </StreamVideo>
  );
}

/**
 * A quick check before going in: your camera for players and the host, one
 * button for viewers. The tap also lets the browser play the room's sound.
 */
function PreJoin({ onJoined, onFailed }: { onJoined: () => void; onFailed: () => void }) {
  const call = useCall();
  const role = useRoom((s) => s.me.role);
  const title = useRoom((s) => s.title);
  const myName = useRoom((s) => (s.me.role === "host" ? s.host.name : "You"));
  const { useCameraState } = useCallStateHooks();
  const { isEnabled: cameraOn } = useCameraState();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publishes = role !== "viewer";

  useEffect(() => {
    if (!call || !publishes) return;
    call.camera.enable().catch(() => {});
  }, [call, publishes]);

  const join = async () => {
    if (!call) return;
    tap();
    setJoining(true);
    setError(null);
    try {
      await call.join({ create: false });
      if (role === "host") await call.microphone.enable().catch(() => {});
      if (!publishes) await call.camera.disable().catch(() => {});
      onJoined();
    } catch {
      setJoining(false);
      setError("We couldn't connect the video. Try again, or carry on without it.");
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-[#0b0f1a] px-4 py-8 text-white" data-testid="prejoin">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">{role === "viewer" ? "Watching" : role === "host" ? "Hosting" : "Playing"}</p>
        <h1 className="mt-1 text-xl font-bold">{title}</h1>
      </div>

      {publishes ? (
        <div className="relative aspect-[3/4] w-full max-w-[280px] overflow-hidden rounded-[28px] bg-[#151b2a] ring-1 ring-white/10 sm:aspect-video sm:max-w-md">
          <VideoPreview
            className="!h-full !w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
            mirror
            DisabledVideoPreview={() => <CameraOff_ name={myName} />}
            NoCameraPreview={() => <CameraOff_ name={myName} />}
            StartingCameraPreview={() => (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-white/60" aria-hidden />
              </div>
            )}
          />
          <button
            type="button"
            onClick={() => void call?.camera.toggle().catch(() => {})}
            aria-label={cameraOn ? "Turn camera off" : "Turn camera on"}
            className="absolute bottom-3 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-black/60 backdrop-blur"
          >
            {cameraOn ? <Camera className="h-5 w-5" aria-hidden /> : <CameraOff className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      ) : null}

      <p className="max-w-xs text-center text-sm text-white/60">
        {role === "host"
          ? "Your camera and mic go live to everyone in the room."
          : role === "viewer"
            ? "You're watching. Your camera and mic stay off."
            : "Others see your camera. Your mic stays off until the host picks you."}
      </p>

      {error ? (
        <p role="alert" className="max-w-xs rounded-2xl bg-[#f5313b]/15 px-4 py-3 text-center text-sm text-[#ffb3b7]">
          {error}
        </p>
      ) : null}

      <div className="flex w-full max-w-xs flex-col gap-2">
        <button
          type="button"
          data-testid="enter-room"
          disabled={joining}
          onClick={() => void join()}
          className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-primary text-[16px] font-bold text-white disabled:opacity-60"
        >
          {joining ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : role === "viewer" ? <Eye className="h-5 w-5" aria-hidden /> : null}
          {role === "viewer" ? "Watch live" : "Enter the room"}
        </button>
        {error ? (
          <button type="button" onClick={onFailed} className="min-h-12 rounded-2xl bg-white/[0.06] font-semibold text-white/85">
            Carry on without video
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CameraOff_({ name }: { name: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <RoomAvatar name={name} image={null} speaking={false} className="h-24 w-24 text-3xl ring-1 ring-white/10" />
    </div>
  );
}

function Joined({ id, onJoined, onSignal }: { id: string; onJoined: (result: JoinResult) => void; onSignal: (signal: RoomSignal) => void }) {
  const call = useCall() ?? null;
  const store = useRoomStore();
  const myId = useRoom((s) => s.me.userId);
  const refetch = useRoomSync({ id, store, call, onSignal });
  const bus = useMemo<ReactionBus>(() => new EventTarget(), []);
  const { useRemoteParticipants } = useCallStateHooks();
  const remote = useRemoteParticipants();

  useAutoMic(call);

  // The server closed the call (the quiz ended): catch up at once.
  useEffect(() => {
    if (!call) return;
    return call.on("call.ended", () => void refetch());
  }, [call, refetch]);

  const chat = useCallback(
    (variant: "panel" | "overlay", notify: (message: string) => void) => <QuizChat id={id} variant={variant} onError={notify} />,
    [id],
  );

  return (
    <>
      <ParticipantsAudio participants={remote} />
      <RoomShell
        id={id}
        refetch={refetch}
        onJoined={onJoined}
        stage={<Stage />}
        chat={chat}
        react={<RailExtras bus={bus} />}
        overlays={<ReactionsOverlay bus={bus} selfId={String(myId)} />}
        viewers={<ViewerCount />}
        check={<SelfCheck />}
      />
    </>
  );
}


/**
 * Contestants' mics follow the game: on while they're answering, off
 * otherwise. Someone who moved to another device stops publishing here.
 */
function useAutoMic(call: Call | null) {
  const store = useRoomStore();
  useEffect(() => {
    if (!call) return;
    let last: string | null = null;
    const sync = () => {
      const s = store.get();
      const role = s.me.role;
      const answering = s.round?.status === "answering" && s.round.answererId === s.me.userId;
      const want = role === "viewer" ? "off-all" : role === "contestant" ? (answering ? "on" : "off") : "free";
      if (want === last) return;
      last = want;
      if (want === "on") call.microphone.enable().catch(() => {});
      if (want === "off") call.microphone.disable().catch(() => {});
      if (want === "off-all") {
        call.microphone.disable().catch(() => {});
        call.camera.disable().catch(() => {});
      }
    };
    sync();
    return store.subscribe(sync);
  }, [call, store]);
}

/** Reactions, and camera and mic switches for everyone who plays (viewers only watch). */
const RailExtras = memo(function RailExtras({ bus }: { bus: ReactionBus }) {
  const call = useCall();
  const role = useRoom((s) => s.me.role);
  const send = useSendReaction(bus);
  const [open, setOpen] = useState(false);
  const { useCameraState, useMicrophoneState } = useCallStateHooks();
  const { isEnabled: camOn } = useCameraState();
  const { isEnabled: micOn } = useMicrophoneState();

  return (
    <>
      <div className="relative">
        <RoundButton label="React" onClick={() => setOpen((v) => !v)} pressed={open}>
          <SmilePlus className="h-6 w-6" aria-hidden />
        </RoundButton>
        {open ? (
          <div className="absolute right-14 top-1/2 -translate-y-1/2">
            <ReactionBar open onReact={send} onClose={() => setOpen(false)} />
          </div>
        ) : null}
      </div>
      {role !== "viewer" ? (
        <RoundButton label={camOn ? "Turn camera off" : "Turn camera on"} onClick={() => void call?.camera.toggle().catch(() => {})} pressed={!camOn}>
          {camOn ? <Camera className="h-6 w-6" aria-hidden /> : <CameraOff className="h-6 w-6" aria-hidden />}
        </RoundButton>
      ) : null}
      {/* Everyone who plays can mute and unmute. Contestants' mics still turn on by themselves when picked to answer. */}
      {role !== "viewer" ? (
        <RoundButton label={micOn ? "Mute your mic" : "Unmute your mic"} onClick={() => void call?.microphone.toggle().catch(() => {})} pressed={!micOn}>
          {micOn ? <Mic className="h-6 w-6" aria-hidden /> : <MicOff className="h-6 w-6" aria-hidden />}
        </RoundButton>
      ) : null}
    </>
  );
});

function RoundButton({ label, onClick, pressed, children }: { label: string; onClick: () => void; pressed?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={() => {
        tap();
        onClick();
      }}
      className={`flex h-12 w-12 touch-manipulation items-center justify-center rounded-full text-white backdrop-blur transition active:scale-95 motion-reduce:transform-none ${
        pressed ? "bg-white/25" : "bg-black/45 hover:bg-black/60"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * The eye in the top bar, fed by the call: each person once (two tabs or a
 * reconnect count once), only people really connected. New arrivals show as
 * "joined" in the chat, and the host hears a soft blip (at most every 2s).
 */
const ViewerCount = memo(function ViewerCount() {
  const { useParticipants } = useCallStateHooks();
  const participants = useParticipants();
  const myId = useRoom((s) => s.me.userId);
  const runner = useRoom((s) => s.me.role === "host" || s.me.role === "cohost");
  const hostId = useRoom((s) => s.host.id);
  const cohostIds = useRoom((s) => s.cohosts.map((c) => c.userId).join(","));
  const ids = participants.map((p) => `${p.userId}:${p.name ?? ""}:${p.image ?? ""}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed only when who is here changes, not on every speaking/track update
  const people = useMemo(() => uniquePeople(participants), [ids]);
  const seen = useRef<Set<number> | null>(null);
  const lastBlip = useRef(0);

  useEffect(() => {
    // The first list is who was already here: not "joined".
    if (!seen.current) {
      seen.current = new Set(people.map((p) => p.userId));
      return;
    }
    for (const p of people) {
      if (seen.current.has(p.userId)) continue;
      seen.current.add(p.userId);
      if (p.userId === myId) continue;
      pushFeed({ kind: "join", userId: p.userId, name: p.name });
      if (runner && Date.now() - lastBlip.current > 2000) {
        lastBlip.current = Date.now();
        playJoin();
      }
    }
  }, [people, myId, runner]);

  // Who could play: everyone here but the host and co-hosts.
  useEffect(() => {
    const runners = new Set([hostId, ...cohostIds.split(",").filter(Boolean).map(Number)]);
    setOthersHere(people.filter((p) => !runners.has(p.userId)).length);
  }, [people, hostId, cohostIds]);
  useEffect(() => () => setOthersHere(null), []);

  return <WatchingButton people={people} />;
});

/** In the lobby: your own camera, so you know you look right before it starts. */
function SelfCheck() {
  const { useLocalParticipant } = useCallStateHooks();
  const me = useLocalParticipant();
  const role = useRoom((s) => s.me.role);
  if (!me || role === "viewer") return null;
  return (
    <div className="relative mx-auto aspect-[3/4] w-40 overflow-hidden rounded-3xl bg-[#151b2a] ring-1 ring-white/10">
      <ParticipantView
        participant={me}
        trackType="videoTrack"
        mirror
        ParticipantViewUI={null}
        className="!h-full !w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
      />
      <span className="absolute inset-x-2 bottom-2 rounded-full bg-black/60 py-1 text-center text-xs font-semibold">You</span>
    </div>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#0b0f1a] text-white/70" role="status">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> {text}
    </div>
  );
}
