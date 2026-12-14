"use client";

import { Plus, Trash2 } from "lucide-react";
import { formatMoney, formatPoints, ordinal, pointsToMoney, rewardPoints } from "../../lib/draft";
import { MpCard } from "../MpGuide";
import { Field, Segmented, Stepper, surface } from "../ui";
import type { StepProps } from "./types";

export function RewardsStep({ draft, change, config, errors, quiz }: StepProps) {
  const { limits, pointsShort } = config;
  const { rewards } = draft;
  const setRewards = (patch: Partial<typeof rewards>) => change({ rewards: { ...rewards, ...patch } });
  const total = rewardPoints(draft);
  const cost = pointsToMoney(total, draft.currency, config);
  const balance = quiz && quiz.walletBalance.currency === draft.currency ? quiz.walletBalance.amount : null;
  const short = balance !== null && cost > balance;

  const addPlace = () => {
    const last = rewards.positions[rewards.positions.length - 1];
    const next = last ? Math.max(1, Math.floor(last / 2)) : 10;
    setRewards({ positions: [...rewards.positions, next] });
  };

  return (
    <div className="space-y-6">
      <MpCard config={config} currency={draft.currency} />

      <section className={`${surface} space-y-4 p-5`}>
        <Field label="You pay rewards in" hint={`Rewards are counted in ${config.pointsName}. We hold the cost from your wallet once the quiz is approved.`}>
          <Segmented
            label="Currency"
            value={draft.currency}
            onChange={(currency) => change({ currency })}
            options={[
              { value: "NGN", label: "Naira", hint: `1 ${pointsShort} = ${formatMoney(config.pointValue.NGN, "NGN")}` },
              { value: "USD", label: "Dollars", hint: `1 ${pointsShort} = ${formatMoney(config.pointValue.USD, "USD")}` },
            ]}
          />
        </Field>
      </section>

      <section className={`${surface} space-y-3 p-5`} aria-labelledby="qc-places">
        <div>
          <h3 id="qc-places" className="text-[15px] font-semibold text-white">
            Prizes for top places
          </h3>
          <p className="text-[13px] text-white/50">Up to {limits.prizePositionsMax} places. Each place wins no more than the one above it.</p>
        </div>
        {rewards.positions.length ? (
          <ul className="divide-y divide-white/[0.06]">
            {rewards.positions.map((points, i) => (
              <li key={i} className="py-1">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <Stepper
                      label={`${ordinal(i + 1)} place`}
                      value={points}
                      min={0}
                      max={limits.rewardTotalMax}
                      step={1}
                      decimals={2}
                      suffix={pointsShort}
                      onChange={(value) => setRewards({ positions: rewards.positions.map((p, j) => (j === i ? value : p)) })}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${ordinal(i + 1)} place`}
                    onClick={() => setRewards({ positions: rewards.positions.filter((_, j) => j !== i) })}
                    className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {errors[`rewards.positions.${i}`] ? <p className="pb-2 text-[13px] text-[#ff7a80]">{errors[`rewards.positions.${i}`]}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
        {rewards.positions.length < limits.prizePositionsMax ? (
          <button
            type="button"
            onClick={addPlace}
            className="flex min-h-12 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 text-sm font-medium text-[#a99bff] transition hover:border-primary/60"
          >
            <Plus className="h-4 w-4" /> Add {ordinal(rewards.positions.length + 1)} place
          </button>
        ) : null}
      </section>

      <section className={`${surface} p-5`}>
        <Stepper
          label="Every right answer"
          value={rewards.perCorrect}
          min={0}
          max={limits.rewardTotalMax}
          step={0.5}
          decimals={2}
          suffix={pointsShort}
          onChange={(perCorrect) => setRewards({ perCorrect })}
        />
        <p className="text-[13px] text-white/50">
          Paid to each contestant for each right answer
          {draft.questions.length ? `, up to ${formatPoints(rewards.perCorrect * draft.questions.length, pointsShort)} each` : ""}.
        </p>
        {draft.kind === "competition" ? (
          <div className="mt-3 border-t border-white/[0.06] pt-2">
            <Stepper
              label="Winning team’s pool"
              value={rewards.teamPool}
              min={0}
              max={limits.rewardTotalMax}
              step={1}
              decimals={2}
              suffix={pointsShort}
              onChange={(teamPool) => setRewards({ teamPool })}
            />
            <p className="text-[13px] text-white/50">Shared between the members of the team that wins.</p>
          </div>
        ) : null}
      </section>

      <section className={`${surface} space-y-2 p-5`} aria-live="polite" data-testid="reward-total">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-white/60">Most the rewards can cost</span>
          <span className="text-[20px] font-semibold tabular-nums text-white">{formatMoney(cost, draft.currency)}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3 text-[13px] text-white/50">
          <span>{formatPoints(total, pointsShort)}</span>
          {balance !== null ? (
            <span className={short ? "text-[#ffc85c]" : ""}>Wallet: {formatMoney(balance, draft.currency)}</span>
          ) : null}
        </div>
        {errors.rewards ? <p className="text-[13px] text-[#ff7a80]">{errors.rewards}</p> : null}
        {short ? (
          <p className="text-[13px] text-[#ffc85c]">Top up your wallet before the quiz is approved, so the rewards can be held.</p>
        ) : null}
        {total === 0 ? <p className="text-[13px] text-white/50">No rewards is fine too: the quiz can be just for fun.</p> : null}
      </section>
    </div>
  );
}
