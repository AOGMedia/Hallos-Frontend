"use client";

import Link from "next/link";
import { ArrowUpRight, Clock, Loader2, Wallet } from "lucide-react";
import { formatMoney, formatPoints } from "../../lib/draft";
import type { PrizeWinner, Prizes } from "../api";

/**
 * Prize money on the results screen: what you won (or that it's on its way),
 * and for the host, where their money went. Amounts are what reached the
 * wallet; points are the prize as it was set.
 */

/** "+4 MP" next to a winner's name. */
export function PrizeChip({ winner, short }: { winner?: PrizeWinner; short: string }) {
  if (!winner) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-[#ffb020]/15 px-2 py-0.5 text-xs font-bold text-[#ffb020]" data-testid="prize-chip">
      +{formatPoints(winner.points, short)}
    </span>
  );
}

/** Inside "Your finish": your prize, or that it's being paid. */
export function MyPrize({ prizes, short, gaveUp = false }: { prizes?: Prizes; short: string; gaveUp?: boolean }) {
  if (!prizes || prizes.status === "none") return null;
  if (prizes.status === "pending" && (prizes.delayed || gaveUp)) {
    return (
      <p className="mt-4 flex items-start gap-2 rounded-2xl bg-white/15 px-4 py-3 text-left text-sm font-medium" role="status" data-testid="prizes-delayed">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {prizes.delayed
          ? "The prizes are taking longer than usual. We’re retrying on our side, and winners get an email once it’s paid."
          : "The prizes are on their way. Check your wallet in a few minutes."}
      </p>
    );
  }
  if (prizes.status === "pending") {
    return (
      <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Working out the prizes…
      </p>
    );
  }
  const mine = prizes.mine;
  if (!mine) return null;
  return (
    <div className="mt-4 rounded-2xl bg-white p-4 text-left text-[#121726]" data-testid="my-prize">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#6a57e5]">You won</p>
      <p className="mt-0.5 text-2xl font-extrabold tabular-nums">{formatMoney(mine.amount, mine.currency)}</p>
      <p className="text-sm text-[#4b5168]">{formatPoints(mine.points, short)} · it&apos;s in your Hallos wallet</p>
      <Link
        href="/dashboard/wallet"
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#6a57e5] px-4 text-sm font-semibold text-white hover:bg-[#5a48d4]"
      >
        <Wallet className="h-4 w-4" aria-hidden /> Open wallet
      </Link>
    </div>
  );
}

const HOST_LINE = { leftover: "Unused rewards back to you", fees: "Your share of the entry fees" } as const;

/** The host's own payout: prizes paid, rewards back, entry fees. */
export function HostPayout({ prizes, gaveUp = false }: { prizes?: Prizes; gaveUp?: boolean }) {
  if (!prizes?.host || prizes.status === "none") return null;
  const summary = prizes.summary;
  const slow = prizes.status === "pending" && (prizes.delayed || gaveUp);
  return (
    <section className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5" aria-labelledby="host-payout" data-testid="host-payout">
      <h2 id="host-payout" className="flex items-center gap-2 text-sm font-semibold text-white/80">
        <Wallet className="h-4 w-4 text-primary" aria-hidden /> Your payout
      </h2>
      {slow ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-[#ffc85c]" role="status">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {prizes.delayed
            ? "The payout is delayed. We’re retrying automatically and our team has been told. Nothing is lost."
            : "Paying out. It can take a few minutes; check your wallet shortly."}
        </p>
      ) : prizes.status === "pending" || !summary ? (
        <p className="mt-3 inline-flex items-center gap-2 text-sm text-white/70" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Paying out now…
        </p>
      ) : (
        <>
          <dl className="mt-3 space-y-2.5 text-[15px]">
            <Row
              label={summary.winners ? `Prizes to ${summary.winners} winner${summary.winners === 1 ? "" : "s"}` : "Nobody won a prize"}
              value={formatMoney(summary.prizes, summary.currency)}
              muted
            />
            {prizes.host.map((l) =>
              l.kind === "leftover" || l.kind === "fees" ? <Row key={`${l.kind}-${l.currency}`} label={HOST_LINE[l.kind]} value={`+${formatMoney(l.amount, l.currency)}`} /> : null
            )}
          </dl>
          <Link href="/dashboard/wallet" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">
            See it in your wallet <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Link>
        </>
      )}
    </section>
  );
}

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-white/65">{label}</dt>
      <dd className={`font-bold tabular-nums ${muted ? "text-white/80" : "text-[#14c877]"}`}>{value}</dd>
    </div>
  );
}
