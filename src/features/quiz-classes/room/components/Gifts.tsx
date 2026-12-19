"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Gift, Loader2, Wallet } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { GiftBurst, type ShowingGift } from "@/features/live/getstream/components/GiftBurst";
import { QuizApiError, type Currency } from "../../api";
import { formatMoney } from "../../lib/draft";
import { tap, success } from "../../lib/haptics";
import { roomApi, type GiftCatalogue, type QuizGift } from "../api";
import { useRoom, useRoomStore } from "../store";

const CURRENCIES: Currency[] = ["NGN", "USD"];

/** The wallet that would pay: the quiz's currency first, else the other one. */
export function payingCurrency(gift: QuizGift, balances: Record<Currency, number>, quizCurrency: Currency): Currency | null {
  const order = [quizCurrency, ...CURRENCIES.filter((c) => c !== quizCurrency)];
  return order.find((c) => (balances[c] ?? 0) >= gift.prices[c]) ?? null;
}

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

/**
 * Gifts for the host. The catalogue loads when the sheet first opens, so the
 * room itself never waits on it. Each tap has its own key: a retry after a
 * dropped connection never charges twice.
 */
export const GiftSheet = memo(function GiftSheet({ id, open, onClose, hostName }: { id: string; open: boolean; onClose: () => void; hostName: string }) {
  const [catalogue, setCatalogue] = useState<GiftCatalogue | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ text: string; topUp: boolean } | null>(null);

  const load = useCallback(() => {
    setLoadError(false);
    roomApi
      .gifts(id)
      .then(setCatalogue)
      .catch(() => setLoadError(true));
  }, [id]);

  useEffect(() => {
    if (!open) return;
    setProblem(null);
    load();
  }, [open, load]);

  const send = async (gift: QuizGift) => {
    if (sending) return;
    tap(12);
    setProblem(null);
    setSending(gift.code);
    try {
      const result = await roomApi.sendGift(id, gift.code, newKey());
      success();
      setCatalogue((c) => (c ? { ...c, balances: result.balances } : c));
    } catch (error) {
      const short = error instanceof QuizApiError && error.status === 402;
      setProblem({ text: error instanceof Error ? error.message : "That gift didn't go through. Try again.", topUp: short });
    } finally {
      setSending(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Send ${hostName} a gift`} icon={<Gift className="h-4 w-4 text-primary" aria-hidden />} mobileHeight="max-h-[78dvh]">
      <div className="px-4 pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="gift-sheet">
        {!catalogue && !loadError ? (
          <div className="flex items-center justify-center py-12 text-white/60" role="status" aria-label="Loading gifts">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
          </div>
        ) : !catalogue ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-white/70">Gifts didn&apos;t load.</p>
            <button type="button" onClick={load} className="min-h-11 rounded-full bg-white/10 px-5 text-sm font-semibold">
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Wallet className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 text-sm">
                  <p className="text-[11px] uppercase tracking-wide text-white/50">Your wallet</p>
                  <p className="truncate font-semibold">
                    {formatMoney(catalogue.balances.NGN ?? 0, "NGN")}
                    <span className="mx-1.5 text-white/30">·</span>
                    {formatMoney(catalogue.balances.USD ?? 0, "USD")}
                  </p>
                </div>
              </div>
              <a href="/dashboard/wallet" target="_blank" rel="noopener" className="shrink-0 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white active:scale-95">
                Top up
              </a>
            </div>

            {problem ? (
              <div role="alert" className={`mb-4 rounded-2xl px-4 py-3 text-sm ${problem.topUp ? "bg-amber-400/10 text-amber-100" : "bg-red-500/10 text-red-200"}`}>
                {problem.text}
                {problem.topUp ? (
                  <>
                    {" "}
                    <a href="/dashboard/wallet" target="_blank" rel="noopener" className="font-semibold underline">
                      Top up your wallet
                    </a>{" "}
                    and come back. The quiz keeps going here.
                  </>
                ) : null}
              </div>
            ) : null}

            {!catalogue.canGift ? (
              <p className="py-6 text-center text-sm text-white/60">Gifts open while the quiz is live.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {catalogue.gifts.map((gift) => {
                  const currency = payingCurrency(gift, catalogue.balances, catalogue.currency);
                  const shown = currency ?? catalogue.currency;
                  const price = formatMoney(gift.prices[shown], shown);
                  return (
                    <button
                      key={gift.code}
                      type="button"
                      disabled={sending !== null}
                      onClick={() => void send(gift)}
                      aria-label={`Send ${gift.name} for ${price}`}
                      className={`relative flex flex-col items-center gap-1 rounded-2xl border px-1 py-3 transition active:scale-95 disabled:cursor-wait ${
                        currency ? "border-white/10 bg-white/5 hover:border-primary/60" : "border-white/5 bg-white/[0.02] opacity-50"
                      }`}
                    >
                      <span className="text-3xl leading-none sm:text-4xl" aria-hidden>
                        {gift.emoji}
                      </span>
                      <span className="text-xs font-semibold">{gift.name}</span>
                      <span className="text-[11px] text-white/60">{price}</span>
                      {sending === gift.code ? (
                        <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50">
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-white/40">Paid from your Hallos wallet. Gifts go to the host.</p>
          </>
        )}
      </div>
    </Sheet>
  );
});

const LOOKS: Record<string, { emoji: string; animation: string; name: string }> = {
  spark: { emoji: "⭐", animation: "pop", name: "Spark" },
  love: { emoji: "❤️", animation: "heartbeat", name: "Love" },
  rose: { emoji: "🌹", animation: "bloom", name: "Rose" },
  champion: { emoji: "🏆", animation: "bounce", name: "Champion" },
  rocket: { emoji: "🚀", animation: "fly", name: "Rocket" },
  diamond: { emoji: "💎", animation: "shine", name: "Diamond" },
  crown: { emoji: "👑", animation: "crown", name: "Crown" },
};

/** Plays each gift that arrives, one after another, over the stage: gifts to the host, and the host's gifts to players. */
export const QuizGiftOverlay = memo(function QuizGiftOverlay({ myId, fixed = false }: { myId: number; fixed?: boolean }) {
  const store = useRoomStore();
  const [queue, setQueue] = useState<ShowingGift[]>([]);
  const mine = useRef(myId);
  mine.current = myId;
  const short = useRef("MP");
  short.current = useRoom((s) => s.pointsShort) || "MP";

  useEffect(
    () =>
      store.onEvent((event) => {
        if (event.type !== "gift") return;
        const from = event.from as { id?: number; name?: string } | undefined;
        const to = event.to as { id?: number; name?: string } | undefined;
        const who = from?.id === mine.current ? "You" : from?.name || "Someone";
        // The host's own amount: a gift box with the points.
        const points = typeof event.points === "number" ? event.points : null;
        const own = event.code === "custom" && points !== null;
        const look = own ? { emoji: "🎁", animation: "bounce", name: `${points.toLocaleString("en-US")} ${short.current}` } : LOOKS[String(event.code)] ?? LOOKS.spark;
        const what = own ? look.name : `a ${look.name}`;
        const line = !to
          ? `${who} sent the host ${what}`
          : to.id === mine.current
            ? `${who} sent you ${what}! It's in your wallet`
            : `${who} sent ${to.name || "a player"} ${what}`;
        setQueue((q) => [...q, { id: String(event.giftId ?? event.seq), emoji: look.emoji, animation: look.animation, line }].slice(-8));
      }),
    [store],
  );

  const done = useCallback(() => setQueue((q) => q.slice(1)), []);
  const current = queue[0];
  if (!current) return null;
  return (
    <div className={`pointer-events-none ${fixed ? "fixed" : "absolute"} inset-0 z-40 flex items-center justify-center overflow-hidden`} aria-live="polite">
      <GiftBurst key={current.id} gift={current} onDone={done} />
    </div>
  );
});
