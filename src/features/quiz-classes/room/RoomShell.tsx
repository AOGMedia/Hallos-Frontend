"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Circle, DoorOpen, Gift, Maximize2, Share2, Square, Trophy, X } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { tap } from "../lib/haptics";
import { roomApi, type JoinResult, type RecordMode } from "./api";
import { useAction, useHeartbeat, useToasts } from "./engine";
import { isRunner } from "./model";
import { useRoom, useRoomStore } from "./store";
import { Celebration } from "./components/Celebration";
import { RoomCues } from "./components/RoomCues";
import { RoomPoster } from "./components/RoomPoster";
import { GiftSheet, QuizGiftOverlay } from "./components/Gifts";
import { GiftPlayersSheet } from "./components/GiftPlayers";
import { Leaderboard } from "./components/Leaderboard";
import { Lobby } from "./components/Lobby";
import { PlayBar } from "./components/PlayBar";
import { QuestionCard } from "./components/QuestionCard";
import { FloatingCard } from "./components/FloatingCard";
import { RecordSheet } from "./components/RecordSheet";
import { ArenaActions, ArenaCard, ArenaHeading, dangerButton, mainButton, quietButton } from "./components/ArenaSheet";
import { RunSheet, type RunActions } from "./components/RunSheet";
import { PausedBanner, Toasts, TopBar } from "./components/TopBar";

const DESKTOP = "(min-width: 1024px)";
const subscribeDesktop = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** One layout at a time, so nothing mounts twice (chat, the run sheet). */
export function useIsDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);
}

export interface RoomShellProps {
  id: string;
  /** Fetches the full state now (after an action when there are no events). */
  refetch: () => Promise<void> | void;
  /** The host after going live: the entry swaps in the new credentials. */
  onJoined: (result: JoinResult) => void;
  /** The video stage. Without video, a calm card stands in. */
  stage?: ReactNode;
  /** Chat, given the space it has: a docked panel or an overlay on the video. */
  chat?: (variant: "panel" | "overlay", notify: (message: string) => void) => ReactNode;
  /** Reactions button for the side rail. */
  react?: ReactNode;
  /** Floating reactions and other overlays on the stage. */
  overlays?: ReactNode;
  viewers?: ReactNode;
  /** Camera and mic check in the lobby. */
  check?: ReactNode;
}

/**
 * The room's layout and actions. Phones: video full screen with the question,
 * chat and the big button over it, and the run sheet as a bottom sheet.
 * Desktop: chat on the left, the stage in the middle, the run sheet (or the
 * leaderboard) on the right. No video SDK in here: video comes in as slots.
 */
export function RoomShell({ id, refetch, onJoined, stage, chat, react, overlays, viewers, check }: RoomShellProps) {
  const router = useRouter();
  const store = useRoomStore();
  const status = useRoom((s) => s.status);
  const role = useRoom((s) => s.me.role);
  const myId = useRoom((s) => s.me.userId);
  const hostName = useRoom((s) => s.host.name);
  const runner = useRoom(isRunner);
  const desktop = useIsDesktop();
  const { toasts, show } = useToasts();
  const [giftsOpen, setGiftsOpen] = useState(false);
  const [giftPlayersOpen, setGiftPlayersOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [boardBig, setBoardBig] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const recordingOn = useRoom((s) => Boolean(s.recording?.on));
  const recordMode = useRoom((s) => s.recording?.mode ?? "off");
  const liveAt = useRoom((s) => s.liveAt);

  useHeartbeat(id, runner && (status === "live" || status === "open"));

  const onError = useCallback((message: string) => show(message, "error"), [show]);
  const after = useCallback(() => void refetch(), [refetch]);
  const opts = useMemo(() => ({ onError, after }), [onError, after]);

  const [hand, handBusy] = useAction(useCallback((up: boolean) => roomApi.hand(id, up, store.seat()), [id, store]), opts);
  const [answer, answering] = useAction(
    useCallback((roundId: string, option: number) => roomApi.answer(id, roundId, option, store.seat()), [id, store]),
    opts,
  );
  const [run, running] = useAction(useCallback((task: () => Promise<unknown>) => task(), []), opts);
  const [goLive, goingLive] = useAction(
    useCallback(() => roomApi.goLive(id), [id]),
    useMemo(
      () => ({
        onError,
        after: (result: JoinResult) => {
          if (result.warning) show(result.warning);
          onJoined(result);
        },
      }),
      [onError, onJoined, show],
    ),
  );

  const actions: RunActions = useMemo(
    () => ({
      push: () => void run(() => roomApi.push(id)),
      pick: (userId) => void run(() => roomApi.pick(id, userId)),
      skip: () => void run(() => roomApi.skip(id)),
      pause: () => void run(() => roomApi.pause(id)),
      resume: () => void run(() => roomApi.resume(id)),
      openToAll: () => void run(() => roomApi.openToAll(id)),
      end: () => setConfirmEnd(true),
      muteAll: () => void run(() => roomApi.moderate(id, { action: "mute_all" }).then(() => show("Everyone's mic is off", "success"))),
      refresh: () => void refetch(),
    }),
    [id, run, show, refetch],
  );

  const [record, recording] = useAction(
    useCallback((body: { action: "start" | "stop" } | { action: "mode"; mode: RecordMode }) => roomApi.record(id, body), [id]),
    opts,
  );
  const recordActions = useMemo(
    () => ({
      onMode: (mode: RecordMode) => void record({ action: "mode", mode }),
      onStart: () => void record({ action: "start" }),
      onStop: () => void record({ action: "stop" }),
    }),
    [record],
  );

  // "Record the whole quiz": once live and connected, start it if the server couldn't
  // (it needs someone in the call). A few quiet tries, then the host can press Start.
  const autoTries = useRef<{ liveAt: string | null; count: number }>({ liveAt: null, count: 0 });
  useEffect(() => {
    if (role !== "host" || !stage || status !== "live" || recordMode !== "full" || recordingOn) return;
    if (autoTries.current.liveAt !== liveAt) autoTries.current = { liveAt, count: 0 };
    if (autoTries.current.count >= 3) return;
    const timer = setTimeout(() => {
      autoTries.current.count += 1;
      roomApi.record(id, { action: "start" }).then(() => void refetch(), () => {});
    }, autoTries.current.count === 0 ? 2500 : 10_000);
    return () => clearTimeout(timer);
  }, [role, stage, status, recordMode, recordingOn, liveAt, id, refetch]);

  const onPass = useCallback(() => {
    if (store.get().me.hand === "up") void hand(false);
  }, [store, hand]);

  const leave = useCallback(() => router.push(`/quiz-classes/${id}`), [router, id]);
  const askLeave = useCallback(() => {
    tap();
    setLeaving(true);
  }, []);
  const share = useCallback(async () => {
    tap();
    const url = `${window.location.origin}/quiz-classes/${id}`;
    const title = store.get().title;
    if (navigator.share) await navigator.share({ title, url }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(url).catch(() => {});
      show("Link copied", "success");
    }
  }, [id, store, show]);

  // Moments worth a word: going live while you watch.
  useEffect(
    () =>
      store.onEvent((event) => {
        if (event.type === "live") show("We're live!", "success");
      }),
    [store, show],
  );

  const endDialog = (
    <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} title="End the quiz?" icon={<Square className="h-4 w-4 text-[#ff7a80]" aria-hidden />}>
      <div className="space-y-4 px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        <p className="text-[15px] text-white/75">Everyone sees the results straight away. Rewards are paid from the final standings.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setConfirmEnd(false)} className="min-h-12 rounded-2xl bg-white/10 font-semibold hover:bg-white/15">
            Keep going
          </button>
          <button
            type="button"
            data-testid="confirm-end"
            disabled={running}
            onClick={() => {
              setConfirmEnd(false);
              void run(() => roomApi.end(id));
            }}
            className="min-h-12 rounded-2xl bg-[#f5313b] font-semibold text-white hover:bg-[#f5313b]/90 disabled:opacity-50"
          >
            End quiz
          </button>
        </div>
      </div>
    </Sheet>
  );

  const leaveDialog = (
    <Sheet open={leaving} onClose={() => setLeaving(false)} title="Leave the room" icon={<DoorOpen className="h-4 w-4 text-[#3ee8ff]" aria-hidden />}>
      <div className="px-3 pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="leave-sheet">
        <ArenaCard>
          <ArenaHeading
            tag={status === "live" ? "Quiz is live" : "Before the start"}
            title="Leave"
            accent="the room?"
            note={
              status !== "live"
                ? role === "host"
                  ? "Nobody can play until you go live. Come back before the start time."
                  : "The quiz hasn't started. Come back before it does to play."
                : role === "host"
                  ? "Leaving doesn't end the quiz. If you're away for a while it pauses for everyone until you're back."
                  : role === "cohost"
                    ? "The quiz carries on with the host. You can come back while it's live."
                    : role === "contestant"
                      ? "You can come back while it's live. Your score stays, but questions while you're away are missed."
                      : "You can come back any time while it's live."
            }
          />
          <ArenaActions>
            <button type="button" autoFocus onClick={() => setLeaving(false)} className={mainButton}>
              Stay
            </button>
            <button type="button" data-testid="confirm-leave" onClick={leave} className={role === "host" && status === "live" ? dangerButton : quietButton}>
              Leave
            </button>
          </ArenaActions>
        </ArenaCard>
      </div>
    </Sheet>
  );

  const recordSheet = role === "host" ? <RecordSheet open={recordOpen} onClose={() => setRecordOpen(false)} busy={recording} {...recordActions} /> : null;

  // Before the quiz: the lobby page (scrolls; the camera check sits inside it).
  if (status !== "live") {
    return (
      <div className="min-h-[100dvh] bg-[#0b0f1a]">
        <div className="sticky top-0 z-20 bg-[#0b0f1a]/85 pb-2 backdrop-blur">
          <TopBar onLeave={askLeave} viewers={viewers} />
          <div className="mt-2">
            <Toasts toasts={toasts} />
          </div>
        </div>
        {role === "host" && status === "open" ? (
          <div className="mx-auto mt-3 flex max-w-xl justify-center px-4">
            <button
              type="button"
              data-testid="lobby-record"
              onClick={() => {
                tap();
                setRecordOpen(true);
              }}
              className="flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-4 text-sm font-semibold text-white hover:bg-white/[0.1]"
            >
              <Circle className="h-3.5 w-3.5 fill-[#f5313b] text-[#f5313b]" aria-hidden />
              {recordMode === "full" ? "Recording: the whole quiz" : recordMode === "manual" ? "Recording: parts I choose" : "Record this quiz"}
            </button>
          </div>
        ) : null}
        <Lobby onGoLive={() => void goLive()} goLiveBusy={goingLive} canGoLive={role === "host"} check={check} />
        {leaveDialog}
        {recordSheet}
      </div>
    );
  }

  const rail = (
    <div className="pointer-events-auto flex flex-col items-center gap-3">
      {role !== "host" ? (
        <RailButton label="Send a gift" onClick={() => setGiftsOpen(true)} testId="gift-button">
          <Gift className="h-6 w-6" aria-hidden />
        </RailButton>
      ) : status === "live" ? (
        <RailButton label="Gift players" onClick={() => setGiftPlayersOpen(true)} testId="gift-players-button">
          <Gift className="h-6 w-6" aria-hidden />
        </RailButton>
      ) : null}
      {react}
      {role === "host" && desktop ? (
        <RailButton label={recordingOn ? "Recording. Open the controls" : "Record"} onClick={() => setRecordOpen(true)} testId="record-button">
          <span className="relative flex h-6 w-6 items-center justify-center">
            <span className={`h-4 w-4 rounded-full ${recordingOn ? "bg-[#f5313b] motion-safe:animate-pulse" : "border-2 border-white"}`} aria-hidden />
          </span>
        </RailButton>
      ) : null}
      {!desktop ? (
        <RailButton label="Leaderboard" onClick={() => setBoardOpen(true)} testId="board-button">
          <Trophy className="h-6 w-6" aria-hidden />
        </RailButton>
      ) : null}
      <RailButton label="Share" onClick={() => void share()}>
        <Share2 className="h-6 w-6" aria-hidden />
      </RailButton>
    </div>
  );

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-[#0b0f1a] text-white" data-testid="quiz-room">
      {desktop && chat ? <aside className="flex w-[320px] shrink-0 flex-col border-r border-white/[0.06]">{chat("panel", onError)}</aside> : null}

      <main className="relative min-w-0 flex-1">
        <div className="absolute inset-0">{stage ?? <NoVideoStage />}</div>
        {overlays}
        <Celebration />
        <RoomCues />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2">
          <TopBar onLeave={askLeave} viewers={viewers} />
          <PausedBanner />
          <Toasts toasts={toasts} />
        </div>

        {/* Phones: just under the top bar, clear of the question card. Desktop: centred. */}
        <div className="absolute right-3 top-[calc(max(env(safe-area-inset-top),10px)+72px)] z-20 lg:top-1/2 lg:-translate-y-1/2">{rail}</div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2">
          {/* Hosts on phones read the question (with its answer) in the run sheet. */}
          {!(runner && !desktop) ? (
            <FloatingCard>
              <QuestionCard onAnswer={answer} answering={answering} onPass={onPass} />
            </FloatingCard>
          ) : null}
          {/* The gap on the right stays tappable: the side buttons sit there. */}
          {!desktop && chat ? (
            <div className="pr-16">
              <div className="pointer-events-auto">{chat("overlay", onError)}</div>
            </div>
          ) : null}
          {role === "contestant" ? (
            <div className="pointer-events-auto mx-auto w-full max-w-md px-3 pb-[max(env(safe-area-inset-bottom),12px)]">
              <PlayBar onHand={(up) => void hand(up)} busy={handBusy} />
            </div>
          ) : null}
          {runner && !desktop ? (
            <RunSheet actions={actions} busy={running} variant="sheet" onRecord={role === "host" ? () => setRecordOpen(true) : undefined} recordingOn={recordingOn} />
          ) : null}
          {!runner && role !== "contestant" ? <div className="h-[max(env(safe-area-inset-bottom),12px)]" /> : null}
        </div>
        {/* Gifts play over everything on the stage, the question card included. */}
        <QuizGiftOverlay myId={myId} />
      </main>

      {desktop ? (
        <aside className="flex w-[360px] shrink-0 flex-col gap-3 overflow-hidden p-3">
          {runner ? (
            <div className="min-h-0 flex-1">
              <RunSheet actions={actions} busy={running} variant="panel" />
            </div>
          ) : null}
          <section
            aria-labelledby="room-board"
            className={`flex min-h-0 flex-col rounded-[28px] border border-white/[0.07] bg-[#121726] p-4 ${runner ? "max-h-[38%] shrink-0" : "flex-1"}`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="room-board" className="flex items-center gap-2 text-[17px] font-semibold text-white">
                <Trophy className="h-4 w-4 text-[#ffb020]" aria-hidden /> Leaderboard
              </h2>
              <button
                type="button"
                onClick={() => {
                  tap();
                  setBoardBig(true);
                }}
                aria-label="Expand the leaderboard"
                data-testid="board-expand"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-white/75 transition hover:bg-white/[0.12] hover:text-white"
              >
                <Maximize2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <Leaderboard id={id} compact={runner} />
            </div>
          </section>
        </aside>
      ) : null}

      <GiftSheet id={id} open={giftsOpen} onClose={() => setGiftsOpen(false)} hostName={hostName} />
      {role === "host" ? <GiftPlayersSheet id={id} open={giftPlayersOpen} onClose={() => setGiftPlayersOpen(false)} /> : null}
      <Sheet open={boardOpen} onClose={() => setBoardOpen(false)} title="Leaderboard" icon={<Trophy className="h-4 w-4 text-[#ffb020]" aria-hidden />} mobileHeight="max-h-[92dvh]">
        <div className="px-3 pb-[max(env(safe-area-inset-bottom),16px)]">{boardOpen ? <Leaderboard id={id} /> : null}</div>
      </Sheet>
      {boardBig ? <BigBoard id={id} onClose={() => setBoardBig(false)} /> : null}
      {endDialog}
      {leaveDialog}
      {recordSheet}
    </div>
  );
}

/** The leaderboard at full size, over the room (desktop). Escape or the backdrop closes it. */
function BigBoard({ id, onClose }: { id: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="big-board"
        data-testid="big-board"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88dvh] w-full max-w-4xl flex-col rounded-[28px] border border-white/[0.08] bg-[#0b1020] p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="big-board" className="flex items-center gap-2 text-xl font-bold text-white">
            <Trophy className="h-5 w-5 text-[#ffb020]" aria-hidden /> Leaderboard
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            autoFocus
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/[0.12]"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <Leaderboard id={id} />
        </div>
      </section>
    </div>
  );
}

function RailButton({ label, onClick, children, testId }: { label: string; onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testId}
      onClick={() => {
        tap();
        onClick();
      }}
      className="flex h-12 w-12 touch-manipulation items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/60 active:scale-95 motion-reduce:transform-none"
    >
      {children}
    </button>
  );
}

/** When the video can't be shown: the host's name on a calm stage. */
function NoVideoStage() {
  const host = useRoom((s) => s.host);
  return (
    <RoomPoster>
      <div className="max-w-xs rounded-2xl bg-black/50 px-4 py-3">
        <p className="text-base font-semibold">{host.name} is hosting</p>
        <p className="mt-1 text-sm text-white/65">Video isn&apos;t showing on this device. The quiz still works here.</p>
      </div>
    </RoomPoster>
  );
}
