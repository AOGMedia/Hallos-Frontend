import type { Draft, QuizClass, QuizConfig } from "../../api";

/** What every builder step gets: the draft, a way to change it, and the problems to show. */
export interface StepProps {
  draft: Draft;
  change: (patch: Partial<Draft>) => void;
  config: QuizConfig;
  /** field → message, only once the host has tried to move on or submit. */
  errors: Record<string, string>;
  /** The saved quiz, when there is one. */
  quiz: QuizClass | null;
}
