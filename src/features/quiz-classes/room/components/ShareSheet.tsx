"use client";

import { useEffect, useState } from "react";
import { Check, Download, Link2, Loader2, Share2 } from "lucide-react";
import { PrimaryButton, SecondaryButton, Sheet } from "../../components/ui";
import { makeShareCard, type ShareCardInput } from "../shareCard";

/**
 * Share your finish: a picture of it (drawn on the phone), with Share, Save
 * and Copy link. Where the phone can't share pictures, Share sends the link.
 */
export function ShareSheet({ card, text, url, onClose }: { card: ShareCardInput; text: string; url: string; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    makeShareCard(card)
      .then((made) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(made);
        setFile(made);
        setPreview(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // The card is drawn once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canSharePicture = Boolean(file && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] }));

  const copy = async () => {
    await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = async () => {
    try {
      if (file && canSharePicture) await navigator.share({ files: [file], text: `${text} ${url}` });
      else if (navigator.share) await navigator.share({ title: card.title, text, url });
      else await copy();
    } catch {
      // Closing the share menu isn't an error.
    }
  };
  const save = () => {
    if (!preview) return;
    const a = document.createElement("a");
    a.href = preview;
    a.download = "hallos-quiz-result.png";
    a.click();
  };

  return (
    <Sheet
      title="Share your finish"
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <PrimaryButton onClick={() => void share()} disabled={!file && !failed}>
            <Share2 className="h-5 w-5" aria-hidden /> Share
          </PrimaryButton>
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton onClick={save} disabled={!preview}>
              <Download className="h-4 w-4" aria-hidden /> Save image
            </SecondaryButton>
            <SecondaryButton onClick={() => void copy()}>
              {copied ? <Check className="h-4 w-4 text-[#4fe3a0]" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </SecondaryButton>
          </div>
        </div>
      }
    >
      <div className="mx-auto aspect-[4/5] w-full max-w-[300px] overflow-hidden rounded-2xl bg-white/[0.04]">
        {preview ? (
          // A local picture made on this device: next/image adds nothing here.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={`${text}`} className="h-full w-full object-cover" data-testid="share-card" />
        ) : failed ? (
          <p className="flex h-full items-center justify-center px-6 text-center text-sm text-white/60">
            The picture couldn&apos;t be made on this device. You can still share the link.
          </p>
        ) : (
          <div className="flex h-full items-center justify-center text-white/60" role="status">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Making your card…
          </div>
        )}
      </div>
    </Sheet>
  );
}
