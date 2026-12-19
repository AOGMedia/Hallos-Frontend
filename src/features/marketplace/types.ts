/**
 * The marketplace contract: every shape the API sends and takes. Money is
 * always in minor units (kobo, cents) as integers. See README.md.
 */

export type Currency = "NGN" | "USD";
export type ProductType = "digital" | "service" | "physical";
export type PayMethod = "wallet" | "card";

export interface MarketConfig {
  enabled: boolean;
  /** Hallos's share of each sale, in percent. */
  commissionPercent: number;
  /** Whether card payments are available in each currency. The provider stays server-side and is never shown. */
  cardPayments: Record<Currency, boolean>;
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

export type PaymentState = "pending" | "paid" | "failed" | "refunded" | "partially_refunded" | "manual_review";
export type FulfillmentState = "unfulfilled" | "processing" | "fulfilled" | "cancelled";
export type RefundStatus = "pending" | "processing" | "succeeded" | "failed" | "rejected";

export interface Refund {
  id: string;
  status: RefundStatus;
  amountMinor: number;
  reason: string;
  createdAt: string;
}

export interface Order {
  id: string;
  /** Short reference people can quote to support, e.g. "MKT-7F3K2Q". */
  reference: string;
  offer: { id: string; title: string; type: ProductType; imageUrl: string | null };
  store: StoreSummary;
  /** Only sellers see who bought. */
  buyer?: { id: number; name: string };
  method: PayMethod;
  currency: Currency;
  quantity: number;
  grossMinor: number;
  commissionMinor: number;
  vendorNetMinor: number;
  paymentState: PaymentState;
  fulfillment: { state: FulfillmentState; note: string | null; updatedAt: string | null };
  refunds: Refund[];
  createdAt: string;
  paidAt: string | null;
}

export type CheckoutResult =
  | { status: "paid"; order: Order }
  | { status: "checkout"; url: string; orderId: string }
  | { status: "review"; order: Order };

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

export interface EarningsLine {
  id: string;
  type: "sale_credit" | "refund_reversal";
  orderReference: string;
  amountMinor: number;
  currency: Currency;
  status: "pending" | "completed" | "failed" | "recovery_due";
  createdAt: string;
}

export interface Earnings {
  totals: Array<{ currency: Currency; salesMinor: number; feesMinor: number; netMinor: number; pendingMinor: number }>;
  recent: EarningsLine[];
}

export interface Page<T> {
  items: T[];
  pagination: { page: number; totalPages: number; total: number };
}
