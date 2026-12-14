"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Wallet } from "lucide-react";
import { QuizApiError, type Currency } from "../api";
import { formatMoney } from "../lib/draft";
import { success, tap } from "../lib/haptics";
import { PrimaryButton, Segmented, Sheet } from "../components/ui";
import { contestantApi, type JoinAllResult, type ShowPage } from "./api";

/**
 * Joining every upcoming episode of a show in one go. Paid episodes come out
 * of the wallet together (a card checkout per episode would be a poor
 * experience); anyone who'd rather pay by card registers episode by episode.
 */
export function JoinAllSheet({ show, onClose, onJoined }: { show: ShowPage; onClose: () => void; onJoined: (result: JoinAllResult) => void }) {
  const fees = show.joinAll.fees;
  const paid = Boolean(fees);
  const needsTeam = show.kind === "competition";
  const [currency, setCurrency] = useState<Currency>(show.currency);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shortfall, setShortfall] = useState<{ amount: number; currency: Currency } | null>(null);
  const count = show.joinAll.count;

  const submit = async () => {
    setBusy(true);
    setError(null);
    setShortfall(null);
    try {
      const result = await contestantApi.registerAll(show.id, { ...(paid ? { currency } : {}), ...(needsTeam && teamId ? { teamId } : {}) });
      success();
      onJoined(result);
    } catch (e) {
      if (e instanceof QuizApiError && e.status === 402 && typeof e.details?.shortfall === "number") {
        setShortfall({ amount: e.details.shortfall as number, currency });
      }
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  const episodes = `${count} ${count === 1 ? "episode" : "episodes"}`;
  const label = paid ? `Pay ${formatMoney(fees![currency].amount, currency)} from wallet` : `Join ${episodes} free`;

  return (
    <Sheet
      title="Join every episode"
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} disabled={needsTeam && !teamId} onClick={submit}>
          {label}
        </PrimaryButton>
      }
    >
      <div className="space-y-6 pt-1">
        <p className="text-sm leading-relaxed text-white/60">
          You’ll be registered for the next {episodes} of {show.title}. Episodes you’re already in are left as they are.
        </p>

        {needsTeam ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-white/90">Your team for the season</legend>
            <div role="radiogroup" aria-label="Your team" className="space-y-2">
              {show.teams.map((team) => {
                const selected = team.id === teamId;
                return (
                  <button
                    key={team.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      tap();
                      setTeamId(team.id);
                    }}
                    className={`flex min-h-[56px] w-full touch-manipulation items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition active:scale-[0.99] motion-reduce:transform-none ${
                      selected ? "border-primary bg-primary/15" : "border-white/10 bg-[#0f1422] hover:border-white/20"
                    }`}
                  >
                    <span
                      aria-hidden
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      style={{ backgroundColor: team.colour }}
                    >
                      {team.badge}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{team.name}</span>
                    {selected ? <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        {paid ? (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium text-white/90">Pay in</p>
              <Segmented<Currency>
                label="Pay in"
                value={currency}
                onChange={(next) => {
                  setCurrency(next);
                  setShortfall(null);
                  setError(null);
                }}
                options={(["NGN", "USD"] as const).map((c) => ({ value: c, label: formatMoney(fees![c].amount, c), hint: c === "NGN" ? "Naira" : "Dollars" }))}
              />
            </div>
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/50">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Paid from your wallet in one go. Each fee is held until its episode ends, and you get it back if that episode is cancelled.
            </p>
          </>
        ) : null}

        {error ? (
          <div role="alert" className="space-y-2 rounded-2xl bg-[#f5313b]/10 px-4 py-3 text-sm text-[#ff7a80]">
            <p>{error}</p>
            {shortfall ? (
              <Link href="/dashboard/wallet" className="inline-flex min-h-10 items-center font-semibold text-white underline underline-offset-4">
                Top up {formatMoney(shortfall.amount, shortfall.currency)}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
