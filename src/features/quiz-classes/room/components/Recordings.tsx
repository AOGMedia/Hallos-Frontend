"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Check, Download, Eye, EyeOff, Film, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { tap } from "../../lib/haptics";
import { roomApi, type Recording, type RecordingList } from "../api";
import { ArenaCard, ArenaHeading, CYAN, quietButton } from "./ArenaSheet";

const POLL_MS = 10_000;
const POLL_FOR_MS = 12 * 60_000;

const length = (seconds: number | null) => {
  if (seconds == null) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

/**
 * The host's recordings of a quiz, after it: play each part, then Save (copied
 * to our storage, private to the host) or Discard. A saved one can be shown on
 * the quiz page. Shows nothing when the quiz wasn't recorded. While GetStream
 * is still preparing a file, it checks again every few seconds.
 */
export const RecordingsPanel = memo(function RecordingsPanel({ id, onError }: { id: string; onError?: (message: string) => void }) {
  const [data, setData] = useState<RecordingList | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      setData(await roomApi.recordings(id));
    } catch {
      // The panel just stays as it is; results carry on.
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Keep checking while a file is on its way or being saved.
  const waiting = Boolean(data && (data.processing || data.recordings.some((r) => r.status === "saving")));
  useEffect(() => {
    if (!waiting || Date.now() - started.current > POLL_FOR_MS) return;
    const timer = setTimeout(() => void load(), POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, data, load]);

  const fail = (e: unknown) => {
    const message = e instanceof Error ? e.message : "That didn't work. Try again.";
    setError(message);
    onError?.(message);
  };

  const decide = async (rec: Recording, action: "save" | "discard") => {
    tap();
    setBusy(rec.filename);
    setError(null);
    try {
      setData(await roomApi.decideRecording(id, rec.filename, action));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const share = async (rec: Recording, on: boolean) => {
    if (!rec.id) return;
    tap();
    setBusy(rec.filename);
    setError(null);
    try {
      const updated = await roomApi.shareRecording(id, rec.id, on);
      setData((d) => (d ? { ...d, recordings: d.recordings.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)) } : d));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  if (!data || (!data.recordings.length && !data.processing)) return null;
  const count = data.recordings.length;

  return (
    <ArenaCard testId="recordings">
      <ArenaHeading
        tag={data.processing ? "Preparing" : `${count} part${count === 1 ? "" : "s"}`}
        title="Your"
        accent="recordings"
        note="Watch each part, then keep it or throw it away. Saved videos are private to you until you share one."
      />

      {data.processing ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-4" data-testid="recordings-processing">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" style={{ color: CYAN }} aria-hidden />
          <p className="text-sm text-white/75">Your video is being prepared. This takes a minute or two, and it shows here by itself.</p>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mb-3 rounded-2xl bg-[#f5313b]/15 px-3 py-2 text-sm text-[#ffb3b7]">
          {error}
        </p>
      ) : null}

      <ol className="space-y-3">
        {data.recordings.map((rec, i) => (
          <RecordingItem
            key={rec.filename}
            rec={rec}
            n={i + 1}
            busy={busy === rec.filename}
            locked={busy !== null}
            canSave={data.canSave}
            onSave={() => void decide(rec, "save")}
            onDiscard={() => void decide(rec, "discard")}
            onShare={(on) => void share(rec, on)}
          />
        ))}
      </ol>
    </ArenaCard>
  );
});

function RecordingItem({
  rec,
  n,
  busy,
  locked,
  canSave,
  onSave,
  onDiscard,
  onShare,
}: {
  rec: Recording;
  n: number;
  busy: boolean;
  locked: boolean;
  canSave: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onShare: (on: boolean) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const src = rec.status === "saved" ? rec.url : rec.previewUrl ?? null;
  const time = length(rec.seconds);

  return (
    <li data-testid="recording" className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#060b22]">
      <div className="relative aspect-video bg-black">
        {src ? (
          // Only the first frame loads (a still to recognise the part); the rest when played.
          <video src={`${src}#t=0.5`} controls preload="metadata" playsInline className="h-full w-full object-contain" aria-label={`Recording part ${n}`} />
        ) : (
          <div className="flex h-full items-center justify-center text-white/45">
            {rec.status === "saving" ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <Film className="h-7 w-7" aria-hidden />}
          </div>
        )}
      </div>
      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[15px] font-bold">
            Part {n}
            {time ? <span className="ml-2 text-sm font-semibold tabular-nums text-white/55">{time}</span> : null}
          </p>
          <StatusChip rec={rec} />
        </div>

        {rec.status === "ready" ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" data-testid="recording-discard" disabled={locked} onClick={onDiscard} className={`flex items-center justify-center gap-2 ${quietButton}`}>
              <Trash2 className="h-4 w-4" aria-hidden /> Discard
            </button>
            <button
              type="button"
              data-testid="recording-save"
              disabled={locked || !canSave}
              onClick={onSave}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl font-bold text-[#0a1230] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50 motion-reduce:transform-none"
              style={{ backgroundColor: CYAN }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />} Save
            </button>
            {!canSave ? <p className="col-span-2 text-xs text-white/50">Saving isn&apos;t set up yet. Your video stays here for a while; try again later.</p> : null}
          </div>
        ) : null}

        {rec.status === "saving" ? <p className="text-sm text-white/65">Saving to your account. You can leave this page; it finishes by itself.</p> : null}

        {rec.status === "failed" ? (
          <button type="button" disabled={locked || !canSave} onClick={onSave} className={`flex w-full items-center justify-center gap-2 ${quietButton}`}>
            <RotateCcw className="h-4 w-4" aria-hidden /> It didn&apos;t save. Try again
          </button>
        ) : null}

        {rec.status === "saved" ? (
          <div className="space-y-2">
            <button
              type="button"
              role="switch"
              aria-checked={rec.isPublic}
              data-testid="recording-public"
              disabled={locked}
              onClick={() => onShare(!rec.isPublic)}
              className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3 text-left disabled:opacity-60"
            >
              {rec.isPublic ? <Eye className="h-5 w-5 shrink-0" style={{ color: CYAN }} aria-hidden /> : <EyeOff className="h-5 w-5 shrink-0 text-white/50" aria-hidden />}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Show on the quiz page</span>
                <span className="block text-xs text-white/55">{rec.isPublic ? "Anyone who opens the quiz can watch it." : "Only you can see it."}</span>
              </span>
              <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${rec.isPublic ? "" : "bg-white/20"}`} style={rec.isPublic ? { backgroundColor: CYAN } : undefined} aria-hidden>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${rec.isPublic ? "left-[22px]" : "left-0.5"}`} />
              </span>
            </button>
            {confirmDelete ? (
              <div className="flex items-center gap-2 rounded-2xl bg-[#f5313b]/10 p-2">
                <p className="min-w-0 flex-1 px-1 text-xs text-[#ffb3b7]">Delete this video for good?</p>
                <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-9 rounded-full px-3 text-xs font-semibold text-white/75">
                  Keep
                </button>
                <button type="button" data-testid="recording-delete" disabled={locked} onClick={onDiscard} className="min-h-9 rounded-full bg-[#f5313b] px-3 text-xs font-bold text-white">
                  Delete
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="min-h-9 px-1 text-xs font-semibold text-white/45 hover:text-[#ff7a80]">
                Delete video
              </button>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function StatusChip({ rec }: { rec: Recording }) {
  const map = {
    ready: { text: "Not saved yet", cls: "border-[#ffb020]/40 text-[#ffc85c]" },
    saving: { text: "Saving", cls: "border-white/20 text-white/70" },
    saved: { text: rec.isPublic ? "Saved · Public" : "Saved · Private", cls: "border-[#3ee8ff]/40 text-[#3ee8ff]" },
    failed: { text: "Didn't save", cls: "border-[#f5313b]/40 text-[#ff7a80]" },
  }[rec.status];
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${map.cls}`}>
      {rec.status === "saved" ? <Check className="h-3 w-3" aria-hidden /> : null}
      {map.text}
    </span>
  );
}
