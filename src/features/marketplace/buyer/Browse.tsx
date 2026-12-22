"use client";

import { useEffect, useState } from "react";
import { Search, Star, Store as StoreIcon, X } from "lucide-react";
import { useSignedIn } from "@/hooks/useSignedIn";
import { useBrowse, useStore } from "../api";
import { dateLabel, whenLabel } from "../lib";
import { OfferGrid, OfferGridSkeleton, StoreMark } from "../components/cards";
import { EmptyScene, LoadFailed, MarketGate, MarketHero, QueryFailed } from "../components/states";
import { Chips, LinkButton, SecondaryButton, ShareButton } from "../components/ui";
import type { MarketConfig, ProductType, Store, StoreReview } from "../types";

/** The public side: browsing everything, and one store's shelf. */

const TYPES: Array<{ value: ProductType | null; label: string }> = [
  { value: null, label: "All" },
  { value: "digital", label: "Digital" },
  { value: "service", label: "Services" },
  { value: "physical", label: "Physical" },
];

/** Waits until typing pauses, so a search isn't sent on every key. */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

// ── /marketplace ───────────────────────────────────────────────────────────

export function MarketplaceBrowse() {
  return (
    <MarketGate shell="public" back="/dashboard" wide backdrop>
      {(config) => <Browse config={config} />}
    </MarketGate>
  );
}

function Browse({ config }: { config: MarketConfig }) {
  const [text, setText] = useState("");
  const [type, setType] = useState<ProductType | null>(null);
  const q = useDebounced(text.trim(), 300);
  const list = useBrowse({ ...(q ? { q } : {}), ...(type ? { type } : {}) });
  const clear = () => {
    setText("");
    setType(null);
  };

  return (
    <>
      <MarketHero />
      <BrowseHeader hasStore={Boolean(config.seller)} />
      <div className="mb-7 space-y-3">
        <SearchField value={text} onChange={setText} />
        <Chips label="Type" value={type} options={TYPES} onChange={setType} />
      </div>
      <section aria-labelledby="mkt-offers" aria-busy={list.isFetching || undefined}>
        <OffersHeading q={q} type={type} total={list.data?.pagination.total} />
        {list.isLoading ? (
          <OfferGridSkeleton />
        ) : list.isError && !list.data ? (
          <LoadFailed title="Couldn’t load the marketplace" error={list.error} retry={() => void list.refetch()} />
        ) : list.data?.items.length ? (
          <div className={`transition-opacity duration-200 ${list.isPlaceholderData ? "opacity-60" : ""}`}>
            <OfferGrid offers={list.data.items} />
          </div>
        ) : q || type ? (
          <EmptyScene kind="no-results" title="Nothing matches that" text="Try another word, or look at every type." action={<SecondaryButton onClick={clear}>Clear search</SecondaryButton>} />
        ) : (
          <EmptyScene kind="empty-shelf" title="Nothing for sale yet" text="New offers show up here as soon as stores publish them." />
        )}
      </section>
    </>
  );
}

/** "All offers · 24 offers", or what the search and type chip narrowed it to. */
function OffersHeading({ q, type, total }: { q: string; type: ProductType | null; total: number | undefined }) {
  const title = q ? `Results for “${q}”` : type ? (TYPES.find((t) => t.value === type)?.label ?? "Offers") : "All offers";
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 id="mkt-offers" className="min-w-0 truncate text-[19px] font-bold tracking-tight">
        {title}
      </h2>
      {total ? (
        <p className="shrink-0 text-[13px] tabular-nums text-white/45">
          {total} {total === 1 ? "offer" : "offers"}
        </p>
      ) : null}
    </div>
  );
}

function BrowseHeader({ hasStore }: { hasStore: boolean }) {
  const signedIn = useSignedIn();
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-xl space-y-1">
        <h1 className="text-[28px] font-bold leading-tight">Marketplace</h1>
        <p className="text-[15px] text-white/60">Templates, coaching, merch and more, from creators on Hallos.</p>
      </div>
      {signedIn ? (
        <div className="flex gap-2">
          <LinkButton href="/dashboard/orders" tone="secondary" className="min-h-11 px-4 text-sm">
            Your orders
          </LinkButton>
          <LinkButton href="/dashboard/store" className="min-h-11 px-4 text-sm">
            <StoreIcon className="h-4 w-4" aria-hidden />
            {hasStore ? "Your store" : "Start selling"}
          </LinkButton>
        </div>
      ) : null}
    </header>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block">
      <span className="sr-only">Search the marketplace</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/40" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search offers and stores"
        enterKeyHint="search"
        autoComplete="off"
        className="min-h-[52px] w-full rounded-2xl border border-white/10 bg-[#0f1422] pl-12 pr-12 text-[15px] text-white outline-none transition placeholder:text-white/35 focus:border-primary focus:ring-2 focus:ring-primary/30 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </label>
  );
}

// ── /marketplace/stores/[slug] ─────────────────────────────────────────────

export function StorePage({ slug }: { slug: string }) {
  return (
    <MarketGate shell="public" wide>
      {() => <StoreShelf slug={slug} />}
    </MarketGate>
  );
}

function StoreShelf({ slug }: { slug: string }) {
  const query = useStore(slug);
  if (query.isLoading) return <StoreSkeleton />;
  if (!query.data) {
    return (
      <QueryFailed
        error={query.error}
        retry={() => void query.refetch()}
        failTitle="Couldn’t load this store"
        missing={{ title: "This store isn’t available", text: "It may have closed, or the link has a typo.", href: "/marketplace", cta: "Browse the marketplace" }}
      />
    );
  }
  const { store, offers, reviews } = query.data;
  return (
    <>
      <StoreHeader store={store} />
      {offers.length ? (
        <OfferGrid offers={offers} showStore={false} />
      ) : (
        <EmptyScene kind="empty-shelf" title="Nothing listed right now" text="This store hasn’t published anything yet. Check back soon." />
      )}
      {reviews.length ? <StoreReviews store={store} reviews={reviews} /> : null}
    </>
  );
}

function StoreHeader({ store }: { store: Store }) {
  return (
    <header className="mb-8 flex items-start gap-4">
      <StoreMark store={store} size="h-16 w-16 text-lg" />
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="text-[26px] font-bold leading-tight">{store.name}</h1>
        <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-white/50">
          {store.rating ? (
            <>
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <Star className="h-3.5 w-3.5 fill-[#ffc46b] text-[#ffc46b]" aria-hidden /> {store.rating.average.toFixed(1)}
              </span>
              <span>({store.rating.count})</span>
              <span aria-hidden>·</span>
            </>
          ) : null}
          {store.offerCount} {store.offerCount === 1 ? "offer" : "offers"} · On Hallos since {dateLabel(store.createdAt)}
        </p>
        {store.description ? <p className="max-w-2xl pt-1 text-[15px] leading-relaxed text-white/70">{store.description}</p> : null}
      </div>
      <ShareButton title={store.name} label="Share this store" />
    </header>
  );
}

/** Ratings from buyers who confirmed an order. */
function StoreReviews({ store, reviews }: { store: Store; reviews: StoreReview[] }) {
  return (
    <section aria-labelledby="mkt-reviews" className="mt-12 max-w-2xl space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="mkt-reviews" className="text-[19px] font-bold">
          What buyers say
        </h2>
        {store.rating ? (
          <p className="text-[13px] text-white/45">
            {store.rating.count} {store.rating.count === 1 ? "rating" : "ratings"} from real orders
          </p>
        ) : null}
      </div>
      <ul className="divide-y divide-white/[0.06] rounded-[22px] bg-[#161c2b] px-4">
        {reviews.slice(0, 10).map((r) => (
          <li key={r.id} className="space-y-1.5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex gap-0.5" aria-label={`${r.stars} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`h-4 w-4 ${n <= r.stars ? "fill-[#ffc46b] text-[#ffc46b]" : "text-white/20"}`} strokeWidth={1.6} aria-hidden />
                ))}
              </div>
              <span className="text-xs text-white/40">{whenLabel(r.createdAt)}</span>
            </div>
            {r.comment ? <p className="text-[15px] leading-relaxed text-white/85">{r.comment}</p> : null}
            <p className="text-[13px] text-white/45">
              {r.buyerName} · {r.offerTitle}
              {r.tags.length ? ` · ${r.tags.join(", ")}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StoreSkeleton() {
  return (
    <>
      <div className="mb-8 flex items-center gap-4" aria-busy="true">
        <div className="h-16 w-16 animate-pulse rounded-full bg-white/[0.06]" />
        <div className="flex-1 space-y-2">
          <div className="h-6 w-1/3 animate-pulse rounded-lg bg-white/[0.06]" />
          <div className="h-4 w-1/2 animate-pulse rounded-lg bg-white/[0.06]" />
        </div>
      </div>
      <OfferGridSkeleton count={4} />
    </>
  );
}
