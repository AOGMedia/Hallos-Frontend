"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeftRight, HelpCircle, Lock, Ticket, Trophy } from "lucide-react";
import type { Currency, QuizConfig } from "../api";
import { formatMoney, formatPoints } from "../lib/draft";
import { Sheet, surface } from "./ui";

/**
 * What Morgan Points (MP) are, for hosts: what one is worth, where entry fees
 * and prizes go, and that game scores ("pts") are not money. Every number
 * comes from the admin settings via /config.
 */
export function MpExplainer({ config, currency, compact = false }: { config: QuizConfig; currency: Currency; compact?: boolean }) {
  const { pointsName, pointsShort: mp } = config;
  const entryShare = config.fees?.entry ?? null;
  const rewardFee = config.fees?.rewards ?? 0;
  const other: Currency = currency === "NGN" ? "USD" : "NGN";
  return (
    <div className="space-y-4" data-testid="mp-explainer">
      {compact ? null : (
        <div>
          <h3 className="text-[15px] font-semibold text-white">How {pointsName} work</h3>
          <p className="mt-0.5 text-[13px] text-white/55">
            {pointsName} ({mp}) are how quiz prices and prizes are counted. They are real money: every {mp} has a fixed value.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2" aria-label={`What 1 ${mp} is worth`}>
        <Rate mp={mp} amount={formatMoney(config.pointValue[currency], currency)} strong />
        <Rate mp={mp} amount={formatMoney(config.pointValue[other], other)} />
      </div>

      <ul className="space-y-3">
        <Point icon={Ticket} title="Entry fees">
          Contestants pay the price in {mp}, from their wallet or by card.
          {entryShare !== null && entryShare > 0
            ? ` After the quiz, you get the fees minus the Hallos share of ${entryShare}%.`
            : " After the quiz, the fees go to you."}
        </Point>
        <Point icon={Lock} title="Prizes are held, not spent">
          When we approve the quiz, the most your prizes can cost is held from your wallet in {currency === "NGN" ? "naira" : "dollars"}. You can’t
          spend that amount until the quiz ends.
        </Point>
        <Point icon={Trophy} title="Winners are paid after it ends">
          Winners get their prizes in their wallets{rewardFee > 0 ? `, minus a ${rewardFee}% Hallos fee` : ""}. Whatever nobody wins comes back to
          you. If the quiz is cancelled, all of it comes back.
        </Point>
        <Point icon={ArrowLeftRight} title={`Game scores aren’t ${mp}`}>
          In the quiz room, right answers earn pts for the leaderboard. Pts are only for ranking and have no money value.
        </Point>
      </ul>
    </div>
  );
}

/** "10 MP = ₦14,000.00 per contestant · you keep ₦11,200.00" under the price. */
export function PriceInMoney({ config, points, currency }: { config: QuizConfig; points: number; currency: Currency }) {
  const each = points * config.pointValue[currency];
  const share = config.fees?.entry ?? 0;
  const keep = Math.floor(each * (100 - share)) / 100;
  return (
    <p className="text-[13px] text-white/55" data-testid="price-in-money">
      {formatPoints(points, config.pointsShort)} = <span className="font-semibold text-white/85">{formatMoney(each, currency)}</span> per contestant
      {share > 0 ? (
        <>
          {" "}
          · you get <span className="font-semibold text-white/85">{formatMoney(keep, currency)}</span> after the {share}% Hallos share
        </>
      ) : null}
    </p>
  );
}

/** A small "What is MP?" link that opens the explainer in a sheet. */
export function MpHelpButton({ config, currency }: { config: QuizConfig; currency: Currency }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 touch-manipulation items-center gap-1.5 text-[13px] font-semibold text-[#a99bff] underline-offset-4 hover:underline"
      >
        <HelpCircle className="h-4 w-4" aria-hidden /> What is {config.pointsShort}?
      </button>
      {open ? (
        <Sheet title={`How ${config.pointsName} work`} onClose={() => setOpen(false)}>
          <MpExplainer config={config} currency={currency} compact />
        </Sheet>
      ) : null}
    </>
  );
}

/** The explainer as a card, for the top of the Rewards step. */
export function MpCard({ config, currency }: { config: QuizConfig; currency: Currency }) {
  return (
    <section className={`${surface} p-5`} aria-label={`How ${config.pointsName} work`}>
      <MpExplainer config={config} currency={currency} />
    </section>
  );
}

function Rate({ mp, amount, strong = false }: { mp: string; amount: string; strong?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold tabular-nums ${
        strong ? "bg-primary text-white" : "bg-white/[0.07] text-white/80"
      }`}
    >
      1 {mp} = {amount}
    </span>
  );
}

function Point({ icon: Icon, title, children }: { icon: typeof Ticket; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-[#a99bff]">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-white">{title}</span>
        <span className="block text-[13px] leading-relaxed text-white/60">{children}</span>
      </span>
    </li>
  );
}
