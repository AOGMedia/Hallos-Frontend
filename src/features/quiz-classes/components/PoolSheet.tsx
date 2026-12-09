"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, Loader2, Search } from "lucide-react";
import { quizApi, quizKeys, type Question } from "../api";
import { DIFFICULTIES } from "./QuestionSheet";
import { PrimaryButton, Sheet, TextInput } from "./ui";

/**
 * Picking questions from the Hallos question pool. Answers stay hidden while
 * browsing; the picked questions arrive complete and the quiz keeps its own copy.
 */
export function PoolSheet({
  room,
  taken,
  onAdd,
  onClose,
}: {
  /** How many more questions the quiz can take. */
  room: number;
  /** Pool questions already in the quiz. */
  taken: Set<string>;
  onAdd: (questions: Question[]) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => setPage(1), [debounced, categoryId, difficulty]);

  const params = useMemo(() => {
    const p: Record<string, string | number> = { page, limit: 20 };
    if (debounced) p.q = debounced;
    if (categoryId) p.categoryId = categoryId;
    if (difficulty) p.difficulty = difficulty;
    return p;
  }, [page, debounced, categoryId, difficulty]);

  const taxonomy = useQuery({ queryKey: quizKeys.taxonomy(), queryFn: quizApi.taxonomy, staleTime: 300_000 });
  const pool = useQuery({ queryKey: quizKeys.pool(params), queryFn: () => quizApi.pool(params), placeholderData: keepPreviousData });

  const toggle = (id: string) =>
    setPicked((current) => (current.includes(id) ? current.filter((x) => x !== id) : current.length >= room ? current : [...current, id]));

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      onAdd(await quizApi.pick(picked));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t add those questions. Try again.");
      setBusy(false);
    }
  };

  const chip = (active: boolean) =>
    `min-h-10 shrink-0 touch-manipulation rounded-full border px-4 text-sm transition ${active ? "border-primary bg-primary/20 text-white" : "border-white/10 text-white/70 hover:border-white/25"}`;

  return (
    <Sheet
      title="Question pool"
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error ? <p role="alert" className="text-[13px] text-[#ff7a80]">{error}</p> : null}
          <PrimaryButton onClick={add} disabled={picked.length === 0} busy={busy}>
            {picked.length ? `Add ${picked.length} question${picked.length === 1 ? "" : "s"}` : "Choose questions"}
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-3 pt-1">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
          <TextInput type="search" aria-label="Search the pool" placeholder="Search questions" value={search} onChange={setSearch} className="pl-10" />
        </div>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Category">
          <button type="button" className={chip(!categoryId)} onClick={() => setCategoryId("")}>
            All topics
          </button>
          {(taxonomy.data ?? []).map((c) => (
            <button key={c.id} type="button" className={chip(categoryId === c.id)} onClick={() => setCategoryId(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="flex gap-2" role="group" aria-label="Difficulty">
          <button type="button" className={chip(!difficulty)} onClick={() => setDifficulty("")}>
            Any level
          </button>
          {DIFFICULTIES.map((d) => (
            <button key={d.value} type="button" className={chip(difficulty === d.value)} onClick={() => setDifficulty(d.value)}>
              {d.label}
            </button>
          ))}
        </div>

        {room <= 0 ? <p className="text-[13px] text-[#ffc85c]">Your quiz already has the most questions allowed.</p> : null}
        {picked.length >= room && room > 0 ? <p className="text-[13px] text-white/50">That’s as many as your quiz can take.</p> : null}

        {pool.isLoading ? (
          <div className="flex justify-center py-10" aria-label="Loading">
            <Loader2 className="h-6 w-6 animate-spin text-white/40" />
          </div>
        ) : pool.isError ? (
          <p className="py-8 text-center text-sm text-white/60">{(pool.error as Error).message}</p>
        ) : (pool.data?.items.length ?? 0) === 0 ? (
          <p className="py-8 text-center text-sm text-white/60">No questions match. Try another search.</p>
        ) : (
          <ul className="space-y-2">
            {pool.data!.items.map((item) => {
              const already = taken.has(item.id);
              const selected = picked.includes(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={already}
                    aria-pressed={selected}
                    onClick={() => toggle(item.id)}
                    className={`flex w-full touch-manipulation items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                      selected ? "border-primary bg-primary/12" : "border-white/[0.07] bg-[#0f1422] hover:border-white/20"
                    } disabled:opacity-45`}
                  >
                    <span
                      aria-hidden
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${selected ? "border-primary bg-primary" : "border-white/25"}`}
                    >
                      {selected || already ? <Check className="h-4 w-4" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] leading-snug text-white">{item.text}</span>
                      <span className="mt-1 block text-xs text-white/45">
                        {[item.category.name, item.subject?.name, item.difficulty[0].toUpperCase() + item.difficulty.slice(1), already ? "In your quiz" : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {(pool.data?.pagination.totalPages ?? 0) > page ? (
          <button type="button" onClick={() => setPage((p) => p + 1)} className="mx-auto block min-h-11 rounded-full px-4 text-sm font-medium text-[#a99bff]">
            Show more
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}
