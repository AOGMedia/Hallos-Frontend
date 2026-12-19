"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Check, Gift, Loader2, Wallet } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { QuizApiError, type Currency } from "../../api";
import { formatMoney } from "../../lib/draft";
import { success, tap } from "../../lib/haptics";
import { roomApi, type BoardPerson, type GiftCatalogue, type QuizGift } from "../api";
import { ArenaCard, ArenaHeading, CYAN, mainButton } from "./ArenaSheet";

/**
 * The host rewards players: pick one or more (the top 3 in one tap), then a
 * gift from the list or their own amount of points. Paid from the host's
 * wallet; each player gets the share the admin set, the rest is Hallos's fee.
 * Each player gets their own request and key, so a retry never pays twice.
 */

const CURRENCIES: Currency[] = ["NGN", "USD"];
const GOLD = "#ffc531";
const MEDAL: Record<number, string> = { 1: GOLD, 2: "#c9d3e6", 3: "#e0915a" };
const OWN = "custom";

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

const pts = (n: number, short: string) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${short}`;

/** What one point costs in each currency, read from the gift list (every gift is priced from it). */
function pointPrice(gifts: QuizGift[]): Record<Currency, number> | null {
  const g = gifts.find((x) => x.points >= 1) ?? gifts[0];
  if (!g || !g.points) return null;
  return { NGN: g.prices.NGN / g.points, USD: g.prices.USD / g.points };
}

type Outcome = { userId: number; ok: boolean; text?: string };

export const GiftPlayersSheet = memo(function GiftPlayersSheet({
  id,
  open,
  onClose,
  players,
  preselect = [],
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  /** Ranked players. Left out: the sheet loads the leaderboard when it opens. */
  players?: BoardPerson[];
  /** Who starts ticked, e.g. the top 3. */
  preselect?: number[];
}) {
  const [catalogue, setCatalogue] = useState<GiftCatalogue | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [chosen, setChosen] = useState<number[]>([]);
  const [code, setCode] = useState<string>("champion");
  const [own, setOwn] = useState("");
  const [sending, setSending] = useState(false);
  const [outcomes, setOutcomes] = useState<Outcome[] | null>(null);
  const [problem, setProblem] = useState<{ text: string; topUp: boolean } | null>(null);
  const [loaded, setLoaded] = useState<BoardPerson[] | null>(null);

  const load = useCallback(() => {
    setLoadError(false);
    roomApi
      .gifts(id)
      .then(setCatalogue)
      .catch(() => setLoadError(true));
    if (!players) {
      roomApi
        .leaderboard(id)
        .then((board) => setLoaded(board.people))
        .catch(() => setLoaded([]));
    }
  }, [id, players]);

  const preselectKey = preselect.join(",");
  useEffect(() => {
    if (!open) return;
    setProblem(null);
    setOutcomes(null);
    setChosen(preselectKey ? preselectKey.split(",").map(Number) : []);
    load();
  }, [open, load, preselectKey]);

  const list = players ?? loaded;
  const ranked = useMemo(() => [...(list ?? [])].sort((a, b) => a.rank - b.rank), [list]);
  const top3 = ranked.slice(0, 3).map((p) => p.userId);
  const short = catalogue?.pointsShort || "MP";
  const share = catalogue?.playerSharePercent ?? 80;
  const min = catalogue?.customMinPoints ?? 1;
  const max = catalogue?.customMaxPoints ?? 1000;
  const given = new Map((catalogue?.given ?? []).map((g) => [g.userId, g.points]));
  const gift = catalogue?.gifts.find((g) => g.code === code) ?? null;
  const ownPoints = Number(own);
  const ownValid = code === OWN && own.trim() !== "" && Number.isFinite(ownPoints) && ownPoints >= min && ownPoints <= max && Math.round(ownPoints * 100) === ownPoints * 100;
  const points = code === OWN ? (ownValid ? ownPoints : 0) : gift?.points ?? 0;
  const price = catalogue ? pointPrice(catalogue.gifts) : null;
  const total = (c: Currency) => (price ? Math.round(points * price[c] * chosen.length * 100) / 100 : 0);
  const payWith = catalogue ? [catalogue.currency, ...CURRENCIES.filter((c) => c !== catalogue.currency)].find((c) => (catalogue.balances[c] ?? 0) >= total(c)) ?? null : null;
  const shown: Currency = payWith ?? catalogue?.currency ?? "NGN";
  const each = Math.floor(points * share) / 100;
  const ready = chosen.length > 0 && points > 0 && !sending;
  const nameOf = (userId: number) => ranked.find((p) => p.userId === userId)?.name ?? "Player";

  const toggle = (userId: number) => {
    tap();
    setOutcomes(null);
    setChosen((c) => (c.includes(userId) ? c.filter((x) => x !== userId) : [...c, userId]));
  };

  const send = async () => {
    if (!ready) return;
    tap(12);
    setSending(true);
    setProblem(null);
    const results: Outcome[] = [];
    for (const userId of chosen) {
      try {
        const sent = await roomApi.giftPlayer(id, { to: userId, code, ...(code === OWN ? { points } : {}), idempotencyKey: newKey() });
        results.push({ userId, ok: true });
        setCatalogue((c) => (c ? { ...c, balances: sent.balances } : c));
      } catch (error) {
        const shortOfMoney = error instanceof QuizApiError && error.status === 402;
        results.push({ userId, ok: false, text: error instanceof Error ? error.message : "Didn't go through." });
        if (shortOfMoney) {
          setProblem({ text: "Your wallet ran out before every player got their gift.", topUp: true });
          break;
        }
      }
    }
    setOutcomes(results);
    setSending(false);
    if (results.some((r) => r.ok)) {
      success();
      // Fresh totals of what each player has been given.
      roomApi.gifts(id).then(setCatalogue).catch(() => {});
      // Keep the ones that failed ticked, so a retry is one tap.
      setChosen(results.filter((r) => !r.ok).map((r) => r.userId));
    }
  };

  const sentTo = outcomes?.filter((o) => o.ok).map((o) => nameOf(o.userId)) ?? [];

  return (
    <Sheet open={open} onClose={onClose} title="Gift players" icon={<Gift className="h-4 w-4 text-primary" aria-hidden />} mobileHeight="max-h-[88dvh]">
      <div className="px-4 pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="gift-players-sheet">
        <ArenaCard>
          <ArenaHeading tag="Reward your players" title="Gift your" accent="Stars" note="Paid from your wallet." />

          {(!catalogue || !list) && !loadError ? (
            <div className="flex items-center justify-center py-10 text-white/60" role="status" aria-label="Loading gifts">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
            </div>
          ) : !catalogue ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-white/70">Gifts didn&apos;t load.</p>
              <button type="button" onClick={load} className="min-h-11 rounded-full bg-white/10 px-5 text-sm font-semibold">
                Try again
              </button>
            </div>
          ) : catalogue.canGiftPlayers !== true ? (
            <p className="py-6 text-center text-sm text-white/65" data-testid="gift-players-closed">
              Gifting players opens while the quiz is live and after it ends.
            </p>
          ) : !ranked.length ? (
            <NoPlayers />
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">Who</p>
                {ranked.length > 1 ? (
                  <button
                    type="button"
                    data-testid="gift-top3"
                    onClick={() => {
                      tap();
                      setOutcomes(null);
                      setChosen(top3);
                    }}
                    className="rounded-full border px-3 py-1 text-xs font-bold"
                    style={{ borderColor: `${GOLD}88`, color: GOLD, backgroundColor: "rgba(255,197,49,0.08)" }}
                  >
                    {ranked.length >= 3 ? "The top 3" : `The top ${ranked.length}`}
                  </button>
                ) : null}
              </div>
              <ul className="-mx-1 flex max-h-48 flex-wrap gap-2 overflow-y-auto px-1 pb-1">
                {ranked.map((p) => {
                  const on = chosen.includes(p.userId);
                  const medal = MEDAL[p.rank];
                  const got = given.get(p.userId);
                  return (
                    <li key={p.userId}>
                      <button
                        type="button"
                        data-testid={`gift-player-${p.userId}`}
                        aria-pressed={on}
                        onClick={() => toggle(p.userId)}
                        className="flex min-h-11 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-left text-sm transition active:scale-[0.97] motion-reduce:transform-none"
                        style={{
                          borderColor: on ? CYAN : "rgba(110,140,255,0.22)",
                          backgroundColor: on ? "rgba(62,232,255,0.12)" : "rgba(255,255,255,0.04)",
                        }}
                      >
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold"
                          style={{ backgroundColor: medal ?? "rgba(255,255,255,0.1)", color: medal ? "#1b1240" : "#fff" }}
                        >
                          {on ? <Check className="h-4 w-4" aria-hidden /> : p.rank}
                        </span>
                        <span className="max-w-[9rem] truncate font-semibold">{p.name}</span>
                        {got ? (
                          <span className="rounded-full px-1.5 text-[11px] font-bold" style={{ color: GOLD, backgroundColor: "rgba(255,197,49,0.12)" }}>
                            🎁 {pts(got, short)}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">What</p>
              <div className="grid grid-cols-4 gap-2">
                {catalogue.gifts.map((g) => (
                  <button
                    key={g.code}
                    type="button"
                    data-testid={`gift-choice-${g.code}`}
                    aria-pressed={code === g.code}
                    onClick={() => {
                      tap();
                      setOutcomes(null);
                      setCode(g.code);
                    }}
                    className="flex flex-col items-center gap-0.5 rounded-2xl border px-1 py-2.5 transition active:scale-95 motion-reduce:transform-none"
                    style={{ borderColor: code === g.code ? CYAN : "rgba(255,255,255,0.08)", backgroundColor: code === g.code ? "rgba(62,232,255,0.1)" : "rgba(255,255,255,0.04)" }}
                  >
                    <span className="text-[26px] leading-none" aria-hidden>
                      {g.emoji}
                    </span>
                    <span className="text-[11px] font-semibold">{g.name}</span>
                    <span className="text-[10px] text-white/55">{pts(g.points, short)}</span>
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="gift-choice-custom"
                  aria-pressed={code === OWN}
                  onClick={() => {
                    tap();
                    setOutcomes(null);
                    setCode(OWN);
                  }}
                  className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border px-1 py-2.5 transition active:scale-95 motion-reduce:transform-none"
                  style={{ borderColor: code === OWN ? GOLD : "rgba(255,197,49,0.3)", backgroundColor: code === OWN ? "rgba(255,197,49,0.12)" : "rgba(255,197,49,0.04)" }}
                >
                  <span className="text-[22px] font-extrabold leading-none" style={{ color: GOLD }} aria-hidden>
                    {short}
                  </span>
                  <span className="text-[11px] font-semibold">Own amount</span>
                </button>
              </div>

              {code === OWN ? (
                <label className="mt-3 flex items-center gap-2 rounded-2xl border border-white/10 bg-black/25 px-4 focus-within:border-[#ffc531]">
                  <span className="sr-only">Amount in {catalogue.pointsName || short}</span>
                  <input
                    data-testid="gift-own-amount"
                    inputMode="decimal"
                    autoFocus
                    value={own}
                    onChange={(e) => {
                      setOutcomes(null);
                      setOwn(e.target.value.replace(/[^0-9.]/g, "").slice(0, 9));
                    }}
                    placeholder={`${min} to ${max.toLocaleString("en-US")}`}
                    className="min-h-12 min-w-0 flex-1 bg-transparent text-lg font-bold text-white placeholder:text-sm placeholder:font-normal placeholder:text-white/35 focus:outline-none"
                  />
                  <span className="font-bold" style={{ color: GOLD }}>
                    {short}
                  </span>
                </label>
              ) : null}
              {code === OWN && own.trim() && !ownValid ? (
                <p className="mt-1.5 text-xs text-amber-200">
                  Enter {min} to {max.toLocaleString("en-US")} {short}, with at most 2 decimals.
                </p>
              ) : null}

              <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3 text-sm" data-testid="gift-summary">
                {chosen.length && points ? (
                  <>
                    <p className="font-semibold">
                      {chosen.length === 1 ? nameOf(chosen[0]) : `${chosen.length} players`} {chosen.length === 1 ? "gets" : "each get"}{" "}
                      <span style={{ color: GOLD }}>{pts(each, short)}</span>
                    </p>
                    <p className="mt-0.5 text-white/60">
                      You pay {formatMoney(total(shown), shown)}
                      {chosen.length > 1 ? ` (${pts(points, short)} each)` : ""}
                    </p>
                  </>
                ) : (
                  <p className="text-white/60">{chosen.length ? "Choose a gift." : "Tap the players you want to reward."}</p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-white/60">
                <span className="flex min-w-0 items-center gap-1.5 truncate">
                  <Wallet className="h-4 w-4 shrink-0" aria-hidden />
                  {formatMoney(catalogue.balances.NGN ?? 0, "NGN")} · {formatMoney(catalogue.balances.USD ?? 0, "USD")}
                </span>
                <a href="/dashboard/wallet" target="_blank" rel="noopener" className="shrink-0 font-semibold text-primary">
                  Top up
                </a>
              </div>

              {problem ? (
                <div role="alert" className="mt-3 rounded-2xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
                  {problem.text}{" "}
                  {problem.topUp ? (
                    <a href="/dashboard/wallet" target="_blank" rel="noopener" className="font-semibold underline">
                      Top up your wallet
                    </a>
                  ) : null}
                </div>
              ) : null}
              {outcomes ? (
                <div role="status" data-testid="gift-outcome" className="mt-3 space-y-1 text-sm">
                  {sentTo.length ? (
                    <p className="flex items-center gap-1.5 font-semibold text-[#3ee39a]">
                      <Check className="h-4 w-4" aria-hidden /> Sent to {sentTo.join(", ")}
                    </p>
                  ) : null}
                  {outcomes
                    .filter((o) => !o.ok)
                    .map((o) => (
                      <p key={o.userId} className="text-red-200">
                        {nameOf(o.userId)}: {o.text}
                      </p>
                    ))}
                </div>
              ) : null}

              <button type="button" data-testid="gift-send" disabled={!ready} onClick={() => void send()} className={`${mainButton} mt-4 w-full`}>
                {sending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Gift className="h-5 w-5" aria-hidden />}
                {sending ? "Sending…" : chosen.length > 1 ? `Send to ${chosen.length} players` : "Send gift"}
              </button>
            </>
          )}
        </ArenaCard>
      </div>
    </Sheet>
  );
});

/** Nobody to gift yet: a small gift-box scene (SVG, nothing to download). */
function NoPlayers() {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center" data-testid="gift-no-players">
      <svg viewBox="0 0 96 80" className="h-16 w-auto" aria-hidden>
        <rect x="18" y="34" width="60" height="38" rx="6" fill="#6a57e5" />
        <rect x="14" y="24" width="68" height="14" rx="5" fill="#8b7bff" />
        <rect x="44" y="24" width="8" height="48" fill={GOLD} />
        <path d="M48 24 C38 8 24 14 32 24 Z M48 24 C58 8 72 14 64 24 Z" fill={GOLD} />
        <circle cx="12" cy="14" r="2.5" fill={CYAN} />
        <circle cx="86" cy="10" r="2" fill="#ff4f8b" />
      </svg>
      <p className="text-sm font-semibold">No players to gift yet</p>
      <p className="text-[13px] text-white/60">Players show here once they&apos;re in the quiz.</p>
    </div>
  );
}
