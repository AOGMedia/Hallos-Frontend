# Marketplace (`features/marketplace`)

People open a store, list offers (digital, service or physical), and other people buy them **from their Hallos wallet only** (they top up first, with the normal wallet top-up). **Hallos holds the payment** until the buyer confirms they got it; then Hallos takes its fee and the seller's share lands in their wallet, withdrawn through the normal wallet withdrawal. Refunds always go back to the buyer's wallet. Gateway names never reach the UI.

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
buyer/Offer.tsx      /marketplace/offers/[id] and the buy bar
buyer/Checkout.tsx   the wallet checkout sheet, top up and come back (?resume=1)
buyer/Orders.tsx     /dashboard/orders, /dashboard/orders/[id], and the "Did your order arrive?" card (also on the dashboard home)
buyer/OrderSheets.tsx confirm and rate, report a problem, cancel a late order
components/MoneyTrail.tsx  where the money is: buyer → Hallos → seller
components/Thread.tsx      a problem's conversation, reply box and proof photos
topUpReturn.ts       remembers the checkout so /payments/verify sends the buyer back after a top-up
vendor/Store.tsx     the seller frame (header and tabs), applying, the store overview and settings
vendor/Offers.tsx    /dashboard/store/offers and the offer editor
vendor/Orders.tsx    /dashboard/store/orders: deadlines, ship / deliver / send the download, problems, cancelling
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
| GET | `/config` | `MarketConfig`: enabled, commission (5%), `timings` (from Platform settings), countries, and the caller's seller state if signed in |
| GET | `/public/offers?q&type&page` | `{ items: OfferCard[], pagination }` (active offers of approved stores) |
| GET | `/public/stores/:slug` | `{ store: Store, offers: OfferCard[], reviews: StoreReview[] }` (`store.rating` is the average of confirmed buyers' stars) |
| GET | `/public/offers/:id` | `OfferPage`: the offer, its store, and `purchase` (can this person buy it, and if not why) |

### Buying (signed in)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/offers/:id/checkout` | `{ quantity }` + `Idempotency-Key`. Charges the wallet in the offer's currency (no conversion). Returns `paid` or `review` (held for staff before charging). Short: 402 with `details { amountMinor, balanceMinor, shortfallMinor, currency }`. Own offer: 403. Out of stock: 409. |
| GET | `/orders/mine` | `{ items: Order[] }` |
| GET | `/orders/:id` | `Order` (buyer only) |
| POST | `/orders/:id/confirm` | `{ stars?, tags, comment? }` + key. Stages `shipped`, `delivered`, `problem`, `with_hallos` (no decision yet). Releases: fee taken, net to the seller's wallet. A rating shows on the store. |
| POST | `/orders/:id/problem` | `{ reason, text (10+), photos (≤4) }` + key. From `shipped` or `delivered` (or `with_hallos` with no problem). Money stays held; the seller has `replyDays` to answer. |
| POST | `/orders/:id/messages` | `{ text, photos }` while `problem` or `with_hallos` |
| POST | `/orders/:id/cancel` | + key. Only `to_deliver` past `deliverBy`: full refund to the wallet, stock back. |
| POST | `/orders/:id/download` | → `{ url }` (short-lived). Records the open (`delivery.download.opens`, `lastOpenedAt`): staff use it as proof. |

Wallet balances come from the existing `GET /api/wallet/balance`. Top-up uses the existing `POST /api/wallet/topup/initialize`; the website remembers the offer page and `/payments/verify` sends the buyer back to `/marketplace/offers/:id?resume=1&qty=N` to finish.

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
| POST | `/vendor/orders/:id/deliver` | `DeliverInput`. `ship` (physical, from `to_deliver`, tracking optional) → `shipped`. `deliver` (from `to_deliver` or `shipped`; digital needs `downloadUrl`) → `delivered`, `confirmBy` set. |
| POST | `/vendor/orders/:id/messages` | `{ text, photos }` while `problem` or `with_hallos` |
| POST | `/vendor/orders/:id/cancel` | `{ reason }` + key. Before delivery only: full refund to the buyer. |
| GET | `/vendor/earnings` | `Earnings`: per currency released, fees, held (split by reason), the orders holding money, recent releases |
| POST | `/uploads/image` | multipart `image` → `{ url }`. The website shrinks photos to 1600 px (WebP, or JPEG) before sending, so files are normally under 500 KB; reject anything over 5 MB. |

## Rules the website relies on

- Sellers apply; staff approve, reject or suspend. Only approved sellers can publish offers. Suspending a seller switches their offers off.
- A seller can't buy their own offer.
- Photos: `Offer.images` / `OfferPage.images` hold every photo in order (max 5); `imageUrl` on cards and orders is always `images[0]` or null. A published offer needs at least one photo.
- Stock: `null` means unlimited. Checkout takes stock; a cancelled order gives it back.
- Orders above the review threshold wait for staff (`in_review`) before the wallet is charged.

### Held payments

The server owns `Order.stage` and every deadline; the website only shows them.

```
paid ──► to_deliver ──(physical: ship)──► shipped ──► delivered ──(buyer confirms)──► complete   (released)
             │                                │            │
             │ deliverBy passes: buyer        │            ├─(buyer reports)──► problem ──(replyBy passes / no agreement)──► with_hallos
             │ may cancel ──► cancelled       │            │
             │ seller cancels ──► cancelled ◄─┘            └─(confirmBy passes, no answer)──► with_hallos
                                                                                   staff: release │ refund │ split
```

- Money is held from payment until a person decides: the buyer confirms, or staff release, refund or split. **Nothing is released automatically**; a silent buyer sends the order to staff (`with_hallos`), and the buyer can still confirm or report while it's there.
- The fee (`commissionPercent`, 5%) is taken only from what is released. `sellerNetMinor` is gross minus the fee.
- Timings live in Platform settings (`marketplace.*`): deliver within 1 / 3 / 7 days (digital / service / physical, physical meaning shipped), confirm within 2 / 3 / 5 days of delivery, seller replies to a problem within 3 days, and new sellers get 3 extra days on their first 5 orders. Reminders (push, email, the in-app card) go out during the confirm window.
- Every movement is recorded once against the order (held, released, fee, refunded) so a daily check can match held money to open orders.
- Refunds and cancellations go back to the buyer's wallet in the same currency. Naira items are paid from and to naira wallets; dollar items from and to dollar wallets.
- Flag for staff: repeated buys from one new seller right after card top-ups.
