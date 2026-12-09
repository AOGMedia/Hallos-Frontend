"use client";

import { AlertCircle, CheckCircle2, ChevronRight } from "lucide-react";
import { formatMoney, formatPoints, formatWhen, pointsToMoney, rewardPoints, STEPS, type Problem, type StepKey } from "../../lib/draft";
import { surface } from "../ui";
import type { StepProps } from "./types";

export function ReviewStep({
  draft,
  config,
  problems,
  goTo,
  readOnly = false,
}: StepProps & { problems: Problem[]; goTo: (step: StepKey) => void; readOnly?: boolean }) {
  const total = rewardPoints(draft);
  const rows: Array<{ step: StepKey; label: string; value: string }> = [
    { step: "basics", label: "Title", value: draft.title.trim() || "Not set" },
    { step: "format", label: "Type", value: draft.kind === "competition" ? `Competition, ${draft.teams.length} teams` : "Standard" },
    { step: "format", label: "Starts", value: formatWhen(draft.startsAt) },
    { step: "format", label: "Length", value: `${draft.durationMinutes} min, up to ${draft.maxContestants} contestants` },
    { step: "format", label: "Entry", value: draft.pricePoints > 0 ? formatPoints(draft.pricePoints, config.pointsShort) : "Free" },
    { step: "questions", label: "Questions", value: String(draft.questions.length) },
    {
      step: "rewards",
      label: "Rewards",
      value: total > 0 ? `${formatPoints(total, config.pointsShort)} (${formatMoney(pointsToMoney(total, draft.currency, config), draft.currency)})` : "None",
    },
  ];

  return (
    <div className="space-y-6">
      {readOnly ? null : problems.length ? (
        <section className={`${surface} p-5`} aria-labelledby="qc-todo">
          <h3 id="qc-todo" className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <AlertCircle className="h-5 w-5 text-[#ffc85c]" aria-hidden /> Before you submit
          </h3>
          <ul className="mt-3 space-y-1">
            {problems.map((p, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => goTo(p.step)}
                  className="flex min-h-11 w-full touch-manipulation items-center justify-between gap-3 rounded-xl px-2 text-left text-sm text-white/80 transition hover:bg-white/5"
                >
                  <span>{p.message}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className={`${surface} flex items-start gap-3 p-5`}>
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#4fe3a0]" aria-hidden />
          <div>
            <p className="text-[15px] font-semibold text-white">Ready for review</p>
            <p className="mt-1 text-sm text-white/55">
              Our team checks every quiz class, usually within a day. Once approved, the rewards are held from your wallet and contestants can
              join.
            </p>
          </div>
        </section>
      )}

      <section className={`${surface} divide-y divide-white/[0.06] px-5`} aria-label="Summary">
        {rows.map((row) =>
          readOnly ? (
            <div key={row.label} className="flex min-h-[52px] items-center justify-between gap-4 py-3">
              <span className="text-sm text-white/55">{row.label}</span>
              <span className="truncate text-right text-[15px] text-white">{row.value}</span>
            </div>
          ) : (
            <button
              key={row.label}
              type="button"
              onClick={() => goTo(row.step)}
              className="flex min-h-[52px] w-full touch-manipulation items-center justify-between gap-4 py-3 text-left"
            >
              <span className="text-sm text-white/55">{row.label}</span>
              <span className="flex min-w-0 items-center gap-2 text-right text-[15px] text-white">
                <span className="truncate">{row.value}</span>
                <span className="sr-only">, edit in {STEPS.find((s) => s.key === row.step)?.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/35" aria-hidden />
              </span>
            </button>
          ),
        )}
      </section>
    </div>
  );
}
