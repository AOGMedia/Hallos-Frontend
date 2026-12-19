import { isAxiosError } from "axios";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { friendlyErrorMessage } from "@/features/network/friendlyError";
import type {
  ApplyInput,
  CheckoutResult,
  Earnings,
  FulfillmentState,
  MarketConfig,
  Offer,
  OfferCard,
  OfferInput,
  OfferPage,
  Order,
  Page,
  PayMethod,
  ProductType,
  Refund,
  Store,
  Vendor,
  VendorUpdate,
} from "./types";

/**
 * The marketplace API (backend contract: README.md) and its React Query hooks.
 * The website uses `marketApi` only; it talks to `/api/marketplace`, or to the
 * in-browser fake in mock.ts when NEXT_PUBLIC_MARKETPLACE_MOCK=1. The fake is a
 * separate chunk that's never downloaded unless that flag is set.
 */

export const MARKET_MOCK = process.env.NEXT_PUBLIC_MARKETPLACE_MOCK === "1";
/** Off unless switched on for this build: no requests, no menu entries. */
export const MARKET_ON = MARKET_MOCK || process.env.NEXT_PUBLIC_MARKETPLACE === "on";

/** What the server said was wrong, ready to show. */
export class MarketApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly field: string | null = null,
    readonly details: Record<string, unknown> | null = null,
  ) {
    super(message);
  }
}

function toError(error: unknown): MarketApiError {
  if (error instanceof MarketApiError) return error;
  if (isAxiosError(error) && error.response) {
    const data = (error.response.data ?? {}) as { field?: string; details?: Record<string, unknown> };
    return new MarketApiError(friendlyErrorMessage(error), error.response.status, data.field ?? null, data.details ?? null);
  }
  return new MarketApiError(friendlyErrorMessage(error), null);
}

/** Unwraps the { success, data } envelope; failures become a MarketApiError. */
async function call<T>(request: Promise<{ data: { data: T } }>): Promise<T> {
  try {
    return (await request).data.data;
  } catch (error) {
    throw toError(error);
  }
}

const BASE = "/api/marketplace";
const id = (value: string) => encodeURIComponent(value);
const keyed = (idempotencyKey: string) => ({ headers: { "Idempotency-Key": idempotencyKey } });

export interface BrowseParams {
  q?: string;
  type?: ProductType;
  page?: number;
}

const httpApi = {
  config: () => call<MarketConfig>(apiClient.get(`${BASE}/config`)),

  browse: (params: BrowseParams) => call<Page<OfferCard>>(apiClient.get(`${BASE}/public/offers`, { params })),
  store: (slug: string) => call<{ store: Store; offers: OfferCard[] }>(apiClient.get(`${BASE}/public/stores/${id(slug)}`)),
  offer: (offerId: string) => call<OfferPage>(apiClient.get(`${BASE}/public/offers/${id(offerId)}`)),

  checkout: (offerId: string, body: { quantity: number; method: PayMethod }, idempotencyKey: string) =>
    call<CheckoutResult>(apiClient.post(`${BASE}/offers/${id(offerId)}/checkout`, body, keyed(idempotencyKey))),
  verify: (reference: string) => call<Order>(apiClient.post(`${BASE}/orders/verify`, { reference })),
  myOrders: () => call<{ items: Order[] }>(apiClient.get(`${BASE}/orders/mine`)).then((d) => d.items),
  order: (orderId: string) => call<Order>(apiClient.get(`${BASE}/orders/${id(orderId)}`)),
  requestRefund: (orderId: string, reason: string, idempotencyKey: string) =>
    call<Refund>(apiClient.post(`${BASE}/orders/${id(orderId)}/refunds`, { reason }, keyed(idempotencyKey))),

  vendor: async (): Promise<Vendor | null> => {
    try {
      return await call<Vendor>(apiClient.get(`${BASE}/vendor`));
    } catch (error) {
      // Never applied: not an error for the page.
      if (error instanceof MarketApiError && error.status === 404) return null;
      throw error;
    }
  },
  apply: (input: ApplyInput) => call<Vendor>(apiClient.post(`${BASE}/vendor/apply`, input)),
  updateVendor: (input: VendorUpdate) => call<Vendor>(apiClient.patch(`${BASE}/vendor`, input)),
  startOnboarding: (returnUrl: string) => call<{ url: string }>(apiClient.post(`${BASE}/vendor/onboarding`, { returnUrl })),

  myOffers: () => call<{ items: Offer[] }>(apiClient.get(`${BASE}/vendor/offers`)).then((d) => d.items),
  createOffer: (input: OfferInput) => call<Offer>(apiClient.post(`${BASE}/vendor/offers`, input)),
  updateOffer: (offerId: string, input: Partial<OfferInput>) => call<Offer>(apiClient.patch(`${BASE}/vendor/offers/${id(offerId)}`, input)),
  deleteOffer: async (offerId: string): Promise<void> => {
    try {
      await apiClient.delete(`${BASE}/vendor/offers/${id(offerId)}`);
    } catch (error) {
      throw toError(error);
    }
  },

  vendorOrders: () => call<{ items: Order[] }>(apiClient.get(`${BASE}/vendor/orders`)).then((d) => d.items),
  setFulfillment: (orderId: string, state: FulfillmentState, note: string | null) =>
    call<Order>(apiClient.patch(`${BASE}/vendor/orders/${id(orderId)}/fulfillment`, { state, note })),
  earnings: () => call<Earnings>(apiClient.get(`${BASE}/vendor/earnings`)),

  uploadImage: (file: File) => {
    const form = new FormData();
    form.append("image", file);
    return call<{ url: string }>(
      apiClient.post(`${BASE}/uploads/image`, form, { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 }),
    ).then((d) => d.url);
  },
};

export type MarketBackend = typeof httpApi;

let backend: Promise<MarketBackend> | null = null;
function impl(): Promise<MarketBackend> {
  if (!backend) backend = MARKET_MOCK ? import("./mock").then((m) => m.mockBackend) : Promise.resolve(httpApi);
  return backend;
}

type Async<F> = F extends (...args: infer A) => Promise<infer R> ? (...args: A) => Promise<R> : never;

/** Same methods as the HTTP API, served by the mock when the mock flag is on. */
export const marketApi = Object.fromEntries(
  (Object.keys(httpApi) as Array<keyof MarketBackend>).map((name) => [
    name,
    async (...args: unknown[]) => {
      const b = await impl();
      return (b[name] as (...a: unknown[]) => Promise<unknown>)(...args);
    },
  ]),
) as { [K in keyof MarketBackend]: Async<MarketBackend[K]> };

// ── Hooks ──────────────────────────────────────────────────────────────────

export const marketKeys = {
  all: ["marketplace"] as const,
  config: () => [...marketKeys.all, "config"] as const,
  browse: (params: BrowseParams) => [...marketKeys.all, "browse", params] as const,
  store: (slug: string) => [...marketKeys.all, "store", slug] as const,
  offer: (offerId: string) => [...marketKeys.all, "offer", offerId] as const,
  myOrders: () => [...marketKeys.all, "orders", "mine"] as const,
  order: (orderId: string) => [...marketKeys.all, "orders", "one", orderId] as const,
  vendor: () => [...marketKeys.all, "vendor"] as const,
  myOffers: () => [...marketKeys.all, "vendor", "offers"] as const,
  vendorOrders: () => [...marketKeys.all, "vendor", "orders"] as const,
  earnings: () => [...marketKeys.all, "vendor", "earnings"] as const,
};

/** Don't retry what can't change on a second try (not found, not allowed, bad input). */
const retryUnlessFinal = (count: number, error: unknown) =>
  !(error instanceof MarketApiError && error.status !== null && error.status >= 400 && error.status < 500) && count < 2;

/** One read, cached for `staleSeconds`; never sent while the marketplace is off for this build. */
function useMarketQuery<T>(queryKey: readonly unknown[], queryFn: () => Promise<T>, staleSeconds: number, enabled = true) {
  return useQuery({ queryKey, queryFn, enabled: MARKET_ON && enabled, staleTime: staleSeconds * 1000, retry: retryUnlessFinal });
}

/** Settings and the caller's seller state. Errors just mean "off", so menus never break. */
export function useMarketConfig() {
  return useQuery({
    queryKey: marketKeys.config(),
    queryFn: marketApi.config,
    enabled: MARKET_ON,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Whether to show marketplace menus. */
export function useMarketEnabled(): boolean {
  const { data } = useMarketConfig();
  return MARKET_ON && Boolean(data?.enabled);
}

export function useBrowse(params: BrowseParams, enabled = true) {
  return useQuery({
    queryKey: marketKeys.browse(params),
    queryFn: () => marketApi.browse(params),
    enabled: MARKET_ON && enabled,
    staleTime: 30_000,
    // Keep the current results on screen while a new search loads.
    placeholderData: keepPreviousData,
    retry: retryUnlessFinal,
  });
}

export const useStore = (slug: string) => useMarketQuery(marketKeys.store(slug), () => marketApi.store(slug), 30);
export const useOffer = (offerId: string) => useMarketQuery(marketKeys.offer(offerId), () => marketApi.offer(offerId), 15);
export const useMyOrders = () => useMarketQuery(marketKeys.myOrders(), marketApi.myOrders, 15);
export const useOrder = (orderId: string) => useMarketQuery(marketKeys.order(orderId), () => marketApi.order(orderId), 10);
export const useMyOffers = (enabled = true) => useMarketQuery(marketKeys.myOffers(), marketApi.myOffers, 15, enabled);
export const useVendorOrders = (enabled = true) => useMarketQuery(marketKeys.vendorOrders(), marketApi.vendorOrders, 15, enabled);
export const useEarnings = (enabled = true) => useMarketQuery(marketKeys.earnings(), marketApi.earnings, 30, enabled);

export function useVendor() {
  return useQuery({
    queryKey: marketKeys.vendor(),
    queryFn: marketApi.vendor,
    enabled: MARKET_ON,
    staleTime: 30_000,
    retry: retryUnlessFinal,
    // While the application is in review, look again now and then (only while the page is open and visible).
    refetchInterval: (query) => (query.state.data?.status === "pending" ? 15_000 : false),
  });
}
