/**
 * The room's moments for the chat: someone joined, raised a hand, got one
 * right. Producers push (the video call for joins, the state for hands and
 * wins); the chat shows them between messages. One room at a time, so one
 * feed, cleared when a room opens.
 */
export type FeedItem =
  | { id: string; kind: "join"; userId: number; name: string }
  | { id: string; kind: "hand"; userId: number; name: string }
  | { id: string; kind: "won"; userId: number; name: string; points: number };

type NewFeedItem = FeedItem extends infer F ? (F extends FeedItem ? Omit<F, "id"> : never) : never;

const MAX = 60;
let items: FeedItem[] = [];
let counter = 0;
const listeners = new Set<() => void>();

export function pushFeed(item: NewFeedItem) {
  counter += 1;
  items = [...items.slice(-(MAX - 1)), { ...item, id: `feed-${counter}` } as FeedItem];
  listeners.forEach((l) => l());
}

export function clearFeed() {
  items = [];
  listeners.forEach((l) => l());
}

export const feedItems = () => items;

export function onFeed(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A person in the call, once per person (two tabs or a reconnect count once). */
export interface RoomPerson {
  userId: number;
  name: string;
  image?: string | null;
}

/** Unique, real people from the call's participant list (sessions → people). */
export function uniquePeople(participants: Array<{ userId?: string; name?: string; image?: string }>): RoomPerson[] {
  const seen = new Map<number, RoomPerson>();
  for (const p of participants) {
    const userId = Number(p.userId);
    // Only real, signed-in people: the system user and anonymous sessions have no numeric id.
    if (!Number.isFinite(userId) || userId <= 0 || seen.has(userId)) continue;
    seen.set(userId, { userId, name: p.name || "Guest", image: p.image || null });
  }
  return [...seen.values()];
}
