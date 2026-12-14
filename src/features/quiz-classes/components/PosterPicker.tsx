"use client";

import { Shuffle } from "lucide-react";
import type { Draft, PosterSettings, QuizClass } from "../api";
import type { QuizCard } from "../contestant/api";
import { QuizPosterCard } from "../contestant/QuizPosterCard";
import { BACKDROP, POSTER_STYLES, PosterTitle, styleFor, type PosterStyle } from "../contestant/posterStyles";
import { rewardPoints } from "../lib/draft";
import { tap } from "../lib/haptics";
import { Toggle } from "./ui";

const NAMES: Record<PosterStyle, string> = {
  bubble: "Bubble",
  arcade: "Arcade",
  sports: "Sports",
  neon: "Neon",
  comic: "Comic",
};

/**
 * How the quiz's card looks on the quiz classes page: a live preview, the five
 * title styles (or "Surprise me"), and, with a cover picture, whether the
 * cover already shows the title.
 */
export function PosterPicker({ draft, quiz, change }: { draft: Draft; quiz: QuizClass | null; change: (patch: Partial<Draft>) => void }) {
  const poster: PosterSettings = draft.poster ?? { style: "auto", hideTitle: false };
  const set = (patch: Partial<PosterSettings>) => change({ poster: { ...poster, ...patch } });
  const id = quiz?.id ?? "00000000-0000-4000-8000-000000000000";
  const card: QuizCard = {
    id,
    poster,
    status: "open",
    title: draft.title.trim() || "Your quiz title",
    coverUrl: draft.coverUrl,
    kind: draft.kind,
    currency: draft.currency,
    startsAt: draft.startsAt ?? new Date(Date.now() + 3 * 86400_000).toISOString(),
    durationMinutes: draft.durationMinutes,
    pricePoints: draft.pricePoints,
    rewardPoints: rewardPoints(draft),
    questionCount: draft.questions.length,
    registered: 0,
    maxContestants: draft.maxContestants,
    host: { id: 0, name: "", avatarUrl: null },
    sponsor: null,
  };
  const surprise = styleFor(id);

  return (
    <div className="space-y-4" data-testid="poster-picker">
      <div className="mx-auto w-full max-w-[300px]">
        <QuizPosterCard quiz={card} preview />
      </div>

      <div role="radiogroup" aria-label="Card style options" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <StyleTile label="Surprise me" selected={poster.style === "auto"} onSelect={() => set({ style: "auto" })} background="#1b2236">
          <Shuffle className="h-5 w-5 text-white/80" aria-hidden />
          <span className="sr-only">(today: {NAMES[surprise]})</span>
        </StyleTile>
        {POSTER_STYLES.map((s) => (
          <StyleTile key={s} label={NAMES[s]} selected={poster.style === s} onSelect={() => set({ style: s })} background={BACKDROP[s]}>
            <span className="pointer-events-none w-max shrink-0 scale-[0.42] [&_p]:whitespace-nowrap">
              <PosterTitle title="Quiz" style={s} />
            </span>
          </StyleTile>
        ))}
      </div>

      {draft.coverUrl ? (
        <Toggle
          label="My cover already shows the title"
          hint="We won’t print the title on your picture again."
          checked={poster.hideTitle}
          onChange={(hideTitle) => set({ hideTitle })}
        />
      ) : null}
    </div>
  );
}

function StyleTile({
  label,
  selected,
  onSelect,
  background,
  children,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  background: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => {
        tap();
        onSelect();
      }}
      className={`flex flex-col items-center gap-1.5 rounded-2xl p-1.5 text-[12px] font-semibold transition active:scale-95 ${selected ? "bg-primary/20 text-white ring-2 ring-primary" : "text-white/70 hover:bg-white/[0.05]"}`}
    >
      <span className="flex h-12 w-full items-center justify-center overflow-hidden rounded-xl" style={{ backgroundColor: background }}>
        {children}
      </span>
      {label}
    </button>
  );
}
