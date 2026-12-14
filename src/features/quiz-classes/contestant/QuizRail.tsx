"use client";

import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * A sideways row of cards that snaps card by card. Touch and trackpads scroll
 * it natively; on larger screens two buttons page through it. Plain CSS
 * scrolling, no scroll listeners, so it stays smooth on low-end phones.
 */
export function QuizRail({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const page = (direction: 1 | -1) => {
    const el = list.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: "smooth" });
  };
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-[17px] font-semibold text-white">
          {title}
        </h2>
        <div className="hidden gap-2 sm:flex">
          <RailButton label="Earlier" onClick={() => page(-1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </RailButton>
          <RailButton label="Later" onClick={() => page(1)}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </RailButton>
        </div>
      </div>
      <ul
        ref={list}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
    </section>
  );
}

/** One card's slot: most of a phone's width, so the next card peeks in. */
export function RailItem({ children }: { children: ReactNode }) {
  return <li className="w-[78%] max-w-[300px] shrink-0 snap-start sm:w-[264px]">{children}</li>;
}

function RailButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white transition hover:bg-white/[0.12] active:scale-95"
    >
      {children}
    </button>
  );
}
