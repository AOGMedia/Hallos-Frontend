import { MarketApiError, type BrowseParams, type MarketBackend } from "./api";
import type {
  ApplyInput,
  CheckoutResult,
  Currency,
  Earnings,
  FulfillmentState,
  MarketConfig,
  Offer,
  OfferCard,
  OfferInput,
  OfferPage,
  Order,
  PayMethod,
  Refund,
  Store,
  Vendor,
  VendorUpdate,
} from "./types";

/**
 * A fake marketplace backend for demos and development
 * (NEXT_PUBLIC_MARKETPLACE_MOCK=1). It follows README.md's rules: wallet
 * payments settle at once, card payments come back through ?payment=done,
 * stock is held, sellers can't buy their own offers. State lives in
 * sessionStorage so a card checkout round trip keeps it. Never shipped to
 * people unless that flag is set.
 */

const STORAGE_KEY = "hallos.marketplace.mock.v2";
const APPROVE_AFTER_MS = 6000;
const REVIEW_ABOVE_MINOR: Record<Currency, number> = { NGN: 50_000_000, USD: 500_000 };
const COMMISSION_PERCENT = 10;

interface MockOffer extends Offer {
  storeSlug: string;
}

interface MockStore extends Store {
  active: boolean;
  mine: boolean;
}

interface State {
  stores: MockStore[];
  offers: MockOffer[];
  orders: Order[];
  wallet: Record<Currency, number>;
  vendor: (Omit<Vendor, "store" | "status"> & { slug: string; appliedAt: number; status: Vendor["status"] }) | null;
  seq: number;
}

const now = () => new Date().toISOString();
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

function seed(): State {
  const stores: MockStore[] = [
    { slug: "ada-studio", name: "Ada Studio", logoUrl: null, description: "Design templates and brand kits for small businesses.", country: "NG", offerCount: 0, createdAt: daysAgo(90), active: true, mine: false },
    { slug: "tutor-tobi", name: "Tutor Tobi", logoUrl: null, description: "WAEC and JAMB maths coaching, one to one or in small groups.", country: "NG", offerCount: 0, createdAt: daysAgo(60), active: true, mine: false },
    { slug: "kente-co", name: "Kente & Co", logoUrl: null, description: "Handmade bags and accessories, shipped across Nigeria.", country: "NG", offerCount: 0, createdAt: daysAgo(40), active: true, mine: false },
    { slug: "codecraft", name: "CodeCraft", logoUrl: null, description: "Starter kits and code reviews for new developers.", country: "US", offerCount: 0, createdAt: daysAgo(25), active: true, mine: false },
  ];
  const o = (id: string, storeSlug: string, title: string, type: Offer["type"], priceMinor: number, currency: Currency, stock: number | null, description: string, sold: number): MockOffer => ({
    id, storeSlug, title, type, priceMinor, currency, stock, description, sold, imageUrl: null, images: [], active: true,
    store: { slug: storeSlug, name: stores.find((s) => s.slug === storeSlug)!.name, logoUrl: null },
    createdAt: daysAgo(20), updatedAt: daysAgo(3),
  });
  const offers: MockOffer[] = [
    o("of-101", "ada-studio", "Instagram brand kit (30 templates)", "digital", 750_000, "NGN", null, "Thirty editable Canva templates for posts and stories, with a colour and font guide. You get the download link right after paying.", 142),
    o("of-102", "ada-studio", "Logo review and feedback", "service", 1_500_000, "NGN", 12, "Send your logo and get a recorded walkthrough with clear fixes within 3 working days.", 37),
    o("of-103", "tutor-tobi", "JAMB maths crash course pack", "digital", 500_000, "NGN", null, "Past questions with worked answers, organised by topic, plus a 4 week study plan.", 310),
    o("of-104", "tutor-tobi", "One to one maths session (1 hour)", "service", 1_000_000, "NGN", 8, "A live session on the topic you choose. Book a time after paying.", 64),
    o("of-105", "kente-co", "Kente tote bag", "physical", 2_400_000, "NGN", 5, "Handwoven kente front, canvas back, lined inside. Ships in 3 to 5 days.", 21),
    o("of-106", "kente-co", "Beaded card holder", "physical", 650_000, "NGN", 0, "Holds 6 cards. Every piece is slightly different.", 48),
    o("of-107", "codecraft", "Next.js starter kit", "digital", 2_900, "USD", null, "Auth, payments and a dashboard wired up, with a step by step setup guide.", 89),
    o("of-108", "codecraft", "Code review (up to 500 lines)", "service", 4_500, "USD", null, "Written review with priorities and examples, back within 48 hours.", 15),
  ];
  for (const s of stores) s.offerCount = offers.filter((x) => x.storeSlug === s.slug && x.active).length;
  return { stores, offers, orders: [], wallet: { NGN: 2_500_000, USD: 4_000 }, vendor: null, seq: 1000 };
}

let cached: State | null = null;
function state(): State {
  if (cached) return cached;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    cached = raw ? (JSON.parse(raw) as State) : seed();
  } catch {
    cached = seed();
  }
  return cached;
}
function save(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // Storage full or blocked: the demo still works until a reload.
  }
}

/** Feels like a network: answers after a short, slightly random wait. */
async function respond<T>(make: () => T): Promise<T> {
  await new Promise((r) => setTimeout(r, 220 + Math.random() * 260));
  return structuredClone(make());
}
const fail = (status: number, message: string, details?: Record<string, unknown>): never => {
  throw new MarketApiError(message, status, null, details ?? null);
};
const nextId = (prefix: string) => `${prefix}-${++state().seq}`;
const reference = () => `MKT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

/** The pending application becomes approved a few seconds after applying, so the whole flow can be seen. */
function settleVendor(): void {
  const s = state();
  if (s.vendor?.status === "pending" && Date.now() - s.vendor.appliedAt > APPROVE_AFTER_MS) {
    s.vendor.status = "approved";
    const store = s.stores.find((x) => x.slug === s.vendor!.slug);
    if (store) store.active = true;
    save();
  }
}

const visibleStore = (st: MockStore) => st.active && (!st.mine || state().vendor?.status === "approved");
const card = (x: MockOffer): OfferCard => ({ id: x.id, title: x.title, type: x.type, priceMinor: x.priceMinor, currency: x.currency, imageUrl: x.imageUrl, stock: x.stock, store: x.store });
const publicStore = (st: MockStore): Store => ({ slug: st.slug, name: st.name, logoUrl: st.logoUrl, description: st.description, country: st.country, offerCount: st.offerCount, createdAt: st.createdAt });
const publicOffers = () => state().offers.filter((x) => x.active && visibleStore(state().stores.find((s) => s.slug === x.storeSlug)!));

function vendorView(): Vendor | null {
  const s = state();
  if (!s.vendor) return null;
  const store = s.stores.find((x) => x.slug === s.vendor!.slug)!;
  const { id, status, displayName, country, rejectionReason, payouts, createdAt } = s.vendor;
  return { id, status, displayName, country, rejectionReason, payouts, createdAt, store: { ...publicStore(store), active: store.active } };
}

function makeOrder(offer: MockOffer, quantity: number, method: PayMethod, paid: boolean): Order {
  const gross = offer.priceMinor * quantity;
  const commission = Math.round((gross * COMMISSION_PERCENT) / 100);
  return {
    id: nextId("ord"),
    reference: reference(),
    offer: { id: offer.id, title: offer.title, type: offer.type, imageUrl: offer.imageUrl },
    store: offer.store,
    method,
    currency: offer.currency,
    quantity,
    grossMinor: gross,
    commissionMinor: commission,
    vendorNetMinor: gross - commission,
    paymentState: paid ? "paid" : "pending",
    fulfillment: { state: "unfulfilled", note: null, updatedAt: null },
    refunds: [],
    createdAt: now(),
    paidAt: paid ? now() : null,
  };
}

function seedMySales(slug: string, name: string): void {
  // A few demo sales on the new store, so the seller screens have something to show.
  const s = state();
  const mine = s.offers.filter((x) => x.storeSlug === slug);
  if (!mine.length) return;
  const buyers = ["Chiamaka O.", "Emeka N.", "Halima B."];
  buyers.forEach((buyer, i) => {
    const order = makeOrder(mine[i % mine.length], 1, i === 1 ? "card" : "wallet", true);
    order.buyer = { id: 900 + i, name: buyer };
    order.store = { slug, name, logoUrl: null };
    order.createdAt = order.paidAt = daysAgo(i + 1);
    if (i === 2) order.fulfillment = { state: "fulfilled", note: "Sent to your email.", updatedAt: daysAgo(1) };
    mine[i % mine.length].sold += 1;
    s.orders.push(order);
  });
}

const config = (): MarketConfig => {
  settleVendor();
  return {
    enabled: true,
    commissionPercent: COMMISSION_PERCENT,
    cardPayments: { NGN: true, USD: true },
    countries: [
      { code: "NG", name: "Nigeria" },
      { code: "GH", name: "Ghana" },
      { code: "KE", name: "Kenya" },
      { code: "US", name: "United States" },
      { code: "GB", name: "United Kingdom" },
    ],
    seller: state().vendor ? { status: state().vendor!.status } : null,
  };
};

export const mockBackend: MarketBackend = {
  config: () => respond(config),

  browse: (params: BrowseParams) =>
    respond(() => {
      const q = params.q?.trim().toLowerCase() ?? "";
      const items = publicOffers()
        .filter((x) => (!params.type || x.type === params.type) && (!q || `${x.title} ${x.store.name}`.toLowerCase().includes(q)))
        .sort((a, b) => b.sold - a.sold)
        .map(card);
      return { items, pagination: { page: 1, totalPages: 1, total: items.length } };
    }),

  store: (slug: string) =>
    respond(() => {
      settleVendor();
      const st = state().stores.find((x) => x.slug === slug);
      if (!st || !visibleStore(st)) return fail(404, "This store isn’t available.");
      return { store: publicStore(st), offers: publicOffers().filter((x) => x.storeSlug === slug).map(card) };
    }),

  offer: (offerId: string) =>
    respond((): OfferPage => {
      settleVendor();
      const x = state().offers.find((o) => o.id === offerId);
      const st = x && state().stores.find((s) => s.slug === x.storeSlug);
      if (!x || !st || (!x.active && !st.mine) || (!visibleStore(st) && !st.mine)) return fail(404, "This offer isn’t available.");
      const reason = st.mine ? "own_offer" : !st.active ? "store_closed" : x.stock === 0 ? "sold_out" : !x.active ? "unavailable" : null;
      return {
        ...card(x),
        images: x.images,
        description: x.description,
        store: publicStore(st),
        purchase: { canBuy: !reason, reason, maxQuantity: x.type === "physical" ? Math.min(10, x.stock ?? 10) : 1 },
      };
    }),

  checkout: (offerId: string, body: { quantity: number; method: PayMethod }) =>
    respond((): CheckoutResult => {
      const s = state();
      const x = s.offers.find((o) => o.id === offerId);
      if (!x || !x.active) return fail(404, "This offer isn’t available.");
      if (s.stores.find((st) => st.slug === x.storeSlug)?.mine) return fail(403, "You can’t buy from your own store.");
      if (x.stock !== null && x.stock < body.quantity) return fail(409, "There aren’t enough left. Try a smaller quantity.");
      const amount = x.priceMinor * body.quantity;
      if (amount >= REVIEW_ABOVE_MINOR[x.currency]) {
        const order = makeOrder(x, body.quantity, body.method, false);
        order.paymentState = "manual_review";
        s.orders.push(order);
        save();
        return { status: "review", order };
      }
      if (body.method === "wallet") {
        if (s.wallet[x.currency] < amount) {
          return fail(402, "Your wallet doesn’t have enough for this.", {
            amountMinor: amount,
            balanceMinor: s.wallet[x.currency],
            shortfallMinor: amount - s.wallet[x.currency],
            currency: x.currency,
          });
        }
        s.wallet[x.currency] -= amount;
        if (x.stock !== null) x.stock -= body.quantity;
        x.sold += body.quantity;
        const order = makeOrder(x, body.quantity, "wallet", true);
        s.orders.push(order);
        save();
        return { status: "paid", order };
      }
      if (x.stock !== null) x.stock -= body.quantity;
      const order = makeOrder(x, body.quantity, "card", false);
      s.orders.push(order);
      save();
      // Stands in for the card checkout page: straight back with a reference.
      return { status: "checkout", orderId: order.id, url: `/marketplace/offers/${x.id}?payment=done&reference=${order.id}` };
    }),

  verify: (ref: string) =>
    respond(() => {
      const s = state();
      const order = s.orders.find((o) => o.id === ref) ?? fail(404, "We couldn’t find that payment.");
      if (order.paymentState === "pending") {
        order.paymentState = "paid";
        order.paidAt = now();
        const x = s.offers.find((o) => o.id === order.offer.id);
        if (x) x.sold += order.quantity;
        save();
      }
      return order;
    }),

  myOrders: () => respond(() => state().orders.filter((o) => !o.buyer).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
  order: (orderId: string) => respond(() => state().orders.find((o) => o.id === orderId && !o.buyer) ?? fail(404, "This order isn’t available.")),

  requestRefund: (orderId: string, reason: string) =>
    respond((): Refund => {
      const order = state().orders.find((o) => o.id === orderId) ?? fail(404, "This order isn’t available.");
      if (order.paymentState !== "paid") return fail(409, "Only paid orders can be refunded.");
      const refund: Refund = { id: nextId("ref"), status: "pending", amountMinor: order.grossMinor, reason, createdAt: now() };
      order.refunds.unshift(refund);
      save();
      return refund;
    }),

  vendor: () =>
    respond(() => {
      settleVendor();
      return vendorView();
    }),

  apply: (input: ApplyInput) =>
    respond(() => {
      const s = state();
      if (s.vendor) return fail(409, "You’ve already applied.");
      let slug = input.displayName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "my-store";
      if (s.stores.some((x) => x.slug === slug)) slug = `${slug}-${s.seq}`;
      s.stores.push({ slug, name: input.displayName, logoUrl: null, description: input.description ?? "", country: input.country, offerCount: 0, createdAt: now(), active: false, mine: true });
      s.vendor = { id: nextId("ven"), status: "pending", displayName: input.displayName, country: input.country, rejectionReason: null, payouts: { ready: true, action: null }, createdAt: now(), slug, appliedAt: Date.now() };
      save();
      return vendorView()!;
    }),

  updateVendor: (input: VendorUpdate) =>
    respond(() => {
      const s = state();
      if (!s.vendor) return fail(404, "You don’t have a store yet.");
      const store = s.stores.find((x) => x.slug === s.vendor!.slug)!;
      if (input.displayName) s.vendor.displayName = input.displayName;
      if (input.store) {
        if (input.store.name !== undefined) store.name = input.store.name;
        if (input.store.description !== undefined) store.description = input.store.description;
        if (input.store.logoUrl !== undefined) store.logoUrl = input.store.logoUrl;
        if (input.store.active !== undefined) store.active = input.store.active;
        for (const x of s.offers.filter((o) => o.storeSlug === store.slug)) x.store = { slug: store.slug, name: store.name, logoUrl: store.logoUrl };
      }
      save();
      return vendorView()!;
    }),

  startOnboarding: () => respond(() => ({ url: "/dashboard/store" })),

  myOffers: () =>
    respond(() => {
      const slug = state().vendor?.slug;
      return state().offers.filter((x) => x.storeSlug === slug).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }),

  createOffer: (input: OfferInput) =>
    respond((): Offer => {
      const s = state();
      if (!s.vendor) return fail(404, "You don’t have a store yet.");
      if (input.active && s.vendor.status !== "approved") return fail(403, "You can publish once your store is approved. Save it as a draft for now.");
      if (input.active && !input.images.length) return fail(422, "Add at least one photo to publish.");
      const store = s.stores.find((x) => x.slug === s.vendor!.slug)!;
      const offer: MockOffer = { ...input, imageUrl: input.images[0] ?? null, id: nextId("of"), storeSlug: store.slug, store: { slug: store.slug, name: store.name, logoUrl: store.logoUrl }, sold: 0, createdAt: now(), updatedAt: now() };
      s.offers.push(offer);
      store.offerCount = s.offers.filter((x) => x.storeSlug === store.slug && x.active).length;
      if (input.active && !s.orders.some((o) => o.store.slug === store.slug)) seedMySales(store.slug, store.name);
      save();
      return offer;
    }),

  updateOffer: (offerId: string, input: Partial<OfferInput>) =>
    respond((): Offer => {
      const s = state();
      const offer = s.offers.find((x) => x.id === offerId && x.storeSlug === s.vendor?.slug) ?? fail(404, "This offer isn’t yours.");
      if (input.active && s.vendor?.status !== "approved") return fail(403, "You can publish once your store is approved.");
      const images = input.images ?? offer.images;
      if ((input.active ?? offer.active) && !images.length) return fail(422, "Add at least one photo to publish.");
      Object.assign(offer, input, { images, imageUrl: images[0] ?? null, updatedAt: now() });
      const store = s.stores.find((x) => x.slug === offer.storeSlug)!;
      store.offerCount = s.offers.filter((x) => x.storeSlug === store.slug && x.active).length;
      save();
      return offer;
    }),

  deleteOffer: (offerId: string) =>
    respond(() => {
      const s = state();
      const offer = s.offers.find((x) => x.id === offerId && x.storeSlug === s.vendor?.slug) ?? fail(404, "This offer isn’t yours.");
      if (s.orders.some((o) => o.offer.id === offerId)) offer.active = false;
      else s.offers = s.offers.filter((x) => x.id !== offerId);
      save();
    }),

  vendorOrders: () =>
    respond(() => {
      const slug = state().vendor?.slug;
      return state().orders.filter((o) => o.buyer && o.store.slug === slug).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }),

  setFulfillment: (orderId: string, fulfillmentState: FulfillmentState, note: string | null) =>
    respond(() => {
      const order = state().orders.find((o) => o.id === orderId && o.buyer) ?? fail(404, "This order isn’t yours.");
      if (order.paymentState !== "paid") return fail(409, "Only paid orders can be updated.");
      order.fulfillment = { state: fulfillmentState, note, updatedAt: now() };
      save();
      return order;
    }),

  earnings: () =>
    respond((): Earnings => {
      const slug = state().vendor?.slug;
      const sales = state().orders.filter((o) => o.buyer && o.store.slug === slug && o.paymentState === "paid");
      const currencies = Array.from(new Set(sales.map((o) => o.currency)));
      return {
        totals: currencies.map((currency) => {
          const mine = sales.filter((o) => o.currency === currency);
          const sum = (pick: (o: Order) => number) => mine.reduce((t, o) => t + pick(o), 0);
          return { currency, salesMinor: sum((o) => o.grossMinor), feesMinor: sum((o) => o.commissionMinor), netMinor: sum((o) => o.vendorNetMinor), pendingMinor: 0 };
        }),
        recent: sales.map((o) => ({ id: `cr-${o.id}`, type: "sale_credit" as const, orderReference: o.reference, amountMinor: o.vendorNetMinor, currency: o.currency, status: "completed" as const, createdAt: o.paidAt ?? o.createdAt })),
      };
    }),

  uploadImage: (file: File) => respond(() => URL.createObjectURL(file)),
};
