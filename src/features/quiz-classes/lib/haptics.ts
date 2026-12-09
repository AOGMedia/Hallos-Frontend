/** A light tap on phones that support it (silently nothing elsewhere). */
export function tap(ms = 10): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(ms);
  } catch {
    // Not allowed here: no haptic.
  }
}

/** A firmer double pulse for "done" moments (submitted, paid). */
export function success(): void {
  tap(18);
  setTimeout(() => tap(28), 90);
}
