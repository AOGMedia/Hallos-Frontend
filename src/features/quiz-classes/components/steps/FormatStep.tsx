"use client";

import { Plus, Trash2 } from "lucide-react";
import type { Team } from "../../api";
import { fromLocalInput, initials, TEAM_COLOURS, toLocalInput } from "../../lib/draft";
import { Field, Segmented, Stepper, TextInput, Toggle, surface } from "../ui";
import type { StepProps } from "./types";
import { MpHelpButton, PriceInMoney } from "../MpGuide";

const COLOUR_NAMES = ["Purple", "Blue", "Green", "Red", "Amber", "Sky", "Pink", "Violet"];

export function FormatStep({ draft, change, config, errors, quiz }: StepProps) {
  const { limits } = config;
  const paid = draft.pricePoints > 0;
  const approved = quiz?.status === "awaiting_funds" || quiz?.status === "open";

  const setTeam = (i: number, patch: Partial<Team>) => change({ teams: draft.teams.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const addTeam = () => {
    const used = new Set(draft.teams.map((t) => t.colour.toLowerCase()));
    const colour = TEAM_COLOURS.find((c) => !used.has(c)) ?? TEAM_COLOURS[draft.teams.length % TEAM_COLOURS.length];
    change({ teams: [...draft.teams, { name: "", badge: "", colour, cap: null }] });
  };

  // An approved quiz can move to 1 hour from now (the server's rule); a new one needs the review notice.
  const minStart = toLocalInput(new Date(Date.now() + (approved ? 1 : limits.noticeHours) * 3600_000).toISOString());

  return (
    <div className="space-y-6">
      <section className={`${surface} space-y-5 p-5`}>
        <Field label="Type of quiz">
          <Segmented
            label="Type of quiz"
            value={draft.kind}
            onChange={(kind) => change({ kind })}
            options={[
              { value: "standard", label: "Standard", hint: "Everyone plays for themselves" },
              { value: "competition", label: "Competition", hint: "Teams play against each other" },
            ]}
          />
        </Field>
        <Field
          label="Starts"
          htmlFor="qc-start"
          error={errors.startsAt}
          hint={approved ? "You can move the time without a new review, to as soon as 1 hour from now." : `At least ${limits.noticeHours} hours from now, so there’s time to review it.`}
        >
          <TextInput
            id="qc-start"
            type="datetime-local"
            min={minStart}
            value={toLocalInput(draft.startsAt)}
            onChange={(value) => change({ startsAt: fromLocalInput(value) })}
            invalid={Boolean(errors.startsAt)}
            className="[color-scheme:dark]"
          />
        </Field>
        <div className="divide-y divide-white/[0.06]">
          <Stepper label="Length" value={draft.durationMinutes} min={10} max={limits.liveMaxMinutes} step={5} suffix="min" onChange={(durationMinutes) => change({ durationMinutes })} />
          <Stepper
            label="Most contestants"
            value={draft.maxContestants}
            min={2}
            max={limits.contestantsMax}
            step={10}
            onChange={(maxContestants) => change({ maxContestants })}
          />
        </div>
      </section>

      <section className={`${surface} space-y-2 p-5`}>
        <h3 className="text-[15px] font-semibold text-white">Entry</h3>
        <Toggle
          label="Paid entry"
          hint={paid ? `Contestants pay ${config.pointsName} to join.` : "Free for everyone."}
          checked={paid}
          onChange={(on) => change({ pricePoints: on ? Math.max(limits.priceMin, 1) : 0 })}
        />
        {paid ? (
          <>
            <Stepper
              label="Price"
              value={draft.pricePoints}
              min={limits.priceMin}
              max={limits.priceMax}
              step={1}
              decimals={2}
              suffix={config.pointsShort}
              onChange={(pricePoints) => change({ pricePoints })}
            />
            {errors.pricePoints ? <p className="text-[13px] text-[#ff7a80]">{errors.pricePoints}</p> : null}
            <PriceInMoney config={config} points={draft.pricePoints} currency={draft.currency} />
          </>
        ) : null}
        <MpHelpButton config={config} currency={draft.currency} />
      </section>

      <section className={`${surface} space-y-2 p-5`}>
        <h3 className="text-[15px] font-semibold text-white">Scoring</h3>
        <p className="text-[13px] text-white/50">Points a contestant earns for a right answer. These are game pts for the leaderboard, not {config.pointsShort}.</p>
        <div className="divide-y divide-white/[0.06]">
          {(["easy", "medium", "hard"] as const).map((level) => (
            <Stepper
              key={level}
              label={`${level[0].toUpperCase()}${level.slice(1)} question`}
              value={draft.points[level]}
              min={1}
              max={limits.pointsMax}
              suffix="pts"
              onChange={(value) => change({ points: { ...draft.points, [level]: value } })}
            />
          ))}
        </div>
        <div className="border-t border-white/[0.06] pt-2">
          <Toggle
            label="Take turns"
            hint="You pick who answers, one contestant at a time."
            checked={draft.turnMode}
            onChange={(turnMode) => change({ turnMode })}
          />
          {draft.turnMode ? (
            <Stepper label="Time to answer once picked" value={draft.answerSeconds} min={3} max={60} suffix="sec" onChange={(answerSeconds) => change({ answerSeconds })} />
          ) : null}
        </div>
      </section>

      {draft.kind === "competition" ? (
        <section className={`${surface} space-y-4 p-5`} aria-labelledby="qc-teams">
          <div>
            <h3 id="qc-teams" className="text-[15px] font-semibold text-white">
              Teams
            </h3>
            <p className="text-[13px] text-white/50">
              From 2 to {limits.teamsMax} teams. Each gets its own join link once approved.
            </p>
          </div>
          {errors.teams ? <p className="text-[13px] text-[#ff7a80]">{errors.teams}</p> : null}
          <ul className="space-y-3">
            {draft.teams.map((team, i) => (
              <li key={team.id ?? `new-${i}`} className="space-y-3 rounded-2xl bg-[#0f1422] p-3.5">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: team.colour }}
                  >
                    {team.badge || initials(team.name)}
                  </span>
                  <TextInput
                    aria-label={`Team ${i + 1} name`}
                    value={team.name}
                    maxLength={60}
                    placeholder={`Team ${i + 1}`}
                    invalid={Boolean(errors[`teams.${i}.name`])}
                    onChange={(name) => setTeam(i, { name })}
                  />
                  <button
                    type="button"
                    aria-label={`Remove team ${i + 1}`}
                    onClick={() => change({ teams: draft.teams.filter((_, j) => j !== i) })}
                    className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {errors[`teams.${i}.name`] ? <p className="text-[13px] text-[#ff7a80]">{errors[`teams.${i}.name`]}</p> : null}
                <div className="grid max-w-sm grid-cols-8 gap-2" role="radiogroup" aria-label={`Team ${i + 1} colour`}>
                  {TEAM_COLOURS.map((colour, c) => (
                    <button
                      key={colour}
                      type="button"
                      role="radio"
                      aria-checked={team.colour.toLowerCase() === colour}
                      aria-label={COLOUR_NAMES[c] ?? colour}
                      onClick={() => setTeam(i, { colour })}
                      className={`aspect-square w-full touch-manipulation rounded-full transition ${team.colour.toLowerCase() === colour ? "ring-2 ring-white ring-offset-2 ring-offset-[#0f1422]" : ""}`}
                      style={{ backgroundColor: colour }}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {draft.teams.length < limits.teamsMax ? (
            <button
              type="button"
              onClick={addTeam}
              className="flex min-h-12 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 text-sm font-medium text-[#a99bff] transition hover:border-primary/60"
            >
              <Plus className="h-4 w-4" /> Add a team
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
