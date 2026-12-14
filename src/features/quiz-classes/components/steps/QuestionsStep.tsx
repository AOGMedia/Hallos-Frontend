"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, FileSpreadsheet, Library, PenLine, Trash2 } from "lucide-react";
import type { Question } from "../../api";
import { ImportSheet } from "../ImportSheet";
import { PoolSheet } from "../PoolSheet";
import { QuestionSheet } from "../QuestionSheet";
import { surface } from "../ui";
import type { StepProps } from "./types";

type Open = { kind: "edit"; index: number | null } | { kind: "pool" } | { kind: "import" } | null;

const LEVEL_TONE = { easy: "text-[#4fe3a0]", medium: "text-[#ffc85c]", hard: "text-[#ff7a80]" } as const;

export function QuestionsStep({ draft, change, config, errors, quiz }: StepProps) {
  const { limits } = config;
  const [open, setOpen] = useState<Open>(null);
  const questions = draft.questions;
  const room = limits.questionsMax - questions.length;
  const taken = useMemo(() => new Set(questions.map((q) => q.poolQuestionId).filter((id): id is string => Boolean(id))), [questions]);
  const notes = useMemo(() => {
    const byPosition = new Map<number, string>();
    if (quiz?.status === "changes_requested") quiz.review.notes.forEach((n) => byPosition.set(n.position, n.note));
    return byPosition;
  }, [quiz]);

  const setQuestions = (next: Question[]) => change({ questions: next });
  const move = (i: number, by: number) => {
    const next = [...questions];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item);
    setQuestions(next);
  };
  const add = (more: Question[]) => {
    setQuestions([...questions, ...more.slice(0, Math.max(0, room))]);
    setOpen(null);
  };

  const actions = [
    { key: "write", label: "Write one", icon: PenLine, onClick: () => setOpen({ kind: "edit", index: null }) },
    { key: "pool", label: "From the pool", icon: Library, onClick: () => setOpen({ kind: "pool" }) },
    { key: "import", label: "Import a file", icon: FileSpreadsheet, onClick: () => setOpen({ kind: "import" }) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-white/60">
          <span className="text-[22px] font-semibold tabular-nums text-white">{questions.length}</span> of {limits.questionsMin} to {limits.questionsMax}{" "}
          questions
        </p>
      </div>
      {errors.questions ? (
        <p role="alert" className="text-[13px] text-[#ff7a80]">
          {errors.questions}
        </p>
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        {actions.map(({ key, label, icon: Icon, onClick }) => (
          <button
            key={key}
            type="button"
            onClick={onClick}
            disabled={room <= 0}
            className="flex min-h-[84px] touch-manipulation flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-[#161c2b] px-2 text-center text-[13px] font-medium text-white transition hover:border-primary/50 active:scale-[0.98] disabled:opacity-40 motion-reduce:transform-none"
          >
            <Icon className="h-5 w-5 text-[#a99bff]" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {questions.length === 0 ? (
        <div className={`${surface} px-6 py-10 text-center`}>
          <p className="text-[15px] font-medium text-white">No questions yet</p>
          <p className="mt-1 text-sm text-white/55">Write your own, pick from the Hallos pool, or bring a spreadsheet.</p>
        </div>
      ) : (
        <ol className="space-y-2.5" aria-label="Questions">
          {questions.map((q, i) => {
            const note = notes.get(i + 1);
            const fieldError = Object.entries(errors).find(([field]) => field.startsWith(`questions.${i}.`))?.[1];
            return (
              <li key={q.id ?? `${q.poolQuestionId ?? "new"}-${i}`} data-testid="question-row" className={`${surface} overflow-hidden`}>
                <button type="button" onClick={() => setOpen({ kind: "edit", index: i })} className="block w-full touch-manipulation p-4 text-left">
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-xs font-semibold tabular-nums text-white/80">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-[15px] leading-snug text-white">{q.text}</span>
                      <span className="mt-1.5 block text-xs text-white/45">
                        <span className={LEVEL_TONE[q.difficulty]}>{q.difficulty[0].toUpperCase() + q.difficulty.slice(1)}</span>
                        {" · "}
                        {q.options.length} options · {q.seconds}s{q.source === "pool" ? " · From the pool" : ""}
                      </span>
                    </span>
                  </span>
                  {note ? (
                    <span className="mt-3 block rounded-xl bg-[#ffb020]/10 px-3 py-2 text-[13px] text-[#ffc85c]">Reviewer: {note}</span>
                  ) : null}
                  {fieldError ? <span className="mt-2 block text-[13px] text-[#ff7a80]">{fieldError}</span> : null}
                </button>
                <div className="flex justify-end gap-1 border-t border-white/[0.05] px-2 py-1">
                  <IconButton label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </IconButton>
                  <IconButton label={`Move question ${i + 1} down`} disabled={i === questions.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="h-4 w-4" />
                  </IconButton>
                  <IconButton label={`Delete question ${i + 1}`} onClick={() => setQuestions(questions.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {open?.kind === "edit" ? (
        <QuestionSheet
          question={open.index === null ? null : questions[open.index]}
          number={open.index === null ? questions.length + 1 : open.index + 1}
          limits={limits}
          onClose={() => setOpen(null)}
          onSave={(question) => {
            if (open.index === null) add([question]);
            else {
              setQuestions(questions.map((q, j) => (j === open.index ? question : q)));
              setOpen(null);
            }
          }}
        />
      ) : null}
      {open?.kind === "pool" ? <PoolSheet room={room} taken={taken} onAdd={add} onClose={() => setOpen(null)} /> : null}
      {open?.kind === "import" ? <ImportSheet room={room} max={limits.questionsMax} onAdd={add} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white disabled:opacity-25"
    >
      {children}
    </button>
  );
}
