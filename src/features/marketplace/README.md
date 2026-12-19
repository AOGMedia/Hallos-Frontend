# Marketplace (`features/marketplace`)

People open a store, list offers (digital, service or physical), and other people buy them from their Hallos wallet or by card. Hallos keeps a commission; the seller's share lands in their Hallos wallet and they withdraw it through the existing wallet withdrawal flow.

Ported from the September prototype in `hallos-updates/Hallos-Frontend/artifacts` (commerce), rebuilt on the website's own patterns. The backend does not exist yet: this file is the contract it will implement.

## Switching it on

| Env | Effect |
| --- | --- |
| nothing set | Off. No requests, no menu entries; the pages say the marketplace isn't open. |
| `NEXT_PUBLIC_MARKETPLACE=on` | Talks to the real API under `/api/marketplace`. The server's `/config` still decides (`enabled`). |
| `NEXT_PUBLIC_MARKETPLACE_MOCK=1` | Uses the in-browser fake backend in `mock.ts` (demo and development only). |

## Layout

```
README.md            this contract
index.ts             the screens routes use
types.ts             every shape the API sends and takes
api.ts               typed calls, query keys and React Query hooks; the only place that knows the mock exists
mock.ts              fake backend (a separate chunk, loaded only when the mock flag is set)
lib.ts               money (minor units), status labels, idempotency keys, share and sign-in helpers
components/ui.tsx     the kit: reuses quiz classes' sheet, buttons, fields and pills; adds LinkButton, Chips, Select, ShareButton, NoticeBar
components/states.tsx MarketGate (frame + "not open yet" + loading) and the illustrated empty, missing and error scenes
components/cards.tsx  offer covers, store marks, offer cards and grid, order rows, skeletons
buyer/Browse.tsx     /marketplace and /marketplace/stores/[slug]
buyer/Offer.tsx      /marketplace/offers/[id], the buy bar, checkout and the card checkout return
buyer/Orders.tsx     /dashboard/orders and /dashboard/orders/[id] with refunds
vendor/Store.tsx     the seller frame (header and tabs), applying, the store overview and settings
vendor/Offers.tsx    /dashboard/store/offers and the offer editor
vendor/Orders.tsx    /dashboard/store/orders and updating delivery
```

Every page component is small: data and side effects live in hooks (`useCheckout`, `useCheckoutReturn`, `useOfferForm`, ...), and each screen is a handful of named parts (header, hero, buy bar, receipt, ...).

Routes are thin files in `src/app` that only render a screen from `index.ts`. The sidebar shows Marketplace, Your store and Your orders only when `useMarketEnabled()` says so.

## Conventions

- Envelope: `{ success: true, data }` or `{ success: false, message, field?, details? }` (same as quiz classes).
- **Money is always minor units** (kobo, cents) in integers: `priceMinor`, `grossMinor`, ... Currencies: `NGN`, `USD`.
- Every money-moving POST takes an `Idempotency-Key` header. The website makes one per attempt and reuses it on retry.
- Base path: `/api/marketplace`.

## Routes

### Public

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/config` | `MarketConfig`: enabled, commission, `cardPayments` (whether cards work, per currency; provider names never reach the UI), and the caller's seller state if signed in |
| GET | `/public/offers?q&type&page` | `{ items: OfferCard[], pagination }` (active offers of approved stores) |
| GET | `/public/stores/:slug` | `{ store: Store, offers: OfferCard[] }` |
| GET | `/public/offers/:id` | `OfferPage`: the offer, its store, and `purchase` (can this person buy it, and if not why) |

### Buying (signed in)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/offers/:id/checkout` | `{ quantity, method: "wallet" \| "card" }` + `Idempotency-Key`. Returns `CheckoutResult`: `paid` (wallet), `checkout` (go to `url`), or `review` (held for staff). Short wallet: 402 with `details { amountMinor, balanceMinor, shortfallMinor, currency }`. Own offer: 403. Out of stock: 409. |
| POST | `/orders/verify` | `{ reference }` after card checkout → `Order`. Idempotent. |
| GET | `/orders/mine` | `{ items: Order[] }` |
| GET | `/orders/:id` | `Order` (buyer only) |
| POST | `/orders/:id/refunds` | `{ reason }` + `Idempotency-Key` → `Refund`. Paid orders only; staff decide. |

Card checkout returns to `/marketplace/offers/:id?payment=done&reference=...` (or `payment=cancelled`), like quiz classes.

### Selling (signed in)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/vendor` | `Vendor`, or 404 if they never applied |
| POST | `/vendor/apply` | `{ displayName, country, description? }` → `Vendor` (pending). Slug is made from the name. |
| PATCH | `/vendor` | `{ displayName?, store?: { name?, description?, logoUrl?, active? } }` |
| POST | `/vendor/onboarding` | `{ returnUrl }` → `{ url }` when `vendor.payouts.action === "onboard"` (only if the gateway needs it) |
| GET | `/vendor/offers` | `{ items: Offer[] }` |
| POST | `/vendor/offers` | `OfferInput` → `Offer`. `images` is up to 5 uploaded URLs, cover first; `active: true` with no images is a 422. |
| PATCH | `/vendor/offers/:id` | `Partial<OfferInput>` → `Offer` |
| DELETE | `/vendor/offers/:id` | 204. Offers with orders are only switched off. |
| GET | `/vendor/orders` | `{ items: Order[] }` (paid and later) |
| PATCH | `/vendor/orders/:id/fulfillment` | `{ state, note? }` paid orders only |
| GET | `/vendor/earnings` | `Earnings`: totals and recent wallet credits |
| POST | `/uploads/image` | multipart `image` → `{ url }`. The website shrinks photos to 1600 px (WebP, or JPEG) before sending, so files are normally under 500 KB; reject anything over 5 MB. |

## Rules the website relies on

- Sellers apply; staff approve, reject or suspend. Only approved sellers can publish offers. Suspending a seller switches their offers off.
- A seller can't buy their own offer.
- Photos: `Offer.images` / `OfferPage.images` hold every photo in order (max 5); `imageUrl` on cards and orders is always `images[0]` or null. A published offer needs at least one photo.
- Stock: `null` means unlimited. Checkout holds stock; a failed or abandoned card payment gives it back.
- Orders above the review threshold wait for staff (`review`) before payment.
- The seller's net (`grossMinor - commissionMinor`) is credited to their Hallos wallet once the payment is confirmed. They withdraw with the normal wallet withdrawal.
- Refunds go back the way the money came (wallet or gateway), and the seller's share is taken back from their wallet.
