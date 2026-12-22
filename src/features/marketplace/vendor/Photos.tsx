"use client";

import { useEffect, useRef, useState, type Dispatch, type DragEvent, type SetStateAction } from "react";
import { ImagePlus, Loader2, SquarePlus, Star, X } from "lucide-react";
import { marketApi } from "../api";
import { ErrorText, tap } from "../components/ui";
import { MAX_OFFER_IMAGES } from "../types";

/**
 * An offer's photos, up to MAX_OFFER_IMAGES; the first is the cover. Photos
 * come from the seller's device (camera roll, files or drag and drop), are
 * shrunk on the device so uploads are quick on mobile data, and upload as
 * soon as they're picked so saving the offer stays instant.
 */
export function PhotosField({
  photos,
  onChange,
  onBusy,
  error,
}: {
  photos: string[];
  onChange: Dispatch<SetStateAction<string[]>>;
  /** Told while any photo is still uploading, so the form can wait. */
  onBusy: (busy: boolean) => void;
  /** The form's own complaint, e.g. a photo is needed to publish. */
  error: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<Array<{ id: number; preview: string }>>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const nextId = useRef(0);
  const room = MAX_OFFER_IMAGES - photos.length - uploading.length;
  const drag = useFileDrop(room > 0, (files) => void add(files));

  useEffect(() => onBusy(uploading.length > 0), [uploading.length, onBusy]);

  const add = async (picked: File[]) => {
    if (input.current) input.current.value = "";
    if (!picked.length) return;
    const files = picked.slice(0, Math.max(room, 0));
    const left = picked.length - files.length;
    setProblem(left ? `An offer can have ${MAX_OFFER_IMAGES} photos, so ${left === 1 ? "1 was" : `${left} were`} left out.` : null);
    // Upload side by side, but add them in the order picked, whichever finishes first.
    const batch = files.map((file) => ({ id: nextId.current++, preview: URL.createObjectURL(file), file }));
    setUploading((list) => [...list, ...batch.map(({ id, preview }) => ({ id, preview }))]);
    const urls = await Promise.all(
      batch.map(async ({ file }) => {
        try {
          return await marketApi.uploadImage(await shrinkPhoto(file));
        } catch (e) {
          setProblem(e instanceof Error ? e.message : "Couldn’t upload a photo. Try again.");
          return null;
        }
      }),
    );
    onChange((list) => [...list, ...urls.filter((u): u is string => Boolean(u))].slice(0, MAX_OFFER_IMAGES));
    const done = new Set(batch.map((b) => b.id));
    setUploading((list) => list.filter((u) => !done.has(u.id)));
    batch.forEach((b) => URL.revokeObjectURL(b.preview));
  };

  const remove = (url: string) => {
    tap();
    onChange((list) => list.filter((u) => u !== url));
  };
  const makeCover = (url: string) => {
    tap();
    onChange((list) => [url, ...list.filter((u) => u !== url)]);
  };
  const choose = () => input.current?.click();
  const empty = !photos.length && !uploading.length;

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-white/90">Photos</p>
        <span className="text-[13px] tabular-nums text-white/45">
          {photos.length + uploading.length} / {MAX_OFFER_IMAGES}
        </span>
      </div>
      <div className="relative" {...drag.handlers}>
        {empty ? (
          <EmptyPhotos invalid={Boolean(error)} onChoose={choose} />
        ) : (
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {photos.map((url, i) => (
              <PhotoTile key={url} url={url} cover={i === 0} onRemove={() => remove(url)} onCover={() => makeCover(url)} />
            ))}
            {uploading.map((u) => (
              <UploadingTile key={u.id} preview={u.preview} />
            ))}
            {room > 0 ? (
              <li>
                <button
                  type="button"
                  onClick={choose}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-white/[0.18] text-xs font-semibold text-white/60 transition hover:border-primary/70 hover:text-white active:scale-[0.97]"
                >
                  <SquarePlus className="h-6 w-6" strokeWidth={1.75} aria-hidden />
                  Add
                </button>
              </li>
            ) : null}
          </ul>
        )}
        {drag.over ? (
          <div aria-hidden className="pointer-events-none absolute -inset-2 flex flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-dashed border-primary bg-[#0f1422]/[0.94] text-[15px] font-bold">
            Drop to add
            <small className="text-[13px] font-medium text-white/55">
              Up to {room} more {room === 1 ? "photo" : "photos"}
            </small>
          </div>
        ) : null}
      </div>
      {error || problem ? (
        <ErrorText>{error ?? problem}</ErrorText>
      ) : (
        <p className="text-[13px] leading-relaxed text-white/50">
          {empty ? "Big photos are resized for you, so they upload fast." : "The first photo is the cover buyers see. Tap the star on another to change it."}
        </p>
      )}
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void add(Array.from(e.target.files ?? []))} />
    </div>
  );
}

function EmptyPhotos({ invalid, onChoose }: { invalid: boolean; onChoose: () => void }) {
  return (
    <div className={`flex flex-col items-center gap-2.5 rounded-[20px] border-[1.5px] border-dashed px-4 py-7 text-center ${invalid ? "border-[#ff7a80]/60" : "border-white/[0.18]"}`}>
      <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-primary/[0.18]">
        <ImagePlus className="h-[26px] w-[26px] text-[#9d8ff5]" strokeWidth={1.75} aria-hidden />
      </span>
      <p className="text-[15px] font-semibold">Add photos of what you’re selling</p>
      <p className="text-[13px] text-white/50">Take them on your phone or drop them here. Up to {MAX_OFFER_IMAGES}.</p>
      <button
        type="button"
        onClick={onChoose}
        className="mt-1 inline-flex h-11 items-center rounded-xl bg-white/[0.08] px-[18px] text-sm font-semibold transition hover:bg-white/[0.12] active:scale-[0.97]"
      >
        Choose photos
      </button>
    </div>
  );
}

const CHIP = "absolute flex items-center rounded-full bg-[#0b1020]/85 text-white transition hover:bg-[#0b1020]";

function PhotoTile({ url, cover, onRemove, onCover }: { url: string; cover: boolean; onRemove: () => void; onCover: () => void }) {
  return (
    <li className="relative aspect-square overflow-hidden rounded-2xl bg-[#0f1422]">
      {/* eslint-disable-next-line @next/next/no-img-element -- the seller's own upload, sized by CSS */}
      <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      <button type="button" onClick={onRemove} aria-label="Remove photo" className={`${CHIP} right-1.5 top-1.5 h-[30px] w-[30px] justify-center`}>
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
      {cover ? (
        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white px-[7px] py-[3px] text-[10.5px] font-bold text-[#0f131b]">Cover</span>
      ) : (
        // Narrow phone tiles fit only the star; the label shows from 400px up.
        <button
          type="button"
          onClick={onCover}
          aria-label="Make cover"
          className={`${CHIP} bottom-1.5 left-1.5 h-[30px] w-[30px] justify-center min-[400px]:h-[26px] min-[400px]:w-auto min-[400px]:gap-1 min-[400px]:px-2`}
        >
          <Star className="h-3.5 w-3.5 min-[400px]:h-3 min-[400px]:w-3" aria-hidden />
          <span aria-hidden className="hidden whitespace-nowrap text-[10.5px] font-bold min-[400px]:inline">
            Make cover
          </span>
        </button>
      )}
    </li>
  );
}

function UploadingTile({ preview }: { preview: string }) {
  return (
    <li className="relative aspect-square overflow-hidden rounded-2xl bg-[#0f1422]" aria-label="Uploading photo">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview while it uploads */}
      <img src={preview} alt="" decoding="async" className="h-full w-full object-cover brightness-[0.45]" />
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold">
        <Loader2 className="h-7 w-7 animate-spin" aria-hidden />
        Uploading
      </span>
    </li>
  );
}

/** Files dragged over an area. A depth count keeps it steady while the pointer crosses child elements. */
function useFileDrop(enabled: boolean, onDrop: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const hasFiles = (e: DragEvent) => enabled && Array.from(e.dataTransfer.types).includes("Files");
  return {
    over,
    handlers: {
      onDragEnter: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current += 1;
        setOver(true);
      },
      onDragOver: (e: DragEvent) => {
        if (hasFiles(e)) e.preventDefault();
      },
      onDragLeave: () => {
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        onDrop(Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/")));
      },
    },
  };
}

const LONG_EDGE = 1600;
const SOURCE_MAX_BYTES = 30 * 1024 * 1024;
const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
/** Already small enough to send as it is. */
const SMALL_BYTES = 500 * 1024;
const SENDABLE = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Phone photos are often 4000 px and 5 to 12 MB. Redraw at most 1600 px on
 * the longest edge as WebP (JPEG where the browser can't make WebP): about
 * 200 to 400 KB, sharp on any screen. Runs once per photo, off the scroll path.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Choose photos (JPG, PNG or WebP).");
  if (file.size > SOURCE_MAX_BYTES) throw new Error("That photo is over 30 MB. Choose a smaller one.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  const asIs = () => {
    if (file.size <= UPLOAD_MAX_BYTES && SENDABLE.has(file.type)) return file;
    throw new Error("Couldn’t read that photo. Try a JPG or PNG.");
  };
  if (!bitmap) return asIs();
  try {
    const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= SMALL_BYTES && SENDABLE.has(file.type)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return asIs();
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let blob = await toBlob(canvas, "image/webp", 0.82);
    if (blob?.type !== "image/webp") {
      // JPEG has no transparency: put white behind cut-out PNGs instead of black.
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      blob = await toBlob(canvas, "image/jpeg", 0.85);
    }
    if (!blob) return asIs();
    if (blob.size > UPLOAD_MAX_BYTES) throw new Error("That photo is too big to upload. Choose a smaller one.");
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.${ext}`, { type: blob.type });
  } finally {
    bitmap.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}
