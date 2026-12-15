"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { QuizApiError } from "../api";
import { EmptyScene } from "../components/EmptyScene";
import { roomApi, type JoinResult, type VideoCredentials } from "./api";
import { useRoomSync } from "./engine";
import { createRoomStore, RoomStoreContext, useRoom, useRoomStore, type RoomStore, type RoomSignal } from "./store";
import { Results } from "./components/Results";
import { RoomShell } from "./RoomShell";

// The video SDK is large: it loads only once there's a call to join.
const VideoRoom = dynamic(() => import("./video/VideoRoom").then((m) => m.VideoRoom), {
  ssr: false,
  loading: () => <Joining text="Connecting video…" />,
});

type Problem = { title: string; text: string; kind: "not-found" | "offline" };

/**
 * Opens the room: joins, keeps one store for the visit, and shows the right
 * screen for where the quiz is (lobby, live, results). The video SDK only
 * loads when the room has a call.
 */
export function QuizRoomEntry({ id }: { id: string }) {
  const [store, setStore] = useState<RoomStore | null>(null);
  const [video, setVideo] = useState<VideoCredentials | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [removed, setRemoved] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const storeRef = useRef<RoomStore | null>(null);

  const applyJoin = useCallback((result: JoinResult) => {
    const seat = result.seat ?? null;
    const seatId = result.seatId ?? null;
    if (!storeRef.current) {
      storeRef.current = createRoomStore(result.state, { seat, seatId });
      setStore(storeRef.current);
    } else {
      storeRef.current.setSeat(seat ?? storeRef.current.seat(), seatId ?? storeRef.current.seatId());
      storeRef.current.set(result.state);
    }
    // The same call for the same person keeps its connection: a fresh token
    // (going live answers with one) mustn't drop the host back to the camera check.
    const fresh = result.video;
    if (fresh) setVideo((now) => (now && now.callId === fresh.callId && now.userId === fresh.userId && now.apiKey === fresh.apiKey ? now : fresh));
  }, []);

  const join = useCallback(async () => {
    setProblem(null);
    try {
      applyJoin(await roomApi.join(id));
    } catch (error) {
      const status = error instanceof QuizApiError ? error.status : null;
      if (status === 404) setProblem({ kind: "not-found", title: "This quiz isn't here", text: "It may have been moved or taken down." });
      else if (status === 403) setRemoved(true);
      else if (status && status < 500)
        setProblem({ kind: "not-found", title: "You can't join this one", text: error instanceof Error ? error.message : "This quiz isn't open to you." });
      else setProblem({ kind: "offline", title: "We couldn't reach the room", text: "Check your connection and try again." });
    }
  }, [id, applyJoin]);

  useEffect(() => {
    void join();
  }, [join]);

  // Asking again in the background (for the call's credentials): a miss here
  // leaves the room as it is.
  const rejoin = useCallback(async () => {
    try {
      applyJoin(await roomApi.join(id));
    } catch {
      // Polling carries on; the next try may work.
    }
  }, [id, applyJoin]);

  const onRemoved = useCallback(() => setRemoved(true), []);
  const onVideoFailed = useCallback(() => setVideoFailed(true), []);

  if (removed) {
    return (
      <Page>
        <EmptyScene
          kind="not-found"
          layout="page"
          heading="h1"
          title="You're out of this room"
          text="The host removed you from this quiz."
          action={<BackLink id={id} />}
        />
      </Page>
    );
  }
  if (problem) {
    return (
      <Page>
        <EmptyScene
          kind={problem.kind}
          layout="page"
          heading="h1"
          title={problem.title}
          text={problem.text}
          action={
            problem.kind === "offline" ? (
              <button type="button" onClick={() => void join()} className="min-h-12 rounded-2xl bg-primary px-6 font-semibold text-white">
                Try again
              </button>
            ) : (
              <BackLink id={id} />
            )
          }
        />
      </Page>
    );
  }
  if (!store) return <Joining text="Joining the room…" />;

  return (
    <RoomStoreContext.Provider value={store}>
      <Stages
        id={id}
        video={videoFailed ? null : video}
        onJoined={applyJoin}
        rejoin={rejoin}
        onRemoved={onRemoved}
        onVideoFailed={onVideoFailed}
      />
    </RoomStoreContext.Provider>
  );
}

function Stages({
  id,
  video,
  onJoined,
  rejoin,
  onRemoved,
  onVideoFailed,
}: {
  id: string;
  video: VideoCredentials | null;
  onJoined: (result: JoinResult) => void;
  rejoin: () => Promise<void>;
  onRemoved: () => void;
  onVideoFailed: () => void;
}) {
  const status = useRoom((s) => s.status);
  const myId = useRoom((s) => s.me.userId);
  const isHost = useRoom((s) => s.me.role === "host");
  const [notice, setNotice] = useState<string | null>(null);

  const onSignal = useCallback(
    (signal: RoomSignal) => {
      if (signal === "removed") onRemoved();
      else setNotice("You're playing on another device now. This one just watches.");
    },
    [onRemoved],
  );

  // No call yet (the lobby before the window opens, or video was off when we
  // joined): ask again once it goes live, and now and then in the lobby.
  useEffect(() => {
    if (video) return;
    if (status === "live") {
      void rejoin();
      return;
    }
    if (status !== "open") return;
    const timer = setInterval(() => void rejoin(), 60_000);
    return () => clearInterval(timer);
  }, [video, status, rejoin]);

  if (status === "ended") {
    return (
      <Page>
        <Results id={id} myId={myId} isHost={isHost} />
      </Page>
    );
  }
  if (status === "cancelled") {
    return (
      <Page>
        <EmptyScene
          kind="no-contestants"
          layout="page"
          heading="h1"
          title="This quiz was cancelled"
          text="Anything you paid to join goes back to where it came from."
          action={<BackLink id={id} />}
        />
      </Page>
    );
  }

  return (
    <>
      {video ? (
        <VideoRoom id={id} credentials={video} onJoined={onJoined} onSignal={onSignal} onFailed={onVideoFailed} />
      ) : (
        <PollingRoom id={id} onJoined={onJoined} onSignal={onSignal} />
      )}
      {notice ? (
        <div role="status" className="fixed inset-x-3 top-20 z-50 mx-auto max-w-sm rounded-2xl bg-[#1d2436] px-4 py-3 text-center text-sm text-white shadow-lg">
          {notice}
          <button type="button" onClick={() => setNotice(null)} className="ml-2 font-semibold text-primary">
            OK
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The room without video: the quiz still plays, kept fresh by polling. */
function PollingRoom({ id, onJoined, onSignal }: { id: string; onJoined: (result: JoinResult) => void; onSignal: (signal: RoomSignal) => void }) {
  const store = useRoomStore();
  const refetch = useRoomSync({ id, store, call: null, onSignal });
  return <RoomShell id={id} refetch={refetch} onJoined={onJoined} />;
}


function Page({ children }: { children: React.ReactNode }) {
  return <div className="min-h-[100dvh] bg-[#0b0f1a] text-white">{children}</div>;
}

function Joining({ text }: { text: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#0b0f1a] text-white/70" role="status">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> {text}
    </div>
  );
}

function BackLink({ id }: { id: string }) {
  return (
    <Link href={`/quiz-classes/${id}`} className="inline-flex min-h-12 items-center rounded-2xl bg-primary px-6 font-semibold text-white">
      Back to the quiz
    </Link>
  );
}
