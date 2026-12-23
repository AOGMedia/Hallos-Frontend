import { Lock, Store, Wallet, type LucideIcon } from "lucide-react";
import { formatMinor } from "../lib";
import type { Order } from "../types";

/**
 * Where the money is right now: buyer → Hallos → seller. The node it sits on
 * lights up (violet while Hallos holds it, green once the seller is paid), so
 * both sides understand the hold at a glance. Pure CSS, no animation cost.
 */

type Spot = "buyer" | "hallos" | "seller";

/** A split sits with the seller for the released part; the refunded part is shown in the caption. */
function spotOf(order: Order): Spot {
  if (order.escrow.state === "released" || order.escrow.state === "split") return "seller";
  if (order.escrow.state === "refunded") return "buyer";
  return "hallos";
}

export function MoneyTrail({ order, as }: { order: Order; as: "buyer" | "seller" }) {
  const spot = spotOf(order);
  const { escrow } = order;
  const amount =
    spot === "seller" ? escrow.releasedMinor - (as === "seller" ? escrow.feeMinor : 0) : spot === "buyer" ? escrow.refundedMinor : as === "seller" ? order.sellerNetMinor : order.grossMinor;
  const caption =
    spot === "hallos"
      ? "Held safely by Hallos"
      : spot === "buyer"
        ? as === "buyer"
          ? "Back in your wallet"
          : "Refunded to the buyer"
        : escrow.state === "split"
          ? `Split: ${formatMinor(escrow.refundedMinor, order.currency)} refunded`
          : as === "seller"
            ? "Paid to your wallet"
            : "Paid to the seller";
  const sellerName = as === "seller" ? "You" : order.store.name;
  const buyerName = as === "buyer" ? "You" : (order.buyer?.name.split(" ")[0] ?? "Buyer");
  const waitingFor = as === "buyer" ? "When you confirm" : "When they confirm";
  const index = { buyer: 0, hallos: 1, seller: 2 }[spot];

  return (
    <section aria-label="Where the money is" className="rounded-[22px] bg-[#161c2b] px-4 pb-4 pt-[18px]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-white/65">{caption}</p>
        <p className="text-[13px] font-bold tabular-nums text-white">{formatMinor(amount, order.currency)}</p>
      </div>
      <ol className="relative grid grid-cols-3">
        <Line from={0} filled={index >= 1 && spot !== "buyer"} />
        <Line from={1} filled={index >= 2} />
        <Node Icon={Wallet} name={buyerName} sub={spot === "buyer" ? "Refunded" : "Paid"} state={spot === "buyer" ? "here" : "past"} />
        <Node Icon={Lock} name="Hallos" sub={spot === "hallos" ? "Holding" : "Released"} state={spot === "hallos" ? "here" : "past"} />
        <Node Icon={Store} name={sellerName} sub={spot === "seller" ? "Paid" : order.stage === "cancelled" || order.stage === "refunded" ? "Not paid" : waitingFor} state={spot === "seller" ? "done" : "later"} />
      </ol>
    </section>
  );
}

/** The track between two nodes; violet once the money has passed along it. */
function Line({ from, filled }: { from: 0 | 1; filled: boolean }) {
  return (
    <span aria-hidden className={`absolute top-[21px] h-[3px] rounded-full bg-white/[0.08] ${from === 0 ? "left-[16.66%] right-1/2" : "left-1/2 right-[16.66%]"}`}>
      <span className={`absolute inset-0 origin-left rounded-full bg-primary transition-transform duration-500 motion-reduce:transition-none ${filled ? "scale-x-100" : "scale-x-0"}`} />
    </span>
  );
}

const NODE = {
  here: { dot: "border-primary bg-primary text-white shadow-[0_0_0_5px_rgba(106,87,229,0.22)]", sub: "font-semibold text-[#b3a7ff]" },
  done: { dot: "border-[#1f8a5c] bg-[#1f8a5c] text-white shadow-[0_0_0_5px_rgba(79,227,160,0.16)]", sub: "font-semibold text-[#4fe3a0]" },
  past: { dot: "border-white/12 bg-[#1c2333] text-white/65", sub: "text-white/40" },
  later: { dot: "border-white/12 bg-[#1c2333] text-white/40", sub: "text-white/40" },
} as const;

function Node({ Icon, name, sub, state }: { Icon: LucideIcon; name: string; sub: string; state: keyof typeof NODE }) {
  const look = NODE[state];
  return (
    <li className="relative z-[1] flex flex-col items-center text-center" aria-current={state === "here" || state === "done" ? "step" : undefined}>
      <span className={`flex h-11 w-11 items-center justify-center rounded-full border ${look.dot}`}>
        <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} aria-hidden />
      </span>
      <span className="mt-2.5 max-w-full truncate px-1 text-[13px] font-semibold text-white">{name}</span>
      <span className={`mt-0.5 text-xs leading-snug ${look.sub}`}>{sub}</span>
    </li>
  );
}
