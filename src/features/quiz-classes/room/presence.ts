import { useSyncExternalStore } from "react";

/**
 * How many people other than the host and co-hosts are connected to the call
 * right now (null: no video here, so we don't know). The run sheet uses it to
 * hold Push while the room is empty; the server checks too.
 */
let others: number | null = null;
const listeners = new Set<() => void>();

export function setOthersHere(count: number | null) {
  if (count === others) return;
  others = count;
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const useOthersHere = () => useSyncExternalStore(subscribe, () => others, () => null);
