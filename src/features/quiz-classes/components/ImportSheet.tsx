"use client";

import { useRef, useState } from "react";
import { Download, FileUp } from "lucide-react";
import { quizApi, type Question } from "../api";
import { columnName, readQuestionCsv, templateCsv } from "../lib/questionCsv";
import { PrimaryButton, SecondaryButton, Sheet } from "./ui";

type Checked = { questions: Question[]; errors: Array<{ line: number; field: string; message: string }> };

/**
 * Bringing questions in from a spreadsheet (CSV). The file is read on the
 * device, the server checks every row, and the host sees what will be added
 * and which lines need fixing before anything joins the quiz.
 */
export function ImportSheet({
  room,
  max,
  onAdd,
  onClose,
}: {
  /** How many more questions the quiz can take. */
  room: number;
  /** The most questions a quiz can have (the server checks no more rows than this). */
  max: number;
  onAdd: (questions: Question[]) => void;
  onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [busy, setBusy] = useState(false);

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([templateCsv()], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "hallos-quiz-questions.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setProblem(null);
    setChecked(null);
    if (file.size > 2 * 1024 * 1024) {
      setProblem("That file is too big. Use a CSV under 2 MB.");
      return;
    }
    const read = readQuestionCsv(await file.text());
    if ("problem" in read) {
      setProblem(read.problem);
      return;
    }
    if (read.rows.length > max) {
      setProblem(`A quiz can have at most ${max} questions and this file has ${read.rows.length}. Split it and try again.`);
      return;
    }
    setBusy(true);
    try {
      setChecked(await quizApi.checkImport(read.rows));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn’t check that file. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const usable = checked ? checked.questions.slice(0, Math.max(0, room)) : [];
  const overflow = checked ? checked.questions.length - usable.length : 0;

  return (
    <Sheet
      title="Import from a spreadsheet"
      onClose={onClose}
      footer={
        <PrimaryButton onClick={() => onAdd(usable)} disabled={usable.length === 0} busy={busy}>
          {usable.length ? `Add ${usable.length} question${usable.length === 1 ? "" : "s"}` : "Choose a file"}
        </PrimaryButton>
      }
    >
      <div className="space-y-4 pt-1">
        <p className="text-sm leading-relaxed text-white/60">
          Save your sheet as CSV with one question per row: Question, Option A to E, Correct (the letter), Difficulty. Up to {max} rows.
        </p>
        <SecondaryButton onClick={downloadTemplate} className="w-full">
          <Download className="h-4 w-4" /> Download the template
        </SecondaryButton>

        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Question file"
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full touch-manipulation flex-col items-center gap-2 rounded-3xl border border-dashed border-white/15 bg-[#0f1422] px-4 py-8 text-center transition hover:border-primary/60"
        >
          <FileUp className="h-7 w-7 text-[#a99bff]" aria-hidden />
          <span className="text-[15px] font-medium text-white">{fileName ?? "Choose a CSV file"}</span>
          <span className="text-xs text-white/45">{fileName ? "Tap to choose another" : "From your phone or computer"}</span>
        </button>

        {problem ? (
          <p role="alert" className="rounded-2xl bg-[#f5313b]/10 px-4 py-3 text-sm text-[#ff7a80]">
            {problem}
          </p>
        ) : null}

        {checked ? (
          <div className="space-y-3" aria-live="polite">
            <p className="text-sm text-white">
              <strong className="font-semibold">{checked.questions.length}</strong> ready
              {checked.errors.length ? (
                <>
                  , <strong className="font-semibold text-[#ffc85c]">{new Set(checked.errors.map((e) => e.line)).size}</strong> need fixing
                </>
              ) : null}
              .
            </p>
            {overflow > 0 ? (
              <p className="text-[13px] text-[#ffc85c]">
                Your quiz has room for {Math.max(0, room)} more, so the last {overflow} will be left out.
              </p>
            ) : null}
            {checked.errors.length ? (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl bg-[#0f1422] p-3 text-[13px]">
                {checked.errors.slice(0, 100).map((error, i) => (
                  <li key={i} className="text-white/70">
                    <span className="font-semibold text-white">Line {error.line}</span> · {columnName(error.field)}: {error.message}
                  </li>
                ))}
              </ul>
            ) : null}
            {checked.errors.length ? <p className="text-[13px] text-white/50">Fix those lines and import the file again, or add the ready ones now.</p> : null}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
