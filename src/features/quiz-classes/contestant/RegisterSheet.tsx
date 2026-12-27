"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CreditCard, Wallet } from "lucide-react";
import { QuizApiError, type Currency } from "../api";
import { formatMoney } from "../lib/draft";
import { success, tap } from "../lib/haptics";
import { PrimaryButton, Segmented, Sheet } from "../components/ui";
import { contestantApi, type QuizPage, type RegisterResult } from "./api";
import { checkoutDestination } from "@/lib/payments/checkout";

type PayMethod = "wallet" | "card";

/**
 * Registering for one quiz: pick a team (competitions), then pay from the
 * wallet or by card in naira or dollars, or just join a free quiz. Card
 * payments leave for the gateway's checkout and come back to the quiz page.
 */
export function RegisterSheet({
  quiz,
  teamToken,
  onClose,
  onRegistered,
}: {
  quiz: QuizPage;
  teamToken: string | null;
  onClose: () => void;
  onRegistered: (result: Extract<RegisterResult, { status: "confirmed" }>) => void;
}) {
  const paid = quiz.pricePoints > 0 && Boolean(quiz.fees);
  const [teamId, setTeamId] = useState<string | null>(quiz.joiningTeam?.id ?? null);
  const [currency, setCurrency] = useState<Currency>(quiz.currency);
  const [method, setMethod] = useState<PayMethod>("wallet");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shortfall, setShortfall] = useState<{ amount: number; currency: Currency } | null>(null);

  const fee = paid ? quiz.fees![currency] : null;
  const cardOk = fee?.card ?? true;
  const needsTeam = quiz.kind === "competition";
  const chosenTeam = quiz.teams.find((t) => t.id === teamId) ?? null;
  const viaLink = Boolean(teamToken && quiz.joiningTeam && teamId === quiz.joiningTeam.id);
  const ready = (!needsTeam || chosenTeam) && (!paid || method === "wallet" || cardOk);

  const submit = async () => {
    setBusy(true);
    setError(null);
    setShortfall(null);
    try {
      const result = await contestantApi.register(quiz.id, {
        ...(paid ? { method, currency } : {}),
        ...(needsTeam ? (viaLink ? { teamToken: teamToken! } : { teamId: teamId! }) : {}),
      });
      if (result.status === "checkout") {
        // Off to the gateway; it sends them back to this page. Whop opens embedded on our own page.
        const destination =
          result.gateway === "whop" && result.whop
            ? checkoutDestination(
                { gateway: "whop", authorizationUrl: result.url, ...result.whop },
                { title: quiz.title, total: result.whop.total, currency },
              )
            : result.url;
        window.location.assign(destination ?? result.url);
        return;
      }
      success();
      onRegistered(result);
    } catch (e) {
      if (e instanceof QuizApiError && e.status === 402 && typeof e.details?.shortfall === "number") {
        setShortfall({ amount: e.details.shortfall as number, currency });
      }
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  const label = (() => {
    if (!paid) return needsTeam && chosenTeam ? `Join ${chosenTeam.name}` : "Register for free";
    const amount = formatMoney(fee!.amount, currency);
    return method === "card" ? `Pay ${amount} by card` : `Pay ${amount} from wallet`;
  })();

  return (
    <Sheet
      title={needsTeam ? "Join a team" : paid ? "Register" : "Register for this quiz"}
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} disabled={!ready} onClick={submit}>
          {label}
        </PrimaryButton>
      }
    >
      <div className="space-y-6 pt-1">
        <p className="text-sm leading-relaxed text-white/60">{quiz.title}</p>

        {needsTeam ? (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-white/90">Your team</legend>
            <div role="radiogroup" aria-label="Your team" className="space-y-2">
              {quiz.teams.map((team) => {
                const full = team.cap != null && team.members >= team.cap;
                const selected = team.id === teamId;
                return (
                  <button
                    key={team.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={full}
                    onClick={() => {
                      tap();
                      setTeamId(team.id);
                    }}
                    className={`flex min-h-[56px] w-full touch-manipulation items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-40 motion-reduce:transform-none ${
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
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-white">{team.name}</span>
                      <span className="block text-xs text-white/50">
                        {full ? "Full" : `${team.members} joined${team.cap != null ? ` of ${team.cap}` : ""}`}
                        {quiz.joiningTeam?.id === team.id ? " · Your invite" : ""}
                      </span>
                    </span>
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
                options={(["NGN", "USD"] as const).map((c) => ({ value: c, label: formatMoney(quiz.fees![c].amount, c), hint: c === "NGN" ? "Naira" : "Dollars" }))}
              />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-white/90">Pay with</p>
              <div role="radiogroup" aria-label="Pay with" className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: "wallet", label: "Wallet", hint: "Instant", Icon: Wallet, disabled: false },
                    { value: "card", label: "Card", hint: cardOk ? (currency === "NGN" ? "Paystack" : "Stripe") : "Too small for a card", Icon: CreditCard, disabled: !cardOk },
                  ] as const
                ).map(({ value, label: text, hint, Icon, disabled }) => {
                  const selected = method === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={disabled}
                      onClick={() => {
                        tap();
                        setMethod(value);
                        setShortfall(null);
                        setError(null);
                      }}
                      className={`flex min-h-[64px] touch-manipulation items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition active:scale-[0.99] disabled:opacity-40 motion-reduce:transform-none ${
                        selected ? "border-primary bg-primary/15" : "border-white/10 bg-[#0f1422] hover:border-white/20"
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0 text-white/70" aria-hidden />
                      <span>
                        <span className="block text-[15px] font-semibold text-white">{text}</span>
                        <span className="block text-xs text-white/50">{hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[13px] leading-relaxed text-white/45">
              Your fee is held until the quiz ends. If the quiz is cancelled, you get it all back.
            </p>
          </>
        ) : null}

        {error ? (
          <div role="alert" className="space-y-2 rounded-2xl bg-[#f5313b]/10 px-4 py-3 text-sm text-[#ff7a80]">
            <p>{error}</p>
            {shortfall ? (
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                <Link href="/dashboard/wallet" className="inline-flex min-h-10 items-center font-semibold text-white underline underline-offset-4">
                  Top up {formatMoney(shortfall.amount, shortfall.currency)}
                </Link>
                {cardOk ? (
                  <button type="button" onClick={() => setMethod("card")} className="inline-flex min-h-10 items-center font-semibold text-white underline underline-offset-4">
                    Pay by card instead
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
