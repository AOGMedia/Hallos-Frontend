"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, ExternalLink, Lock, Settings2, Wallet } from "lucide-react";
import { marketApi, marketKeys, useEarnings, useMyOffers, useVendor, useVendorOrders, useWalletBalances } from "../api";
import { HOLD_REASON, VENDOR, formatMinor, holdReason, needsSeller, orderHeadline, whenLabel } from "../lib";
import { OfferCover, StoreMark } from "../components/cards";
import { EmptyScene, LoadFailed, MarketGate } from "../components/states";
import {
  ErrorText,
  Eyebrow,
  Field,
  LinkButton,
  NoticeBar,
  PageSpinner,
  Pill,
  PrimaryButton,
  SecondaryButton,
  Select,
  Sheet,
  TextArea,
  TextInput,
  Toggle,
  success,
  surface,
  type Notice,
} from "../components/ui";
import type { Currency, Earnings, EarningsTotals, HoldReason, MarketConfig, Vendor } from "../types";

/** The seller's frame (header and tabs), opening a store, and the store's overview. */

// ── Frame shared by every seller page ──────────────────────────────────────

/**
 * Handles the marketplace being off, loading, errors and people who haven't
 * opened a store, then gives the page its vendor under the store header and tabs.
 */
export function VendorFrame({
  children,
  whenNone,
}: {
  children: (vendor: Vendor, config: MarketConfig) => ReactNode;
  whenNone?: (config: MarketConfig) => ReactNode;
}) {
  return (
    <MarketGate shell="dashboard" wide>
      {(config) => <VendorLoader config={config} whenNone={whenNone}>{children}</VendorLoader>}
    </MarketGate>
  );
}

function VendorLoader({
  config,
  whenNone,
  children,
}: {
  config: MarketConfig;
  whenNone?: (config: MarketConfig) => ReactNode;
  children: (vendor: Vendor, config: MarketConfig) => ReactNode;
}) {
  const vendor = useVendor();
  if (vendor.isLoading) return <PageSpinner />;
  if (vendor.isError) return <LoadFailed layout="page" title="Couldn’t load your store" error={vendor.error} retry={() => void vendor.refetch()} />;
  if (!vendor.data) {
    return whenNone ? (
      whenNone(config)
    ) : (
      <EmptyScene
        layout="page"
        heading="h1"
        kind="open-store"
        title="Open your store first"
        text="It takes a minute. Once it’s approved, you can list offers and take orders."
        action={<LinkButton href="/dashboard/store">Open a store</LinkButton>}
      />
    );
  }
  return (
    <>
      <VendorHeader vendor={vendor.data} />
      <VendorTabs />
      {children(vendor.data, config)}
    </>
  );
}

function VendorHeader({ vendor }: { vendor: Vendor }) {
  const closed = vendor.status === "approved" && !vendor.store.active;
  const status = closed ? { label: "Closed", tone: "neutral" as const } : VENDOR[vendor.status];
  return (
    <div className="mb-5 flex items-center gap-3">
      <StoreMark store={vendor.store} size="h-12 w-12 text-sm" />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[22px] font-semibold leading-tight">{vendor.store.name}</h1>
        <div className="mt-1">
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
      </div>
      {vendor.status === "approved" ? (
        <LinkButton href={`/marketplace/stores/${encodeURIComponent(vendor.store.slug)}`} tone="secondary" className="min-h-11 shrink-0 px-3 text-sm sm:px-4">
          <ExternalLink className="h-4 w-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">View store</span>
        </LinkButton>
      ) : null}
    </div>
  );
}

const TABS = [
  { href: "/dashboard/store", label: "Overview" },
  { href: "/dashboard/store/offers", label: "Offers" },
  { href: "/dashboard/store/orders", label: "Orders" },
];

/** Underline tabs across the seller pages. */
function VendorTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Your store" className="-mx-4 mb-6 flex gap-7 overflow-x-auto border-b border-white/[0.08] px-4 sm:mx-0 sm:px-0">
      {TABS.map((tab) => {
        const on = tab.href === "/dashboard/store" ? pathname === tab.href : Boolean(pathname?.startsWith(tab.href));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={on ? "page" : undefined}
            className={`relative flex min-h-12 shrink-0 items-center text-[15px] font-semibold transition ${on ? "text-white" : "text-white/50 hover:text-white/80"}`}
          >
            {tab.label}
            {on ? <span aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

// ── /dashboard/store ───────────────────────────────────────────────────────

export function StoreHome() {
  return <VendorFrame whenNone={(config) => <ApplyForm config={config} />}>{(vendor) => <StoreState vendor={vendor} />}</VendorFrame>;
}

/** What the overview shows for each stage of the store. */
function StoreState({ vendor }: { vendor: Vendor }) {
  switch (vendor.status) {
    case "approved":
      return <Overview vendor={vendor} />;
    case "pending":
      return (
        <EmptyScene
          heading="h2"
          kind="in-review"
          title="We’re reviewing your store"
          text="Usually within a day, and we’ll email you. Add offers now and publish them once you’re approved."
          action={<LinkButton href="/dashboard/store/offers/new">Add your first offer</LinkButton>}
        />
      );
    case "rejected":
      return <EmptyScene heading="h2" kind="closed" title="Your store wasn’t approved" text={vendor.rejectionReason ?? "Reply to the email we sent if you’d like us to look again."} />;
    case "suspended":
      return (
        <EmptyScene
          heading="h2"
          kind="closed"
          title="Your store is suspended"
          text="Buyers can’t see your offers right now. Check your email for what to do next, or contact support."
          action={
            <LinkButton href="/dashboard/help" tone="secondary">
              Contact support
            </LinkButton>
          }
        />
      );
  }
}

// ── Applying ───────────────────────────────────────────────────────────────

const NAME_MAX = 60;
const ABOUT_MAX = 300;

/** Opening a store: a name, where it's based, a line about it. Staff approve it. */
function ApplyForm({ config }: { config: MarketConfig }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [country, setCountry] = useState(config.countries[0]?.code ?? "NG");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const nameError = name.trim().length < 2 ? "Give your store a name." : null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (nameError) return;
    setBusy(true);
    setError(null);
    try {
      const vendor = await marketApi.apply({ displayName: name.trim(), country, ...(about.trim() ? { description: about.trim() } : {}) });
      queryClient.setQueryData(marketKeys.vendor(), vendor);
      void queryClient.invalidateQueries({ queryKey: marketKeys.config() });
      success();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t send your application. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <EmptyScene
        heading="h1"
        kind="open-store"
        title="Open your store on Hallos"
        text={`Sell templates, coaching, merch and more to people who already know you. Buyers’ payments are held until they confirm, then your share lands in your wallet. Hallos keeps ${config.commissionPercent}%.`}
      />
      <form onSubmit={submit} noValidate className={`${surface} -mt-4 space-y-5 p-5 sm:p-6`}>
        <Field label="Store name" htmlFor="mkt-apply-name" error={touched ? nameError : null} hint="This is what buyers see. You can change it later.">
          <TextInput id="mkt-apply-name" value={name} onChange={setName} maxLength={NAME_MAX} autoComplete="organization" invalid={touched && Boolean(nameError)} placeholder="Ada Studio" />
        </Field>
        <Field label="Where you’re based" htmlFor="mkt-apply-country">
          <Select id="mkt-apply-country" value={country} onChange={setCountry} options={config.countries.map((c) => ({ value: c.code, label: c.name }))} />
        </Field>
        <Field label="About your store" htmlFor="mkt-apply-about" optional hint={`${about.length}/${ABOUT_MAX}`}>
          <TextArea id="mkt-apply-about" value={about} onChange={(v) => setAbout(v.slice(0, ABOUT_MAX))} placeholder="What you sell and who it’s for." />
        </Field>
        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="submit" busy={busy}>
          Send for review
        </PrimaryButton>
        <p className="text-center text-[13px] text-white/45">Our team usually replies within a day.</p>
      </form>
    </div>
  );
}

// ── Overview of an approved store ──────────────────────────────────────────

function Overview({ vendor }: { vendor: Vendor }) {
  const earnings = useEarnings();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  return (
    <div className="space-y-6">
      <NoticeBar notice={notice} />
      {vendor.payouts.action === "onboard" ? <PayoutSetup onError={(text) => setNotice({ tone: "danger", text })} /> : null}
      {!vendor.store.active ? <ClosedBanner onOpen={() => setEditing(true)} /> : null}
      <EarningsCard data={earnings.data} loading={earnings.isLoading} />
      <QuickLinks />
      {earnings.data?.holding.length ? <HeldOrders data={earnings.data} /> : null}
      {earnings.data?.released.length ? <RecentPayments data={earnings.data} /> : null}
      <SecondaryButton className="w-full sm:w-auto" onClick={() => setEditing(true)}>
        <Settings2 className="h-4 w-4" aria-hidden /> Store settings
      </SecondaryButton>
      {editing ? (
        <StoreSettingsSheet
          vendor={vendor}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setNotice({ tone: "success", text: "Store updated." });
          }}
        />
      ) : null}
    </div>
  );
}

/** Only when the payment partner needs details before money can go out. */
function PayoutSetup({ onError }: { onError: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const { url } = await marketApi.startOnboarding(`${window.location.origin}/dashboard/store`);
      window.location.assign(url);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Couldn’t start payout setup. Try again.");
      setBusy(false);
    }
  };
  return (
    <div className={`${surface} flex flex-col gap-4 p-5 sm:flex-row sm:items-center`}>
      <div className="flex-1 space-y-1">
        <p className="text-[15px] font-semibold">Set up payouts</p>
        <p className="text-[13px] leading-relaxed text-white/55">Our payment partner needs a few details before you can take orders.</p>
      </div>
      <div className="sm:w-48">
        <PrimaryButton busy={busy} onClick={start}>
          Continue
        </PrimaryButton>
      </div>
    </div>
  );
}

function ClosedBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#ffb020]/10 px-4 py-3 text-sm text-[#ffc85c]">
      <span>Your store is closed. Buyers can’t see your offers.</span>
      <button type="button" onClick={onOpen} className="min-h-10 shrink-0 font-semibold text-white underline underline-offset-4">
        Open it
      </button>
    </div>
  );
}

const REASONS: HoldReason[] = ["confirming", "to_deliver", "problem", "with_hallos"];

/** What's in the wallet now, and what Hallos is holding until buyers confirm. Naira and dollars are kept apart. */
function EarningsCard({ data, loading }: { data: Earnings | undefined; loading: boolean }) {
  const wallet = useWalletBalances();
  const totals = data?.totals ?? [];
  const [picked, setPicked] = useState<Currency | null>(null);
  const current = totals.find((t) => t.currency === picked) ?? totals[0];

  if (loading) return <div className={`${surface} h-[260px] animate-pulse`} aria-busy="true" aria-label="Loading" />;
  if (!current) {
    return (
      <section aria-labelledby="mkt-earnings" className={`${surface} p-5 sm:p-6`}>
        <Eyebrow id="mkt-earnings">Your earnings</Eyebrow>
        <p className="mt-2 text-[15px] leading-relaxed text-white/60">No sales yet. When someone buys, Hallos holds the payment until they confirm, then it lands in your wallet.</p>
      </section>
    );
  }
  const balance = wallet.data?.[current.currency];

  return (
    <section aria-labelledby="mkt-earnings" className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="mkt-earnings" className="sr-only">
          Your earnings
        </h2>
        {totals.length > 1 ? (
          <div role="tablist" aria-label="Currency" className="inline-flex rounded-[14px] bg-white/[0.06] p-1">
            {totals.map((t) => {
              const on = t.currency === current.currency;
              return (
                <button
                  key={t.currency}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setPicked(t.currency)}
                  className={`h-[34px] rounded-[10px] px-4 text-[13.5px] font-bold transition ${on ? "bg-white text-[#0f131b]" : "text-white/60"}`}
                >
                  {t.currency === "NGN" ? "Naira" : "Dollars"}
                </button>
              );
            })}
          </div>
        ) : (
          <span />
        )}
      </div>
      <div className={`${surface} p-5 sm:p-6`}>
        <p className="text-sm text-white/60">In your {current.currency === "NGN" ? "naira" : "dollar"} wallet</p>
        {balance === undefined ? (
          <span className="mt-2 block h-10 w-44 animate-pulse rounded-xl bg-white/[0.06]" />
        ) : (
          <p className="mt-1 text-[38px] font-bold leading-tight tracking-[-0.02em] tabular-nums">{formatMinor(balance, current.currency)}</p>
        )}
        <p className="mt-1 text-[13px] text-white/45">
          {formatMinor(current.releasedMinor, current.currency)} earned from sales, after {formatMinor(current.feesMinor, current.currency)} in fees
        </p>
        <Link
          href="/dashboard/wallet"
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[14px] bg-primary px-5 text-[15px] font-semibold text-white transition hover:bg-primary/90 active:scale-[0.98]"
        >
          <Wallet className="h-4 w-4" aria-hidden /> Withdraw
        </Link>
      </div>
      <OnHold totals={current} />
    </section>
  );
}

function OnHold({ totals }: { totals: EarningsTotals }) {
  const parts = REASONS.filter((r) => totals.held[r] > 0);
  return (
    <div className={`${surface} p-5`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-white/65">
          <Lock className="h-4 w-4 text-[#b3a7ff]" aria-hidden /> On hold
        </p>
        <p className="text-[22px] font-bold tabular-nums">{formatMinor(totals.heldMinor, totals.currency)}</p>
      </div>
      {parts.length ? (
        <>
          <div className="mb-3 mt-3.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
            {parts.map((r) => (
              <span key={r} className={`h-full ${HOLD_REASON[r].color}`} style={{ width: `${(totals.held[r] / totals.heldMinor) * 100}%` }} />
            ))}
          </div>
          <ul className="space-y-2">
            {parts.map((r) => (
              <li key={r} className="flex items-center gap-2.5 text-[13.5px] text-white/65">
                <span aria-hidden className={`h-2 w-2 rounded-[3px] ${HOLD_REASON[r].color}`} />
                {HOLD_REASON[r].label}
                <span className="ml-auto font-semibold tabular-nums text-white">{formatMinor(totals.held[r], totals.currency)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="mt-3 text-[13px] leading-relaxed text-white/45">You get this when buyers confirm they received their orders. Amounts are after the Hallos fee.</p>
    </div>
  );
}

/** Each order still holding money, and why. */
function HeldOrders({ data }: { data: Earnings }) {
  return (
    <section aria-labelledby="mkt-held" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="mkt-held" className="text-[17px] font-semibold">
          Held orders
        </h2>
        <Link href="/dashboard/store/orders" className="-mr-2 inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-semibold text-primary transition hover:bg-primary/10">
          See orders
        </Link>
      </div>
      <ul className={`${surface} divide-y divide-white/[0.06] px-4`}>
        {data.holding.slice(0, 5).map((o) => {
          const reason = HOLD_REASON[holdReason(o)];
          return (
            <li key={o.id} className="flex items-center gap-3 py-3.5">
              <OfferCover imageUrl={o.offer.imageUrl} type={o.offer.type} size="sm" className="h-10 w-10 shrink-0 overflow-hidden rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium text-white">{o.offer.title}</p>
                <p className="truncate text-xs text-white/45">
                  {o.buyer?.name ?? "A buyer"} · {orderHeadline(o, "seller").label}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[15px] font-semibold tabular-nums">{formatMinor(o.sellerNetMinor, o.currency)}</p>
                <p className="mt-0.5 flex items-center justify-end gap-1.5 text-[11.5px] text-white/45">
                  <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${reason.color}`} />
                  {reason.label}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RecentPayments({ data }: { data: Earnings }) {
  return (
    <section aria-labelledby="mkt-recent" className="space-y-3">
      <h2 id="mkt-recent" className="text-[17px] font-semibold">
        Paid to your wallet
      </h2>
      <ul className={`${surface} divide-y divide-white/[0.06] px-4`}>
        {data.released.slice(0, 6).map((line) => (
          <li key={line.orderId} className="flex items-center justify-between gap-3 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-[15px] text-white">{line.title}</p>
              <p className="text-xs text-white/45">{whenLabel(line.at)}</p>
            </div>
            <p className="shrink-0 text-[15px] font-semibold tabular-nums text-[#4fe3a0]">+{formatMinor(line.amountMinor, line.currency)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function QuickLinks() {
  const offers = useMyOffers();
  const orders = useVendorOrders();
  const live = offers.data?.filter((o) => o.active).length ?? 0;
  const toDo = orders.data?.filter(needsSeller).length ?? 0;
  return (
    <div className="grid grid-cols-2 gap-3">
      <QuickLink href="/dashboard/store/offers" label="Live offers" value={offers.isLoading ? null : live} />
      <QuickLink href="/dashboard/store/orders" label="Orders to do" value={orders.isLoading ? null : toDo} highlight={toDo > 0} />
    </div>
  );
}

function QuickLink({ href, label, value, highlight = false }: { href: string; label: string; value: number | null; highlight?: boolean }) {
  return (
    <Link href={href} className={`${surface} flex touch-manipulation items-center justify-between gap-2 p-4 transition hover:border-white/15 active:scale-[0.99] motion-reduce:transform-none`}>
      <div>
        <p className="text-[13px] text-white/55">{label}</p>
        {value === null ? (
          <span className="mt-1.5 block h-7 w-8 animate-pulse rounded-lg bg-white/[0.06]" />
        ) : (
          <p className={`mt-0.5 text-[26px] font-bold tabular-nums ${highlight ? "text-primary" : "text-white"}`}>{value}</p>
        )}
      </div>
      <ChevronRight className="h-5 w-5 text-white/30" aria-hidden />
    </Link>
  );
}

function StoreSettingsSheet({ vendor, onClose, onSaved }: { vendor: Vendor; onClose: () => void; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(vendor.store.name);
  const [about, setAbout] = useState(vendor.store.description);
  const [open, setOpen] = useState(vendor.store.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameOk = name.trim().length >= 2;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await marketApi.updateVendor({ store: { name: name.trim(), description: about.trim(), active: open } });
      queryClient.setQueryData(marketKeys.vendor(), updated);
      void queryClient.invalidateQueries({ queryKey: marketKeys.store(vendor.store.slug) });
      success();
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save. Try again.");
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Store settings"
      onClose={onClose}
      footer={
        <PrimaryButton busy={busy} disabled={!nameOk} onClick={save}>
          Save
        </PrimaryButton>
      }
    >
      <div className="space-y-5 pt-1">
        <Field label="Store name" htmlFor="mkt-store-name" error={nameOk ? null : "Give your store a name."}>
          <TextInput id="mkt-store-name" value={name} onChange={setName} maxLength={NAME_MAX} invalid={!nameOk} />
        </Field>
        <Field label="About your store" htmlFor="mkt-store-about" optional hint={`${about.length}/${ABOUT_MAX}`}>
          <TextArea id="mkt-store-about" value={about} onChange={(v) => setAbout(v.slice(0, ABOUT_MAX))} />
        </Field>
        <div className="rounded-2xl bg-[#0f1422] px-4">
          <Toggle label="Store open" hint={open ? "Buyers can see and buy your offers." : "Your offers are hidden until you open it again."} checked={open} onChange={setOpen} />
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
