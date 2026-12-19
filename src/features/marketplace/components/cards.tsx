import Link from "next/link";
import { ChevronRight, Download, Package, Sparkles, type LucideIcon } from "lucide-react";
import { TYPE_LABEL, formatMinor, dateLabel, orderHeadline } from "../lib";
import type { OfferCard as OfferCardData, Order, ProductType, StoreSummary } from "../types";
import { Pill } from "./ui";

/** How offers, stores and orders look in lists: picture, store mark, cards, rows, skeletons. */

const TYPE_ICON: Record<ProductType, LucideIcon> = { digital: Download, service: Sparkles, physical: Package };
const TILE = {
  sm: { box: "h-9 w-9 rounded-lg", icon: "h-5 w-5" },
  md: { box: "h-16 w-16 rounded-2xl", icon: "h-8 w-8" },
  lg: { box: "h-20 w-20 rounded-3xl", icon: "h-10 w-10" },
} as const;

/**
 * An offer's picture, or a plain tile with its type's icon when it has none.
 * Pictures load lazily unless `priority` (the one big picture on a page).
 */
export function OfferCover({
  imageUrl,
  type,
  className,
  priority = false,
  size = "md",
}: {
  imageUrl: string | null;
  type: ProductType;
  className: string;
  priority?: boolean;
  size?: keyof typeof TILE;
}) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- seller uploads on our storage, sized by CSS
      <img src={imageUrl} alt="" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" className={`${className} object-cover`} />
    );
  }
  const Icon = TYPE_ICON[type];
  return (
    <span aria-hidden className={`${className} flex items-center justify-center bg-[#151a2e]`}>
      <span className={`flex items-center justify-center bg-primary/15 ${TILE[size].box}`}>
        <Icon className={`text-primary ${TILE[size].icon}`} strokeWidth={1.75} />
      </span>
    </span>
  );
}

/** A store's logo, or its initials on a brand tint. */
export function StoreMark({ store, size = "h-9 w-9 text-xs" }: { store: Pick<StoreSummary, "name" | "logoUrl">; size?: string }) {
  if (store.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- seller uploads on our storage
    return <img src={store.logoUrl} alt="" loading="lazy" decoding="async" className={`${size} shrink-0 rounded-full object-cover`} />;
  }
  const initials = store.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden className={`${size} flex shrink-0 items-center justify-center rounded-full bg-primary/20 font-bold text-white`}>
      {initials || "S"}
    </span>
  );
}

/** One offer in a grid: picture, title, store and price. */
export function OfferCard({ offer, showStore = true }: { offer: OfferCardData; showStore?: boolean }) {
  const soldOut = offer.stock === 0;
  return (
    <Link
      href={`/marketplace/offers/${encodeURIComponent(offer.id)}`}
      className="group block touch-manipulation rounded-[22px] outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-[#0b1020]"
    >
      <div className="relative overflow-hidden rounded-[22px] border border-white/[0.06] bg-[#161c2b]">
        <OfferCover imageUrl={offer.imageUrl} type={offer.type} className="aspect-[4/3] w-full transition duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
        <span className="absolute left-3 top-3 rounded-full bg-[#0b1020]/85 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/85">{TYPE_LABEL[offer.type]}</span>
        {soldOut ? <span className="absolute right-3 top-3 rounded-full bg-[#f5313b] px-2.5 py-1 text-[11px] font-semibold text-white">Sold out</span> : null}
      </div>
      <div className="space-y-1 px-1 pt-3">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-white">{offer.title}</p>
        {showStore ? <p className="truncate text-[13px] text-white/50">{offer.store.name}</p> : null}
        <p className={`text-[15px] font-bold tabular-nums ${soldOut ? "text-white/40" : "text-white"}`}>{formatMinor(offer.priceMinor, offer.currency)}</p>
      </div>
    </Link>
  );
}

const GRID = "grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4";

export function OfferGrid({ offers, showStore = true }: { offers: OfferCardData[]; showStore?: boolean }) {
  return (
    <ul className={GRID}>
      {offers.map((offer) => (
        <li key={offer.id}>
          <OfferCard offer={offer} showStore={showStore} />
        </li>
      ))}
    </ul>
  );
}

/** Placeholder cards the same shape as the real ones, so nothing jumps when they arrive. */
export function OfferGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul className={GRID} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="space-y-3">
          <div className="aspect-[4/3] w-full animate-pulse rounded-[22px] bg-white/[0.06]" />
          <div className="mx-1 h-4 w-4/5 animate-pulse rounded-lg bg-white/[0.06]" />
          <div className="mx-1 h-4 w-1/3 animate-pulse rounded-lg bg-white/[0.06]" />
        </li>
      ))}
    </ul>
  );
}

/** One order in a list: picture, title, who or where, when, amount and where it's at. */
export function OrderRow({ order, href, onClick, as = "buyer" }: { order: Order; href?: string; onClick?: () => void; as?: "buyer" | "seller" }) {
  const headline = orderHeadline(order, as);
  const who = as === "seller" ? (order.buyer?.name ?? "A buyer") : order.store.name;
  const body = (
    <>
      <OfferCover imageUrl={order.offer.imageUrl} type={order.offer.type} size="sm" className="h-14 w-14 shrink-0 overflow-hidden rounded-xl" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-[15px] font-semibold text-white">
          {order.quantity > 1 ? `${order.quantity} × ` : ""}
          {order.offer.title}
        </p>
        <p className="truncate text-[13px] text-white/50">
          {who} · {dateLabel(order.createdAt)}
        </p>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <Pill tone={headline.tone}>{headline.label}</Pill>
          <p className="shrink-0 text-[15px] font-semibold tabular-nums text-white">{formatMinor(as === "seller" ? order.vendorNetMinor : order.grossMinor, order.currency)}</p>
        </div>
      </div>
      {href || onClick ? <ChevronRight className="h-5 w-5 shrink-0 text-white/30" aria-hidden /> : null}
    </>
  );
  const row = "flex w-full items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#161c2b] p-3 text-left";
  const interactive = `${row} touch-manipulation transition hover:border-white/15 active:scale-[0.99] motion-reduce:transform-none`;
  if (href) return <Link href={href} className={interactive}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={interactive}>{body}</button>;
  return <div className={row}>{body}</div>;
}

export function OrderList({ orders, as = "buyer", hrefFor, onOpen }: { orders: Order[]; as?: "buyer" | "seller"; hrefFor?: (o: Order) => string; onOpen?: (o: Order) => void }) {
  return (
    <ul className="space-y-2">
      {orders.map((order) => (
        <li key={order.id}>
          <OrderRow order={order} as={as} href={hrefFor?.(order)} onClick={onOpen ? () => onOpen(order) : undefined} />
        </li>
      ))}
    </ul>
  );
}

export function RowsSkeleton({ count = 4, height = "h-[90px]" }: { count?: number; height?: string }) {
  return (
    <ul className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={`${height} animate-pulse rounded-2xl bg-white/[0.05]`} />
      ))}
    </ul>
  );
}
