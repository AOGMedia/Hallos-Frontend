"use client";

import { memo, useEffect, useState } from "react";
import { Circle, Film, Loader2, Lock, Mic, Square, Video } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { tap } from "../../lib/haptics";
import type { RecordMode, RecordingState } from "../api";
import { useRoom, useRoomStore } from "../store";
import { ArenaCard, ArenaFact, ArenaHeading, CYAN, dangerButton, mainButton } from "./ArenaSheet";

const OFF: RecordingState = { mode: "off", on: false, since: null };

/**
 * The host's Record controls: what to record (the whole quiz, or only the
 * parts they start), a preview of what the video looks like, and Start/Stop.
 * Files are kept only when the host saves them after the quiz.
 */
export const RecordSheet = memo(function RecordSheet({
  open,
  onClose,
  busy,
  onMode,
  onStart,
  onStop,
}: {
  open: boolean;
  onClose: () => void;
  busy: boolean;
  onMode: (mode: RecordMode) => void;
  onStart: () => void;
  onStop: () => void;
}) {
  const rec = useRoom((s) => s.recording ?? OFF);
  const live = useRoom((s) => s.status === "live");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Record"
      icon={<Circle className="h-4 w-4 fill-[#f5313b] text-[#f5313b]" aria-hidden />}
      mobileHeight="max-h-[92dvh]"
    >
      <div className="px-3 pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="record-sheet">
        <ArenaCard>
          <ArenaHeading
            tag={rec.on ? "Recording now" : rec.mode === "off" ? "Not recording" : rec.mode === "full" ? "Whole quiz" : "Your choice"}
            title="Record"
            accent="the quiz"
            note="Keep a video of tonight. You watch each part afterwards and choose what to save."
          />

          <RecordingPreview on={rec.on} />

          <fieldset className="mt-4 space-y-2">
            <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">What to record</legend>
            <ModeCard
              checked={rec.mode === "full"}
              disabled={busy}
              onPick={() => onMode("full")}
              title="The whole quiz"
              text={live ? "Starts now and stops when the quiz ends." : "Starts when you go live and stops when the quiz ends."}
              testId="record-mode-full"
            />
            <ModeCard
              checked={rec.mode === "manual"}
              disabled={busy}
              onPick={() => onMode("manual")}
              title="Only the parts I choose"
              text="Start and stop whenever you like. Each part becomes its own video."
              testId="record-mode-manual"
            />
          </fieldset>

          {live && rec.mode !== "off" ? (
            <div className="mt-4">
              {rec.on ? (
                <button type="button" data-testid="record-stop" disabled={busy} onClick={onStop} className={`w-full ${dangerButton}`}>
                  {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Square className="h-4 w-4 fill-current" aria-hidden />}
                  Stop recording
                  <Elapsed since={rec.since} />
                </button>
              ) : (
                <button type="button" data-testid="record-start" disabled={busy} onClick={onStart} className={`w-full ${mainButton}`}>
                  {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Circle className="h-4 w-4 fill-[#f5313b] text-[#f5313b]" aria-hidden />}
                  Start recording
                </button>
              )}
            </div>
          ) : null}
          {!live && rec.mode !== "off" ? (
            <p className="mt-3 rounded-2xl bg-white/[0.05] px-3 py-2.5 text-center text-[13px] text-white/70">
              {rec.mode === "full" ? "Set. Recording starts the moment you go live." : "Set. A Start button shows once you're live."}
            </p>
          ) : null}

          <div className="mt-4 space-y-2">
            <ArenaFact icon={<Lock className="h-4 w-4" aria-hidden />} title="Private until you share it" text="Saved videos are only yours. You can show one on the quiz page later." />
            <ArenaFact icon={<Film className="h-4 w-4" aria-hidden />} title="Preview, then save" text="When the quiz ends, play each part and keep it or throw it away." />
          </div>

          {rec.mode !== "off" ? (
            <button
              type="button"
              data-testid="record-off"
              disabled={busy}
              onClick={() => onMode("off")}
              className="mx-auto mt-3 block min-h-10 px-3 text-sm font-semibold text-white/55 hover:text-white disabled:opacity-50"
            >
              Don&apos;t record
            </button>
          ) : null}
        </ArenaCard>
      </div>
    </Sheet>
  );
});

/**
 * What the video looks like: GetStream records the call, so it shows the
 * cameras (the person speaking in focus) with everyone's voices. The question
 * card on screen is part of the website, not the video, and the preview says so.
 */
function RecordingPreview({ on }: { on: boolean }) {
  const hostName = useRoom((s) => s.host.name);
  return (
    <figure data-testid="record-preview">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-[#05091c]">
        {/* The main speaker fills the frame; others in a strip, like the recorded video. */}
        <div className="absolute inset-0 flex items-center justify-center">
          <svg viewBox="0 0 160 90" className="h-full w-full" aria-hidden>
            <rect width="160" height="90" fill="#0d1636" />
            <circle cx="80" cy="38" r="14" fill="#2a3a7a" />
            <path d="M52 90 C56 62 104 62 108 90 Z" fill="#2a3a7a" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect x={12 + i * 36} y={70} width="30" height="16" rx="3" fill="#16224d" stroke="rgba(62,232,255,0.25)" strokeWidth="0.6" />
                <circle cx={27 + i * 36} cy={76} r="3.2" fill="#2a3a7a" />
              </g>
            ))}
          </svg>
        </div>
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          <span className={`h-1.5 w-1.5 rounded-full bg-[#f5313b] ${on ? "motion-safe:animate-pulse" : ""}`} aria-hidden /> Rec
        </span>
        <span className="absolute bottom-[30%] left-1/2 -translate-x-1/2 truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/85">
          {hostName}
        </span>
      </div>
      <figcaption className="mt-2 grid grid-cols-2 gap-2 text-[12px] text-white/65">
        <span className="flex items-center gap-1.5">
          <Video className="h-3.5 w-3.5 shrink-0" style={{ color: CYAN }} aria-hidden /> Cameras, speaker in focus
        </span>
        <span className="flex items-center gap-1.5">
          <Mic className="h-3.5 w-3.5 shrink-0" style={{ color: CYAN }} aria-hidden /> Everyone&apos;s voices
        </span>
        <span className="col-span-2 text-white/50">The question card on screen isn&apos;t in the video.</span>
      </figcaption>
    </figure>
  );
}

function ModeCard({ checked, disabled, onPick, title, text, testId }: { checked: boolean; disabled: boolean; onPick: () => void; title: string; text: string; testId: string }) {
  return (
    <label
      data-testid={testId}
      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
        checked ? "border-[#3ee8ff]/60 bg-[#3ee8ff]/[0.08]" : "border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]"
      } ${disabled ? "pointer-events-none opacity-60" : ""}`}
    >
      <input
        type="radio"
        name="record-mode"
        checked={checked}
        disabled={disabled}
        onChange={() => {
          tap();
          onPick();
        }}
        className="sr-only"
      />
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? "border-[#3ee8ff]" : "border-white/30"}`} aria-hidden>
        {checked ? <span className="h-2.5 w-2.5 rounded-full bg-[#3ee8ff]" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-bold">{title}</span>
        <span className="block text-[13px] leading-snug text-white/60">{text}</span>
      </span>
    </label>
  );
}

/** "3:12" since recording started, on the Stop button. */
function Elapsed({ since }: { since: string | null }) {
  const store = useRoomStore();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const start = since ? Date.parse(since) : NaN;
  if (!Number.isFinite(start)) return null;
  const s = Math.max(0, Math.floor((now + store.offset() - start) / 1000));
  return <span className="ml-1 tabular-nums opacity-80">{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</span>;
}
