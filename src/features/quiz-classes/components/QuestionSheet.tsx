"use client";

import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import type { Difficulty, Limits, Question } from "../api";
import { Field, PrimaryButton, Segmented, Sheet, Stepper, TextArea, TextInput } from "./ui";

const LETTERS = ["A", "B", "C", "D", "E"];
export const DIFFICULTIES: Array<{ value: Difficulty; label: string }> = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

/** Same limits as the server (rules/question.js). */
const TEXT_MIN = 5;
const TEXT_MAX = 500;
const OPTION_MAX = 200;

function problemsOf(q: Question) {
  const out: Record<string, string> = {};
  const text = q.text.trim();
  if (text.length < TEXT_MIN) out.text = `Write the question (at least ${TEXT_MIN} characters).`;
  else if (text.length > TEXT_MAX) out.text = `Keep the question to ${TEXT_MAX} characters.`;
  const seen = new Set<string>();
  q.options.forEach((option, i) => {
    const clean = option.trim().toLowerCase();
    if (!clean) out[`options.${i}`] = `Fill in option ${LETTERS[i]} or remove it.`;
    else if (seen.has(clean)) out[`options.${i}`] = `Option ${LETTERS[i]} repeats another option.`;
    seen.add(clean);
  });
  return out;
}

/** Writing or editing one of the host's own questions. Pool questions can be edited too (the quiz keeps its own copy). */
export function QuestionSheet({
  question,
  number,
  limits,
  onSave,
  onClose,
}: {
  question: Question | null;
  number: number;
  limits: Limits;
  onSave: (question: Question) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Question>(
    () =>
      question ?? {
        source: "host",
        poolQuestionId: null,
        text: "",
        options: ["", "", "", ""],
        correctIndex: 0,
        difficulty: "easy",
        categoryId: null,
        subjectId: null,
        topicId: null,
        seconds: limits.secondsDefault,
      },
  );
  const [showProblems, setShowProblems] = useState(false);
  const problems = problemsOf(draft);
  const shown = showProblems ? problems : {};
  const set = (patch: Partial<Question>) => setDraft((current) => ({ ...current, ...patch }));

  const save = () => {
    if (Object.keys(problems).length) {
      setShowProblems(true);
      return;
    }
    onSave({ ...draft, text: draft.text.trim().replace(/\s+/g, " "), options: draft.options.map((o) => o.trim().replace(/\s+/g, " ")) });
  };

  return (
    <Sheet
      title={question ? `Question ${number}` : "New question"}
      onClose={onClose}
      footer={<PrimaryButton onClick={save}>{question ? "Save question" : "Add question"}</PrimaryButton>}
    >
      <div className="space-y-5 pt-1">
        <Field label="Question" htmlFor="q-text" error={shown.text}>
          <TextArea
            id="q-text"
            value={draft.text}
            onChange={(text) => set({ text })}
            maxLength={TEXT_MAX}
            placeholder="e.g. Which planet is closest to the sun?"
            invalid={Boolean(shown.text)}
          />
        </Field>

        <fieldset className="space-y-2.5">
          <legend className="mb-2 text-sm font-medium text-white/90">Answers · tap the right one</legend>
          {draft.options.map((option, i) => {
            const correct = draft.correctIndex === i;
            return (
              <div key={i} className="space-y-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Mark option ${LETTERS[i]} as correct`}
                    aria-pressed={correct}
                    onClick={() => set({ correctIndex: i })}
                    className={`flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full border text-sm font-bold transition ${
                      correct ? "border-[#14c877] bg-[#14c877] text-[#06140d]" : "border-white/15 text-white/60 hover:border-white/30"
                    }`}
                  >
                    {correct ? <Check className="h-5 w-5" /> : LETTERS[i]}
                  </button>
                  <TextInput
                    aria-label={`Option ${LETTERS[i]}`}
                    value={option}
                    maxLength={OPTION_MAX}
                    invalid={Boolean(shown[`options.${i}`])}
                    onChange={(value) => set({ options: draft.options.map((o, j) => (j === i ? value : o)) })}
                    placeholder={`Option ${LETTERS[i]}`}
                  />
                  {draft.options.length > 2 ? (
                    <button
                      type="button"
                      aria-label={`Remove option ${LETTERS[i]}`}
                      onClick={() =>
                        set({
                          options: draft.options.filter((_, j) => j !== i),
                          correctIndex: draft.correctIndex === i ? 0 : draft.correctIndex > i ? draft.correctIndex - 1 : draft.correctIndex,
                        })
                      }
                      className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                {shown[`options.${i}`] ? <p className="pl-[52px] text-[13px] text-[#ff7a80]">{shown[`options.${i}`]}</p> : null}
              </div>
            );
          })}
          {draft.options.length < LETTERS.length ? (
            <button
              type="button"
              onClick={() => set({ options: [...draft.options, ""] })}
              className="flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-[#a99bff] transition hover:bg-white/5"
            >
              <Plus className="h-4 w-4" /> Add option {LETTERS[draft.options.length]}
            </button>
          ) : null}
        </fieldset>

        <Field label="Difficulty">
          <Segmented label="Difficulty" value={draft.difficulty} options={DIFFICULTIES} onChange={(difficulty) => set({ difficulty })} />
        </Field>

        <Stepper
          label="Time to answer"
          value={draft.seconds}
          min={limits.secondsMin}
          max={limits.secondsMax}
          step={5}
          suffix="sec"
          onChange={(seconds) => set({ seconds })}
        />
      </div>
    </Sheet>
  );
}
