/**
 * Coming back to a marketplace checkout after topping up the wallet.
 *
 * Checkout starts the normal wallet top-up and remembers the offer page here.
 * The top-up verify page (/payments/verify) asks for it once the top-up is
 * paid, and sends the buyer straight back to finish. Kept tiny and free of
 * imports: the verify page loads it.
 */

const KEY = "hallos.marketplace.topupReturn";
const FRESH_FOR_MS = 60 * 60_000;

/** Only our own marketplace pages, never an outside address. */
const isSafe = (path: unknown): path is string => typeof path === "string" && path.startsWith("/marketplace/") && !path.startsWith("//");

export function rememberTopUpReturn(path: string): void {
  if (!isSafe(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // Private mode: they land on the wallet as before.
  }
}

/** The page to go back to (once), or null if there's none or it's over an hour old. */
export function takeTopUpReturn(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    return isSafe(path) && typeof at === "number" && Date.now() - at < FRESH_FOR_MS ? path : null;
  } catch {
    return null;
  }
}
