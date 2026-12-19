"use client";

import { useRef, useState } from "react";
import { OfferCover, PhotoEdge } from "../components/cards";
import { ShareButton, tap } from "../components/ui";
import type { OfferPage } from "../types";

/**
 * An offer's photos. Phones: edge to edge, swipe between them (native
 * scroll-snap, no library), dots and a counter follow. Desktop: rounded, with
 * thumbnails to jump to a photo. Only the first photo loads straight away.
 */
export function OfferGallery({ offer }: { offer: OfferPage }) {
  const photos: Array<string | null> = offer.images.length ? offer.images : [offer.imageUrl];
  const many = photos.length > 1;
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const follow = () => {
    const el = track.current;
    if (!el) return;
    const at = Math.round(el.scrollLeft / el.clientWidth);
    setIndex((was) => (was === at ? was : at));
  };
  const show = (i: number) => {
    tap();
    const el = track.current;
    el?.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div role="region" aria-roledescription="carousel" aria-label="Photos">
      <div className="relative -mx-4 sm:mx-0">
        <div
          ref={track}
          onScroll={many ? follow : undefined}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] sm:rounded-3xl [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((url, i) => (
            <div key={url ?? i} className="w-full shrink-0 snap-center" aria-label={many ? `Photo ${i + 1} of ${photos.length}` : undefined}>
              <OfferCover imageUrl={url} type={offer.type} priority={i === 0} size="lg" className="aspect-[4/3] w-full sm:aspect-[16/10] lg:aspect-[4/3]" />
            </div>
          ))}
        </div>
        <span className="hidden sm:block">
          <PhotoEdge rounded="rounded-3xl" hover={false} />
        </span>
        <div className="absolute right-3 top-3">
          <ShareButton title={offer.title} label="Share this offer" className="bg-[#0b1020]/85 hover:bg-[#0b1020]" />
        </div>
        {many ? (
          <span aria-hidden className="absolute bottom-3 right-3 rounded-full bg-[#0b1020]/85 px-2.5 py-1 text-xs font-bold tabular-nums text-white">
            {index + 1} / {photos.length}
          </span>
        ) : null}
      </div>
      {many ? <Dots count={photos.length} index={index} /> : null}
      {many ? <Thumbs photos={photos} type={offer.type} index={index} onShow={show} /> : null}
    </div>
  );
}

function Dots({ count, index }: { count: number; index: number }) {
  return (
    <div aria-hidden className="mt-3 flex justify-center gap-1.5 lg:hidden">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all duration-200 ${i === index ? "w-[18px] bg-white" : "w-1.5 bg-white/25"}`} />
      ))}
    </div>
  );
}

function Thumbs({ photos, type, index, onShow }: { photos: Array<string | null>; type: OfferPage["type"]; index: number; onShow: (i: number) => void }) {
  return (
    <div className="mt-3 hidden gap-2.5 lg:flex">
      {photos.map((url, i) => (
        <button
          key={url ?? i}
          type="button"
          onClick={() => onShow(i)}
          aria-label={`Show photo ${i + 1}`}
          aria-current={i === index}
          className={`h-[57px] w-[76px] overflow-hidden rounded-[14px] transition ${
            i === index ? "opacity-100 ring-2 ring-primary ring-offset-2 ring-offset-[#0b1020]" : "opacity-55 hover:opacity-90"
          }`}
        >
          <OfferCover imageUrl={url} type={type} size="sm" className="h-full w-full" />
        </button>
      ))}
    </div>
  );
}
