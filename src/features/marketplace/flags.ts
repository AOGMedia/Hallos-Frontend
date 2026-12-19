/**
 * Build-time switches, on their own so light places (the landing header) can
 * check them without pulling in the marketplace's API and React Query code.
 */
export const MARKET_MOCK = process.env.NEXT_PUBLIC_MARKETPLACE_MOCK === "1";
/** Off unless switched on for this build: no requests, no menu entries. */
export const MARKET_ON = MARKET_MOCK || process.env.NEXT_PUBLIC_MARKETPLACE === "on";
