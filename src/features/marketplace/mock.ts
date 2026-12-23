import { MarketApiError, type BrowseParams, type MarketBackend } from "./api";
import type {
  ApplyInput,
  CheckoutResult,
  ConfirmInput,
  Currency,
  DeliverInput,
  Earnings,
  HoldReason,
  MarketConfig,
  MarketTimings,
  MessageInput,
  Offer,
  OfferCard,
  OfferInput,
  OfferPage,
  Order,
  ProblemInput,
  ProblemMessage,
  Store,
  StoreReview,
  Vendor,
  VendorUpdate,
} from "./types";
import { holdReason } from "./lib";

/**
 * A fake marketplace backend for demos and development
 * (NEXT_PUBLIC_MARKETPLACE_MOCK=1). It follows README.md's rules: wallet only,
 * the money is held until the buyer confirms, problems and silent buyers go to
 * staff, a late seller lets the buyer cancel. Other stores "deliver" a few
 * seconds after you buy so the whole flow can be tried. State lives in
 * sessionStorage. Never shipped to people unless that flag is set.
 */

const STORAGE_KEY = "hallos.marketplace.mock.v3";
const APPROVE_AFTER_MS = 6000;
const AUTO_DELIVER_MS = 8000;
const REVIEW_ABOVE_MINOR: Record<Currency, number> = { NGN: 50_000_000, USD: 500_000 };
const COMMISSION_PERCENT = 5;
const TIMINGS: MarketTimings = {
  deliverDays: { digital: 1, service: 3, physical: 7 },
  confirmDays: { digital: 2, service: 3, physical: 5 },
  replyDays: 3,
  newSeller: { orders: 5, extraDays: 3 },
};

interface MockOffer extends Offer {
  storeSlug: string;
}

interface MockStore extends Store {
  active: boolean;
  mine: boolean;
}

/** `autoAt`: when another store's seller "acts" on your purchase next (demo only). */
type MockOrder = Order & { autoAt?: number };

interface State {
  stores: MockStore[];
  offers: MockOffer[];
  orders: MockOrder[];
  reviews: Array<StoreReview & { storeSlug: string }>;
  wallet: Record<Currency, number>;
  vendor: (Omit<Vendor, "store" | "status"> & { slug: string; appliedAt: number; status: Vendor["status"] }) | null;
  seq: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
const now = () => iso(Date.now());
const ago = (ms: number) => iso(Date.now() - ms);
const ahead = (ms: number) => iso(Date.now() + ms);
const fee = (gross: number) => Math.round((gross * COMMISSION_PERCENT) / 100);

function seed(): State {
  const stores: MockStore[] = [
    { slug: "ada-studio", name: "Ada Studio", logoUrl: null, description: "Design templates and brand kits for small businesses.", country: "NG", offerCount: 0, rating: null, createdAt: ago(90 * DAY), active: true, mine: false },
    { slug: "tutor-tobi", name: "Tutor Tobi", logoUrl: null, description: "WAEC and JAMB maths coaching, one to one or in small groups.", country: "NG", offerCount: 0, rating: null, createdAt: ago(60 * DAY), active: true, mine: false },
    { slug: "kente-co", name: "Kente & Co", logoUrl: null, description: "Handmade bags and accessories, shipped across Nigeria.", country: "NG", offerCount: 0, rating: null, createdAt: ago(40 * DAY), active: true, mine: false },
    { slug: "codecraft", name: "CodeCraft", logoUrl: null, description: "Starter kits and code reviews for new developers.", country: "US", offerCount: 0, rating: null, createdAt: ago(25 * DAY), active: true, mine: false },
  ];
  const o = (id: string, storeSlug: string, title: string, type: Offer["type"], priceMinor: number, currency: Currency, stock: number | null, description: string, sold: number): MockOffer => ({
    id, storeSlug, title, type, priceMinor, currency, stock, description, sold, imageUrl: null, images: [], active: true,
    store: { slug: storeSlug, name: stores.find((s) => s.slug === storeSlug)!.name, logoUrl: null },
    createdAt: ago(20 * DAY), updatedAt: ago(3 * DAY),
  });
  const offers: MockOffer[] = [
    o("of-101", "ada-studio", "Instagram brand kit (30 templates)", "digital", 750_000, "NGN", null, "Thirty editable Canva templates for posts and stories, with a colour and font guide. You get the download right after the seller sends it.", 142),
    o("of-102", "ada-studio", "Logo review and feedback", "service", 1_500_000, "NGN", 12, "Send your logo and get a recorded walkthrough with clear fixes within 3 working days.", 37),
    o("of-103", "tutor-tobi", "JAMB maths crash course pack", "digital", 500_000, "NGN", null, "Past questions with worked answers, organised by topic, plus a 4 week study plan.", 310),
    o("of-104", "tutor-tobi", "One to one maths session (1 hour)", "service", 1_000_000, "NGN", 8, "A live session on the topic you choose. Book a time after paying.", 64),
    o("of-105", "kente-co", "Kente tote bag", "physical", 2_400_000, "NGN", 5, "Handwoven kente front, canvas back, lined inside. Ships in 3 to 5 days.", 21),
    o("of-106", "kente-co", "Beaded card holder", "physical", 650_000, "NGN", 0, "Holds 6 cards. Every piece is slightly different.", 48),
    o("of-107", "codecraft", "Next.js starter kit", "digital", 2_900, "USD", null, "Auth, payments and a dashboard wired up, with a step by step setup guide.", 89),
    o("of-108", "codecraft", "Code review (up to 500 lines)", "service", 4_500, "USD", null, "Written review with priorities and examples, back within 48 hours.", 15),
  ];
  for (const s of stores) s.offerCount = offers.filter((x) => x.storeSlug === s.slug && x.active).length;
  const state: State = { stores, offers, orders: [], reviews: [], wallet: { NGN: 2_500_000, USD: 4_000 }, vendor: null, seq: 1000 };
  cached = state;
  seedPurchases(state);
  return state;
}

/** Your own purchases in every stage worth seeing. */
function seedPurchases(s: State): void {
  const find = (id: string) => s.offers.find((x) => x.id === id)!;
  const tote = makeOrder(find("of-105"), 1, ago(2 * DAY));
  tote.stage = "delivered";
  tote.delivery = { ...tote.delivery, shippedAt: ago(DAY), tracking: "GL-48211", deliveredAt: ago(3 * HOUR), confirmBy: ahead(5 * DAY - 3 * HOUR) };

  const logo = makeOrder(find("of-102"), 1, ago(DAY));

  const kit = makeOrder(find("of-107"), 1, ago(30 * HOUR));
  kit.delivery.deliverBy = ago(6 * HOUR);

  const jamb = makeOrder(find("of-103"), 1, ago(9 * DAY));
  jamb.delivery = { ...jamb.delivery, deliveredAt: ago(8 * DAY), download: { opens: 3, lastOpenedAt: ago(7 * DAY) } };
  release(jamb, ago(7 * DAY));
  jamb.review = { stars: 5, tags: ["As described", "Good quality"], comment: "Clear answers, my son loved it.", createdAt: ago(7 * DAY) };

  s.orders.push(tote, logo, kit, jamb);
  s.reviews.push(
    { id: "rv-1", storeSlug: "tutor-tobi", stars: 5, tags: ["As described", "Good quality"], comment: "Clear answers, my son loved it.", buyerName: "You", offerTitle: jamb.offer.title, createdAt: ago(7 * DAY) },
    { id: "rv-2", storeSlug: "kente-co", stars: 5, tags: ["Well packed", "Good quality"], comment: "Lovely bag, well packed.", buyerName: "Bisi A.", offerTitle: "Kente tote bag", createdAt: ago(12 * DAY) },
    { id: "rv-3", storeSlug: "kente-co", stars: 4, tags: ["As described"], comment: null, buyerName: "Ifeanyi O.", offerTitle: "Beaded card holder", createdAt: ago(20 * DAY) },
  );
  for (const st of s.stores) st.rating = ratingOf(s, st.slug);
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
  tick();
  return structuredClone(make());
}
const fail = (status: number, message: string, details?: Record<string, unknown>): never => {
  throw new MarketApiError(message, status, null, details ?? null);
};
const nextId = (prefix: string) => `${prefix}-${++state().seq}`;
const reference = () => `MKT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

function ratingOf(s: State, slug: string): Store["rating"] {
  const mine = s.reviews.filter((r) => r.storeSlug === slug);
  if (!mine.length) return null;
  return { average: Math.round((mine.reduce((t, r) => t + r.stars, 0) / mine.length) * 10) / 10, count: mine.length };
}

// ── Orders and money ───────────────────────────────────────────────────────

/** New sellers wait longer on their first orders. */
function extraDays(storeSlug: string): number {
  const s = state();
  const store = s.stores.find((x) => x.slug === storeSlug);
  if (!store?.mine) return 0;
  const sold = s.orders.filter((o) => o.store.slug === storeSlug && o.buyer).length;
  return sold < TIMINGS.newSeller.orders ? TIMINGS.newSeller.extraDays : 0;
}

function makeOrder(offer: MockOffer, quantity: number, at = now()): MockOrder {
  const gross = offer.priceMinor * quantity;
  const days = TIMINGS.deliverDays[offer.type] + extraDays(offer.storeSlug);
  return {
    id: nextId("ord"),
    reference: reference(),
    offer: { id: offer.id, title: offer.title, type: offer.type, imageUrl: offer.imageUrl },
    store: offer.store,
    currency: offer.currency,
    quantity,
    grossMinor: gross,
    sellerNetMinor: gross - fee(gross),
    stage: "to_deliver",
    escrow: { state: "held", feeMinor: 0, releasedMinor: 0, refundedMinor: 0, settledAt: null },
    delivery: { deliverBy: iso(Date.parse(at) + days * DAY), shippedAt: null, deliveredAt: null, confirmBy: null, tracking: null, note: null, download: offer.type === "digital" ? { opens: 0, lastOpenedAt: null } : null },
    problem: null,
    review: null,
    decision: null,
    createdAt: at,
    paidAt: at,
  };
}

/** Everything goes to the seller, minus the fee. Credits your wallet when it's your sale. */
function release(order: MockOrder, at = now()): void {
  const f = fee(order.grossMinor);
  order.escrow = { state: "released", feeMinor: f, releasedMinor: order.grossMinor, refundedMinor: 0, settledAt: at };
  order.stage = "complete";
  if (order.buyer) state().wallet[order.currency] += order.grossMinor - f;
}

/** Everything back to the buyer's wallet. */
function refundAll(order: MockOrder, stage: "cancelled" | "refunded"): void {
  order.escrow = { state: "refunded", feeMinor: 0, releasedMinor: 0, refundedMinor: order.grossMinor, settledAt: now() };
  order.stage = stage;
  if (!order.buyer) state().wallet[order.currency] += order.grossMinor;
  const offer = state().offers.find((x) => x.id === order.offer.id);
  if (offer && offer.stock !== null && stage === "cancelled") offer.stock += order.quantity;
}

function markDelivered(order: MockOrder, note: string | null): void {
  const days = TIMINGS.confirmDays[order.offer.type] + extraDays(order.store.slug);
  order.stage = "delivered";
  order.delivery = { ...order.delivery, note: note ?? order.delivery.note, deliveredAt: now(), confirmBy: ahead(days * DAY) };
}

/** Time moves things on: deadlines pass, and other stores deliver your purchases. */
function tick(): void {
  const s = state();
  const t = Date.now();
  let changed = false;
  for (const order of s.orders) {
    if (order.stage === "delivered" && order.delivery.confirmBy && Date.parse(order.delivery.confirmBy) < t) {
      order.stage = "with_hallos";
      changed = true;
    }
    if (order.stage === "problem" && order.problem && Date.parse(order.problem.replyBy) < t) {
      order.stage = "with_hallos";
      changed = true;
    }
    if (!order.buyer && order.autoAt && order.autoAt < t) {
      changed = true;
      if (order.stage === "to_deliver" && order.offer.type === "physical") {
        order.stage = "shipped";
        order.delivery = { ...order.delivery, shippedAt: now(), tracking: "GL-" + Math.floor(10000 + Math.random() * 89999) };
        order.autoAt = t + AUTO_DELIVER_MS;
      } else if (order.stage === "to_deliver" || order.stage === "shipped") {
        markDelivered(order, order.offer.type === "service" ? "Thanks for booking! Here are my notes from the session." : null);
        order.autoAt = undefined;
      } else order.autoAt = undefined;
    }
  }
  if (changed) save();
}

const myPurchase = (orderId: string) => (state().orders.find((o) => o.id === orderId && !o.buyer) as MockOrder | undefined) ?? fail(404, "This order isn’t available.");
const mySale = (orderId: string) => {
  const slug = state().vendor?.slug;
  return (state().orders.find((o) => o.id === orderId && o.buyer && o.store.slug === slug) as MockOrder | undefined) ?? fail(404, "This order isn’t yours.");
};

function addMessage(order: MockOrder, from: ProblemMessage["from"], input: MessageInput): void {
  if (!order.problem) return fail(409, "There’s no open problem on this order.");
  if (order.stage !== "problem" && order.stage !== "with_hallos") return fail(409, "This problem is closed.");
  const text = input.text.trim();
  if (!text && !input.photos.length) return fail(422, "Write a message or add a photo.");
  order.problem.messages.push({ id: nextId("msg"), from, text, photos: input.photos.slice(0, 4), at: now() });
}

// ── Stores and sellers ─────────────────────────────────────────────────────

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
const publicStore = (st: MockStore): Store => ({ slug: st.slug, name: st.name, logoUrl: st.logoUrl, description: st.description, country: st.country, offerCount: st.offerCount, rating: st.rating, createdAt: st.createdAt });
const publicOffers = () => state().offers.filter((x) => x.active && visibleStore(state().stores.find((s) => s.slug === x.storeSlug)!));

function vendorView(): Vendor | null {
  const s = state();
  if (!s.vendor) return null;
  const store = s.stores.find((x) => x.slug === s.vendor!.slug)!;
  const { id, status, displayName, country, rejectionReason, payouts, createdAt } = s.vendor;
  return { id, status, displayName, country, rejectionReason, payouts, createdAt, store: { ...publicStore(store), active: store.active } };
}

/** A few demo sales on a new store, one in each stage the seller handles. */
function seedMySales(slug: string, name: string): void {
  const s = state();
  const mine = s.offers.filter((x) => x.storeSlug === slug);
  if (!mine.length) return;
  const buyers = [
    { id: 901, name: "Chiamaka O.", orders: 12, problems: 0 },
    { id: 902, name: "Emeka N.", orders: 3, problems: 0 },
    { id: 903, name: "Halima B.", orders: 7, problems: 1 },
    { id: 904, name: "Tunde B.", orders: 5, problems: 0 },
  ];
  buyers.forEach((buyer, i) => {
    const offer = mine[i % mine.length];
    const order = makeOrder(offer, 1, ago((i + 1) * DAY));
    order.buyer = buyer;
    order.store = { slug, name, logoUrl: null };
    if (i === 1) markDelivered(order, "Sent to your email.");
    if (i === 2) {
      markDelivered(order, null);
      order.stage = "problem";
      order.problem = {
        reason: "not_as_described",
        openedAt: ago(5 * HOUR),
        replyBy: ahead(3 * DAY - 5 * HOUR),
        messages: [{ id: nextId("msg"), from: "buyer", text: "It’s missing the parts the listing says are included.", photos: [], at: ago(5 * HOUR) }],
      };
    }
    if (i === 3) {
      order.delivery = { ...order.delivery, deliveredAt: ago(3 * DAY) };
      release(order, ago(2 * DAY));
    }
    offer.sold += 1;
    s.orders.push(order);
  });
}

const config = (): MarketConfig => {
  settleVendor();
  return {
    enabled: true,
    commissionPercent: COMMISSION_PERCENT,
    timings: TIMINGS,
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

function earnings(): Earnings {
  const slug = state().vendor?.slug;
  const sales = state().orders.filter((o) => o.buyer && o.store.slug === slug);
  const holding = sales.filter((o) => o.escrow.state === "held" && o.stage !== "in_review");
  const currencies = Array.from(new Set(sales.map((o) => o.currency)));
  return {
    totals: currencies.map((currency) => {
      const held = { to_deliver: 0, confirming: 0, problem: 0, with_hallos: 0 } satisfies Record<HoldReason, number>;
      for (const o of holding.filter((x) => x.currency === currency)) held[holdReason(o)] += o.sellerNetMinor;
      const paid = sales.filter((o) => o.currency === currency && o.escrow.releasedMinor > 0);
      return {
        currency,
        releasedMinor: paid.reduce((t, o) => t + o.escrow.releasedMinor - o.escrow.feeMinor, 0),
        feesMinor: paid.reduce((t, o) => t + o.escrow.feeMinor, 0),
        heldMinor: Object.values(held).reduce((a, b) => a + b, 0),
        held,
      };
    }),
    holding: holding.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    released: sales
      .filter((o) => o.escrow.releasedMinor > 0)
      .sort((a, b) => (b.escrow.settledAt ?? "").localeCompare(a.escrow.settledAt ?? ""))
      .map((o) => ({ orderId: o.id, title: o.offer.title, amountMinor: o.escrow.releasedMinor - o.escrow.feeMinor, currency: o.currency, at: o.escrow.settledAt ?? o.createdAt })),
  };
}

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
      const reviews = state()
        .reviews.filter((r) => r.storeSlug === slug)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r): StoreReview => ({ id: r.id, stars: r.stars, tags: r.tags, comment: r.comment, buyerName: r.buyerName, offerTitle: r.offerTitle, createdAt: r.createdAt }));
      return { store: publicStore(st), offers: publicOffers().filter((x) => x.storeSlug === slug).map(card), reviews };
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

  checkout: (offerId: string, body: { quantity: number }) =>
    respond((): CheckoutResult => {
      const s = state();
      const x = s.offers.find((o) => o.id === offerId);
      if (!x || !x.active) return fail(404, "This offer isn’t available.");
      if (s.stores.find((st) => st.slug === x.storeSlug)?.mine) return fail(403, "You can’t buy from your own store.");
      if (x.stock !== null && x.stock < body.quantity) return fail(409, "There aren’t enough left. Try a smaller quantity.");
      const amount = x.priceMinor * body.quantity;
      if (amount >= REVIEW_ABOVE_MINOR[x.currency]) {
        const order = makeOrder(x, body.quantity);
        order.stage = "in_review";
        order.paidAt = null;
        s.orders.push(order);
        save();
        return { status: "review", order };
      }
      if (s.wallet[x.currency] < amount) {
        return fail(402, "Your wallet doesn’t have enough for this.", { amountMinor: amount, balanceMinor: s.wallet[x.currency], shortfallMinor: amount - s.wallet[x.currency], currency: x.currency });
      }
      s.wallet[x.currency] -= amount;
      if (x.stock !== null) x.stock -= body.quantity;
      x.sold += body.quantity;
      const order = makeOrder(x, body.quantity);
      order.autoAt = Date.now() + AUTO_DELIVER_MS;
      s.orders.push(order);
      save();
      return { status: "paid", order };
    }),

  walletBalances: () => respond(() => ({ ...state().wallet })),

  startTopUp: (currency: Currency, amountMinor: number, returnPath: string) =>
    respond(() => {
      // Stands in for the top-up page: the money arrives and you go straight back.
      state().wallet[currency] += amountMinor;
      save();
      return { url: returnPath };
    }),

  myOrders: () => respond(() => state().orders.filter((o) => !o.buyer).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
  order: (orderId: string) => respond(() => myPurchase(orderId)),

  confirmReceived: (orderId: string, input: ConfirmInput) =>
    respond(() => {
      const s = state();
      const order = myPurchase(orderId);
      if (!["delivered", "shipped", "problem", "with_hallos"].includes(order.stage) || order.decision) return fail(409, "This order can’t be confirmed now.");
      release(order);
      if (input.stars) {
        order.review = { stars: input.stars, tags: input.tags, comment: input.comment, createdAt: now() };
        s.reviews.push({ id: nextId("rv"), storeSlug: order.store.slug, ...order.review, buyerName: "You", offerTitle: order.offer.title });
        const st = s.stores.find((x) => x.slug === order.store.slug);
        if (st) st.rating = ratingOf(s, st.slug);
      }
      save();
      return order;
    }),

  reportProblem: (orderId: string, input: ProblemInput) =>
    respond(() => {
      const order = myPurchase(orderId);
      const silent = order.stage === "with_hallos" && !order.problem;
      if (order.stage !== "delivered" && order.stage !== "shipped" && !silent) return fail(409, "You can report a problem once it’s delivered.");
      if (input.text.trim().length < 10) return fail(422, "Tell the seller a little more (at least 10 characters).");
      order.stage = "problem";
      order.problem = {
        reason: input.reason,
        openedAt: now(),
        replyBy: ahead(TIMINGS.replyDays * DAY),
        messages: [{ id: nextId("msg"), from: "buyer", text: input.text.trim(), photos: input.photos.slice(0, 4), at: now() }],
      };
      save();
      return order;
    }),

  sendMessage: (orderId: string, input: MessageInput) =>
    respond(() => {
      const order = myPurchase(orderId);
      addMessage(order, "buyer", input);
      save();
      return order;
    }),

  cancelLate: (orderId: string) =>
    respond(() => {
      const order = myPurchase(orderId);
      if (order.stage !== "to_deliver" || !order.delivery.deliverBy || Date.parse(order.delivery.deliverBy) > Date.now()) {
        return fail(409, "You can cancel once the seller misses the delivery date.");
      }
      refundAll(order, "cancelled");
      order.autoAt = undefined;
      save();
      return order;
    }),

  openDownload: (orderId: string) =>
    respond(() => {
      const order = myPurchase(orderId);
      if (!order.delivery.download || !order.delivery.deliveredAt) return fail(409, "The seller hasn’t sent it yet.");
      order.delivery.download = { opens: order.delivery.download.opens + 1, lastOpenedAt: now() };
      save();
      const file = new Blob([`${order.offer.title}\n\nThis is a demo download from ${order.store.name}.`], { type: "text/plain" });
      return { url: URL.createObjectURL(file) };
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
      s.stores.push({ slug, name: input.displayName, logoUrl: null, description: input.description ?? "", country: input.country, offerCount: 0, rating: null, createdAt: now(), active: false, mine: true });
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

  deliver: (orderId: string, input: DeliverInput) =>
    respond(() => {
      const order = mySale(orderId);
      if (input.action === "ship") {
        if (order.offer.type !== "physical" || order.stage !== "to_deliver") return fail(409, "This order can’t be marked shipped now.");
        order.stage = "shipped";
        order.delivery = { ...order.delivery, shippedAt: now(), tracking: input.tracking?.trim() || null, note: input.note?.trim() || order.delivery.note };
      } else {
        if (order.stage !== "to_deliver" && order.stage !== "shipped") return fail(409, "This order is already delivered.");
        if (order.offer.type === "digital" && !input.downloadUrl?.trim()) return fail(422, "Add the download link.");
        markDelivered(order, input.note?.trim() || null);
      }
      save();
      return order;
    }),

  vendorMessage: (orderId: string, input: MessageInput) =>
    respond(() => {
      const order = mySale(orderId);
      addMessage(order, "seller", input);
      save();
      return order;
    }),

  vendorCancel: (orderId: string, reason: string) =>
    respond(() => {
      const order = mySale(orderId);
      if (order.stage !== "to_deliver" && order.stage !== "shipped") return fail(409, "Only orders you haven’t delivered can be cancelled.");
      if (reason.trim().length < 5) return fail(422, "Tell the buyer why.");
      order.delivery.note = reason.trim();
      refundAll(order, "cancelled");
      save();
      return order;
    }),

  earnings: () => respond(earnings),

  uploadImage: (file: File) => respond(() => URL.createObjectURL(file)),
};
