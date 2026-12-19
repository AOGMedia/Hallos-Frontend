"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ImagePlus, Plus, Trash2 } from "lucide-react";
import { marketApi, marketKeys, useMyOffers } from "../api";
import { TYPE_HINT, TYPE_LABEL, currencySymbol, formatMinor, minorToInput, parseMajor } from "../lib";
import { OfferCover, RowsSkeleton } from "../components/cards";
import { EmptyScene, LoadFailed, NotFound } from "../components/states";
import {
  Chips,
  ErrorText,
  Field,
  LinkButton,
  Pill,
  PrimaryButton,
  SecondaryButton,
  Segmented,
  Sheet,
  Stepper,
  TextArea,
  TextInput,
  Toggle,
  success,
  surface,
} from "../components/ui";
import type { Currency, MarketConfig, Offer, OfferInput, ProductType, Vendor } from "../types";
import { VendorFrame } from "./Store";

/** The seller's offers: the list, and the editor for a new or existing offer. */

// ── /dashboard/store/offers ────────────────────────────────────────────────

type Filter = "all" | "live" | "draft";

export function MyOffers() {
  return <VendorFrame>{() => <OffersList />}</VendorFrame>;
}

function OffersList() {
  const offers = useMyOffers();
  const [filter, setFilter] = useState<Filter>("all");
  if (offers.isLoading) return <RowsSkeleton />;
  if (offers.isError) return <LoadFailed title="Couldn’t load your offers" error={offers.error} retry={() => void offers.refetch()} />;
  const all = offers.data ?? [];
  if (!all.length) {
    return (
      <EmptyScene
        kind="empty-shelf"
        title="List your first offer"
        text="A template, a coaching session, a tote bag. Add a picture, a price and a few lines about it."
        action={
          <LinkButton href="/dashboard/store/offers/new">
            <Plus className="h-5 w-5" aria-hidden /> New offer
          </LinkButton>
        }
      />
    );
  }
  const shown = all.filter((o) => filter === "all" || (filter === "live" ? o.active : !o.active));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Chips
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: all.length },
            { value: "live", label: "Live", count: all.filter((o) => o.active).length },
            { value: "draft", label: "Drafts", count: all.filter((o) => !o.active).length },
          ]}
        />
        <LinkButton href="/dashboard/store/offers/new" className="min-h-11 shrink-0 px-4 text-sm">
          <Plus className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">New offer</span>
          <span className="sm:hidden">New</span>
        </LinkButton>
      </div>
      <ul className="space-y-2">
        {shown.map((offer) => (
          <li key={offer.id}>
            <OfferRow offer={offer} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function OfferRow({ offer }: { offer: Offer }) {
  const status = !offer.active ? { label: "Draft", tone: "neutral" as const } : offer.stock === 0 ? { label: "Sold out", tone: "danger" as const } : { label: "Live", tone: "success" as const };
  return (
    <Link
      href={`/dashboard/store/offers/${encodeURIComponent(offer.id)}`}
      className="flex touch-manipulation items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#161c2b] p-3 transition hover:border-white/15 active:scale-[0.99] motion-reduce:transform-none"
    >
      <OfferCover imageUrl={offer.imageUrl} type={offer.type} size="sm" className="h-14 w-14 shrink-0 overflow-hidden rounded-xl" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="truncate text-[15px] font-semibold text-white">{offer.title}</p>
        <p className="truncate text-[13px] text-white/50">
          {formatMinor(offer.priceMinor, offer.currency)} · {offer.sold} sold{offer.stock !== null ? ` · ${offer.stock} left` : ""}
        </p>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-white/30" aria-hidden />
    </Link>
  );
}

// ── /dashboard/store/offers/new and /[id] ──────────────────────────────────

export function OfferEditor({ id }: { id?: string }) {
  return <VendorFrame>{(vendor, config) => <EditorLoader id={id} vendor={vendor} config={config} />}</VendorFrame>;
}

function EditorLoader({ id, vendor, config }: { id?: string; vendor: Vendor; config: MarketConfig }) {
  const offers = useMyOffers(Boolean(id));
  if (!id) return <OfferForm vendor={vendor} config={config} />;
  if (offers.isLoading) return <RowsSkeleton count={3} height="h-24" />;
  if (offers.isError) return <LoadFailed title="Couldn’t load this offer" error={offers.error} retry={() => void offers.refetch()} />;
  const offer = offers.data?.find((o) => o.id === id);
  if (!offer) return <NotFound title="We can’t find that offer" text="It may have been deleted." href="/dashboard/store/offers" cta="Back to your offers" />;
  return <OfferForm key={offer.id} offer={offer} vendor={vendor} config={config} />;
}

const TITLE_MAX = 90;
const DESCRIPTION_MAX = 2000;
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** The editor's form state and checks. */
function useOfferForm(offer?: Offer) {
  const [title, setTitle] = useState(offer?.title ?? "");
  const [type, setType] = useState<ProductType>(offer?.type ?? "digital");
  const [description, setDescription] = useState(offer?.description ?? "");
  const [currency, setCurrency] = useState<Currency>(offer?.currency ?? "NGN");
  const [price, setPrice] = useState(offer ? minorToInput(offer.priceMinor) : "");
  const [limited, setLimited] = useState(offer ? offer.stock !== null : false);
  const [stock, setStock] = useState(offer?.stock ?? 10);
  const [imageUrl, setImageUrl] = useState<string | null>(offer?.imageUrl ?? null);
  const [active, setActive] = useState(offer?.active ?? false);

  const priceMinor = parseMajor(price);
  const errors = {
    title: title.trim().length < 3 ? "Give it a title of at least 3 characters." : null,
    price: priceMinor === null || priceMinor <= 0 ? "Enter a price, for example 5000." : null,
  };
  const input: OfferInput = {
    title: title.trim(),
    description: description.trim(),
    type,
    currency,
    priceMinor: priceMinor ?? 0,
    stock: limited ? stock : null,
    imageUrl,
    active,
  };
  return {
    fields: { title, type, description, currency, price, limited, stock, imageUrl, active },
    set: { setTitle, setType, setDescription, setCurrency, setPrice, setLimited, setStock, setImageUrl, setActive },
    errors,
    valid: !errors.title && !errors.price,
    priceMinor,
    input,
  };
}

function OfferForm({ offer, vendor, config }: { offer?: Offer; vendor: Vendor; config: MarketConfig }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useOfferForm(offer);
  const { fields: f, set } = form;
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const approved = vendor.status === "approved";

  const save = async () => {
    setTouched(true);
    if (!form.valid) return;
    setBusy(true);
    setError(null);
    try {
      if (offer) await marketApi.updateOffer(offer.id, form.input);
      else await marketApi.createOffer(form.input);
      void queryClient.invalidateQueries({ queryKey: marketKeys.myOffers() });
      void queryClient.invalidateQueries({ queryKey: [...marketKeys.all, "browse"] });
      if (offer) void queryClient.invalidateQueries({ queryKey: marketKeys.offer(offer.id) });
      success();
      router.push("/dashboard/store/offers");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dashboard/store/offers" className="-ml-2 mb-3 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-white/60 transition hover:text-white">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Your offers
      </Link>
      <h2 className="mb-5 text-[22px] font-semibold">{offer ? "Edit offer" : "New offer"}</h2>
      <div className="space-y-4">
        <FormCard>
          <ImageField url={f.imageUrl} type={f.type} onChange={set.setImageUrl} />
          <Field label="Title" htmlFor="mkt-offer-title" error={touched ? form.errors.title : null} hint={`${f.title.length}/${TITLE_MAX}`}>
            <TextInput id="mkt-offer-title" value={f.title} onChange={set.setTitle} maxLength={TITLE_MAX} invalid={touched && Boolean(form.errors.title)} placeholder="Instagram brand kit (30 templates)" />
          </Field>
          <TypeField value={f.type} onChange={set.setType} />
          <Field label="Description" htmlFor="mkt-offer-description" optional hint={`${f.description.length}/${DESCRIPTION_MAX}`}>
            <TextArea
              id="mkt-offer-description"
              value={f.description}
              onChange={(v) => set.setDescription(v.slice(0, DESCRIPTION_MAX))}
              placeholder="What’s included, who it’s for, and how you deliver it."
            />
          </Field>
        </FormCard>
        <FormCard>
          <PriceField
            currency={f.currency}
            price={f.price}
            priceMinor={form.priceMinor}
            error={touched ? form.errors.price : null}
            commissionPercent={config.commissionPercent}
            onCurrency={set.setCurrency}
            onPrice={set.setPrice}
          />
          <StockField limited={f.limited} stock={f.stock} onLimited={set.setLimited} onStock={set.setStock} />
        </FormCard>
        <FormCard>
          <Toggle
            label="Published"
            hint={approved ? (f.active ? "Buyers can see and buy it." : "Saved as a draft. Only you can see it.") : "You can publish once your store is approved. Save it as a draft for now."}
            checked={f.active && approved}
            onChange={(on) => approved && set.setActive(on)}
          />
        </FormCard>
        <ErrorText>{error}</ErrorText>
        {offer ? (
          <SecondaryButton className="w-full text-[#ff7a80] sm:w-auto" onClick={() => setDeleting(true)}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete offer
          </SecondaryButton>
        ) : null}
      </div>
      {/* Phones: pinned to the bottom like an app's action bar. Larger screens: at the end of the form. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0b1020] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 sm:static sm:mt-6 sm:flex sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
        <div className="sm:w-56">
          <PrimaryButton busy={busy} onClick={save}>
            {offer ? "Save changes" : f.active && approved ? "Publish" : "Save draft"}
          </PrimaryButton>
        </div>
      </div>
      <div aria-hidden className="h-24 sm:hidden" />
      {deleting && offer ? <DeleteOfferSheet offer={offer} onClose={() => setDeleting(false)} /> : null}
    </div>
  );
}

function FormCard({ children }: { children: React.ReactNode }) {
  return <section className={`${surface} space-y-5 p-5 sm:p-6`}>{children}</section>;
}

function TypeField({ value, onChange }: { value: ProductType; onChange: (type: ProductType) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-white/90">What is it?</p>
      <Segmented<ProductType> label="What is it?" value={value} onChange={onChange} options={(["digital", "service", "physical"] as const).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
      <p className="text-[13px] text-white/50">{TYPE_HINT[value]}</p>
    </div>
  );
}

function PriceField({
  currency,
  price,
  priceMinor,
  error,
  commissionPercent,
  onCurrency,
  onPrice,
}: {
  currency: Currency;
  price: string;
  priceMinor: number | null;
  error: string | null;
  commissionPercent: number;
  onCurrency: (c: Currency) => void;
  onPrice: (v: string) => void;
}) {
  const youGet = priceMinor ? priceMinor - Math.round((priceMinor * commissionPercent) / 100) : null;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium text-white/90">Currency</p>
        <Segmented<Currency>
          label="Currency"
          value={currency}
          onChange={onCurrency}
          options={[
            { value: "NGN", label: "₦ Naira" },
            { value: "USD", label: "$ Dollars" },
          ]}
        />
      </div>
      <Field
        label="Price"
        htmlFor="mkt-offer-price"
        error={error}
        hint={youGet !== null ? `You get ${formatMinor(youGet, currency)} after the ${commissionPercent}% Hallos fee.` : undefined}
      >
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[17px] font-semibold text-white/50">{currencySymbol(currency)}</span>
          <TextInput
            id="mkt-offer-price"
            value={price}
            onChange={(v) => onPrice(v.replace(/[^\d.,]/g, ""))}
            inputMode="decimal"
            invalid={Boolean(error)}
            placeholder="0"
            className="pl-10 text-[17px] font-semibold tabular-nums"
          />
        </div>
      </Field>
    </div>
  );
}

function StockField({ limited, stock, onLimited, onStock }: { limited: boolean; stock: number; onLimited: (on: boolean) => void; onStock: (n: number) => void }) {
  return (
    <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#0f1422] px-4">
      <Toggle label="Limited quantity" hint={limited ? "It sells out when these are gone." : "No limit. Good for digital items."} checked={limited} onChange={onLimited} />
      {limited ? <Stepper label="How many" value={stock} min={0} max={9999} onChange={onStock} /> : null}
    </div>
  );
}

/** Picture upload with a preview. Uploads straight away, so saving stays quick. */
function ImageField({ url, type, onChange }: { url: string | null; type: ProductType; onChange: (url: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Choose a picture (JPG, PNG or WebP).");
    if (file.size > IMAGE_MAX_BYTES) return setError("That picture is over 5 MB. Choose a smaller one.");
    setBusy(true);
    setError(null);
    try {
      onChange(await marketApi.uploadImage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t upload it. Try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-white/90">Picture</p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label={url ? "Change picture" : "Add a picture"}
          className="relative h-24 w-32 shrink-0 overflow-hidden rounded-2xl border border-dashed border-white/15 transition hover:border-primary/60 disabled:opacity-60"
        >
          {url ? (
            <OfferCover imageUrl={url} type={type} className="h-full w-full" />
          ) : (
            <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/50">
              <ImagePlus className="h-6 w-6" aria-hidden />
              <span className="text-xs font-semibold">{busy ? "Uploading…" : "Add picture"}</span>
            </span>
          )}
        </button>
        <div className="space-y-1 text-[13px] text-white/50">
          <p>A clear, bright picture sells better. 4:3 works best, up to 5 MB.</p>
          {url ? (
            <button type="button" onClick={() => onChange(null)} className="min-h-9 font-semibold text-white/70 underline underline-offset-4 hover:text-white">
              Remove picture
            </button>
          ) : null}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function DeleteOfferSheet({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await marketApi.deleteOffer(offer.id);
      void queryClient.invalidateQueries({ queryKey: marketKeys.myOffers() });
      void queryClient.invalidateQueries({ queryKey: [...marketKeys.all, "browse"] });
      router.push("/dashboard/store/offers");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t delete it. Try again.");
      setBusy(false);
    }
  };
  return (
    <Sheet
      title="Delete this offer?"
      onClose={onClose}
      footer={
        <PrimaryButton tone="danger" busy={busy} onClick={remove}>
          Delete offer
        </PrimaryButton>
      }
    >
      <div className="space-y-4 pt-1">
        <p className="text-[15px] leading-relaxed text-white/65">
          {offer.sold > 0
            ? `“${offer.title}” has orders, so it’s taken off sale instead. Its orders stay as they are.`
            : `“${offer.title}” will be removed for good.`}
        </p>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
