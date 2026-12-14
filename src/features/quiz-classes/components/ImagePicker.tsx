"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { resolveAvatarUrl } from "@/components/ui/Avatar";
import { quizApi } from "../api";

const MAX_BYTES = 5 * 1024 * 1024;

/** Choosing a picture (cover or logo): uploads straight away and hands back its address. */
export function ImagePicker({
  value,
  onChange,
  label,
  shape = "wide",
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  label: string;
  shape?: "wide" | "square";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const src = resolveAvatarUrl(value);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!/^image\/(jpe?g|png)$/.test(file.type)) return setError("Use a JPG or PNG picture.");
    if (file.size > MAX_BYTES) return setError("Use a picture up to 5 MB.");
    setBusy(true);
    try {
      onChange(await quizApi.uploadImage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t upload that picture. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const box = shape === "wide" ? "aspect-[16/9] w-full" : "h-24 w-24";

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className={`flex items-end gap-3 ${shape === "wide" ? "flex-col items-stretch" : ""}`}>
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label={src ? `Change ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
          className={`${box} relative flex touch-manipulation items-center justify-center overflow-hidden rounded-3xl border border-dashed border-white/15 bg-[#0f1422] transition hover:border-primary/60`}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1.5 text-white/55">
              <ImagePlus className="h-6 w-6" aria-hidden />
              {shape === "wide" ? <span className="text-sm">Add a cover picture</span> : null}
            </span>
          )}
          {busy ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50">
              <Loader2 className="h-6 w-6 animate-spin text-white" aria-label="Uploading" />
            </span>
          ) : null}
        </button>
        {src && !busy ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex min-h-11 items-center gap-1.5 self-start rounded-full px-3 text-sm text-white/60 transition hover:bg-white/5 hover:text-white"
          >
            <Trash2 className="h-4 w-4" /> Remove
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-[#ff7a80]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
