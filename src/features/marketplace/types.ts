/**
 * The marketplace contract: every shape the API sends and takes. Money is
 * always in minor units (kobo, cents) as integers. See README.md.
 */

export type Currency = "NGN" | "USD";
export type ProductType = "digital" | "service" | "physical";

/** Days, set in Platform settings. The server works out every deadline; the website only uses these in copy. */
export interface MarketTimings {
  /** How long the seller has to deliver (physical: to ship). */
  deliverDays: Record<ProductType, number>;
  /** How long the buyer has to confirm or report a problem after delivery. */
  confirmDays: Record<ProductType, number>;
  /** How long the seller has to reply to a problem before staff decide. */
  replyDays: number;
  /** Extra days added to a new seller's first orders. */
  newSeller: { orders: number; extraDays: number };
}

export interface MarketConfig {
  enabled: boolean;
  /** Hallos's share of each sale, in percent, taken when the money is released to the seller. */
  commissionPercent: number;
  timings: MarketTimings;
  /** Countries a store can be based in. */
  countries: Array<{ code: string; name: string }>;
  /** The signed-in person's seller state, or null for visitors and people who never applied. */
  seller: { status: VendorStatus } | null;
}

export interface StoreSummary {
  slug: string;
  name: string;
  logoUrl: string | null;
}

export interface Store extends StoreSummary {
  description: string;
  country: string;
  offerCount: number;
  /** From buyers who confirmed an order and rated it; null until the first rating. */
  rating: { average: number; count: number } | null;
  createdAt: string;
}

/** A buyer's rating, shown on the store. Only people who confirmed an order can leave one. */
export interface StoreReview {
  id: string;
  stars: number;
  tags: string[];
  comment: string | null;
  /** First name and initial. */
  buyerName: string;
  offerTitle: string;
  createdAt: string;
}

/** What a list or a store shows for one offer. */
export interface OfferCard {
  id: string;
  title: string;
  type: ProductType;
  priceMinor: number;
  currency: Currency;
  /** The cover photo (the first of `images`), or null when there are none. */
  imageUrl: string | null;
  /** null: unlimited. */
  stock: number | null;
  store: StoreSummary;
}

export type PurchaseBlock = "own_offer" | "sold_out" | "store_closed" | "unavailable";

/** At most this many photos per offer; the first is the cover. */
export const MAX_OFFER_IMAGES = 5;

export interface OfferPage extends OfferCard {
  /** Every photo in order, cover first. */
  images: string[];
  description: string;
  store: Store;
  /** Whether this person can buy it now. Visitors get `canBuy: true` and sign in at checkout. */
  purchase: { canBuy: boolean; reason: PurchaseBlock | null; maxQuantity: number };
}

/** The seller's own copy of an offer. */
export interface Offer extends OfferCard {
  images: string[];
  description: string;
  active: boolean;
  sold: number;
  createdAt: string;
  updatedAt: string;
}

export interface OfferInput {
  title: string;
  description: string;
  type: ProductType;
  priceMinor: number;
  currency: Currency;
  stock: number | null;
  /** Up to MAX_OFFER_IMAGES uploaded photo URLs, cover first. Publishing (active) needs at least one. */
  images: string[];
  active: boolean;
}

/**
 * Where an order is. The server decides it; every screen reads it.
 *
 * Paid money is held by Hallos (`escrow.state: "held"`) until the buyer confirms
 * (released to the seller, minus the fee) or it is refunded. Nothing is ever
 * released without a person: a silent buyer sends the order to staff.
 */
export type OrderStage =
  | "in_review" //       large order: staff check it before the wallet is charged
  | "to_deliver" //      paid; the seller has until `delivery.deliverBy`
  | "shipped" //         physical only: on the way
  | "delivered" //       the buyer has until `delivery.confirmBy` to confirm or report
  | "problem" //         the buyer reported one; the seller can reply until `problem.replyBy`
  | "with_hallos" //     staff are deciding (unsolved problem, or no answer from the buyer)
  | "complete" //        released to the seller
  | "cancelled" //       refunded before delivery (seller late or seller cancelled)
  | "refunded"; //       staff refunded all or part after delivery

export interface Escrow {
  state: "held" | "released" | "refunded" | "split";
  /** Hallos's fee, taken only from what is released. */
  feeMinor: number;
  /** What left the hold towards the seller, fee included: the seller got `releasedMinor - feeMinor`. */
  releasedMinor: number;
  refundedMinor: number;
  settledAt: string | null;
}

export interface Delivery {
  deliverBy: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  confirmBy: string | null;
  /** Physical: a tracking number, if the seller has one. */
  tracking: string | null;
  /** The seller's message to the buyer (how to book, what's included...). */
  note: string | null;
  /** Digital: the download. Every open is recorded as proof for staff. */
  download: { opens: number; lastOpenedAt: string | null } | null;
}

export type ProblemReason = "not_arrived" | "damaged" | "not_as_described" | "wrong_item" | "other";

export interface ProblemMessage {
  id: string;
  from: "buyer" | "seller" | "hallos";
  text: string;
  photos: string[];
  at: string;
}

export interface Problem {
  reason: ProblemReason;
  openedAt: string;
  replyBy: string;
  messages: ProblemMessage[];
}

export interface Review {
  stars: number;
  tags: string[];
  comment: string | null;
  createdAt: string;
}

/** What staff decided, shown to both sides. */
export interface Decision {
  outcome: "release" | "refund" | "split";
  refundMinor: number;
  releaseMinor: number;
  note: string;
  decidedAt: string;
}

export interface Order {
  id: string;
  /** Short reference people can quote to support, e.g. "MKT-7F3K2Q". */
  reference: string;
  offer: { id: string; title: string; type: ProductType; imageUrl: string | null };
  store: StoreSummary;
  /** Only sellers see who bought. */
  buyer?: { id: number; name: string; orders: number; problems: number };
  /** Paid from the buyer's wallet in this currency; the seller is paid in the same one. */
  currency: Currency;
  quantity: number;
  grossMinor: number;
  /** What the seller gets if it is all released: gross minus the fee. */
  sellerNetMinor: number;
  stage: OrderStage;
  escrow: Escrow;
  delivery: Delivery;
  problem: Problem | null;
  review: Review | null;
  decision: Decision | null;
  createdAt: string;
  paidAt: string | null;
}

export type CheckoutResult = { status: "paid"; order: Order } | { status: "review"; order: Order };

export interface ConfirmInput {
  stars: number | null;
  tags: string[];
  comment: string | null;
}

export interface ProblemInput {
  reason: ProblemReason;
  text: string;
  photos: string[];
}

export interface MessageInput {
  text: string;
  photos: string[];
}

/** What the seller does next on an order. */
export type DeliverInput =
  | { action: "ship"; tracking: string | null; note: string | null }
  | { action: "deliver"; note: string | null; downloadUrl?: string };

export type VendorStatus = "pending" | "approved" | "rejected" | "suspended";

export interface Vendor {
  id: string;
  status: VendorStatus;
  displayName: string;
  country: string;
  rejectionReason: string | null;
  store: Store & { active: boolean };
  /** `onboard`: the gateway needs details before money can go out (POST /vendor/onboarding). */
  payouts: { ready: boolean; action: "onboard" | null };
  createdAt: string;
}

export interface ApplyInput {
  displayName: string;
  country: string;
  description?: string;
}

export interface VendorUpdate {
  displayName?: string;
  store?: { name?: string; description?: string; logoUrl?: string | null; active?: boolean };
}

/** Why a held amount is still held. */
export type HoldReason = "to_deliver" | "confirming" | "problem" | "with_hallos";

export interface EarningsTotals {
  currency: Currency;
  /** Released to the seller's wallet, all time, after fees. */
  releasedMinor: number;
  feesMinor: number;
  /** Held by Hallos now, after the fee it would cost, split by reason. */
  heldMinor: number;
  held: Record<HoldReason, number>;
}

export interface Earnings {
  totals: EarningsTotals[];
  /** Orders still holding money, newest first. */
  holding: Order[];
  /** Recent releases to the wallet. */
  released: Array<{ orderId: string; title: string; amountMinor: number; currency: Currency; at: string }>;
}

export type WalletBalances = Record<Currency, number>;

export interface Page<T> {
  items: T[];
  pagination: { page: number; totalPages: number; total: number };
}
