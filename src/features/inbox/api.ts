import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isAxiosError } from "axios";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";

/**
 * The bell: each person's in-app notifications (backend: Hallos-Latest
 * modules/inbox). No timer and no live connection: the unread count is read
 * when a page opens and when the person comes back to the tab, at most once
 * every STALE_MS, so the bell costs one tiny request per visit, not per second.
 */

export interface InboxItem {
  id: string;
  /** e.g. "marketplace.delivered". */
  kind: string;
  title: string;
  body: string;
  /** A path on this site, or null. */
  url: string | null;
  read: boolean;
  createdAt: string;
}

interface InboxPage {
  items: InboxItem[];
  unread: number;
  more: boolean;
}

const BASE = "/api/inbox";
const STALE_MS = 30_000;

/** A server without the inbox yet (older backend) answers 404: treat it as "nothing yet", not an error. */
const missing = (error: unknown) => isAxiosError(error) && error.response?.status === 404;

export const inboxApi = {
  unread: async () => {
    try {
      return (await apiClient.get<{ data: { unread: number } }>(`${BASE}/unread-count`)).data.data.unread;
    } catch (error) {
      if (missing(error)) return 0;
      throw error;
    }
  },
  list: async (before?: string): Promise<InboxPage> => {
    try {
      return (await apiClient.get<{ data: InboxPage }>(BASE, { params: before ? { before } : {} })).data.data;
    } catch (error) {
      if (missing(error)) return { items: [], unread: 0, more: false };
      throw error;
    }
  },
  /** Marks these read, or all of them when `ids` is left out. */
  markRead: async (ids?: string[]) => {
    await apiClient.post(`${BASE}/read`, ids ? { ids } : {});
  },
};

export const inboxKeys = {
  all: ["inbox"] as const,
  unread: () => [...inboxKeys.all, "unread"] as const,
  list: () => [...inboxKeys.all, "list"] as const,
};

/** The unread count for the bell's dot. Read on page open and tab focus only; errors just hide the dot. */
export function useUnreadCount() {
  const client = useQueryClient();
  const pathname = usePathname();
  const first = useRef(true);
  const query = useQuery({
    queryKey: inboxKeys.unread(),
    queryFn: inboxApi.unread,
    staleTime: STALE_MS,
    refetchOnWindowFocus: true,
    retry: false,
  });
  // The header stays mounted while people move between pages, so look again on
  // each new page (React Query skips it while the last answer is fresh).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    client.refetchQueries({ queryKey: inboxKeys.unread(), stale: true });
  }, [pathname, client]);
  return query.data ?? 0;
}

/** The notification list, newest first, 30 at a time. */
export function useInbox() {
  return useInfiniteQuery({
    queryKey: inboxKeys.list(),
    queryFn: ({ pageParam }) => inboxApi.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.more ? last.items[last.items.length - 1]?.createdAt : undefined),
    staleTime: STALE_MS,
  });
}

/** Marks read straight away on screen, then tells the server; the dot follows. */
export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => inboxApi.markRead(ids),
    onMutate: (ids) => {
      const matches = (item: InboxItem) => !ids || ids.includes(item.id);
      let changed = 0;
      client.setQueryData<InfiniteData<InboxPage>>(inboxKeys.list(), (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => {
              if (item.read || !matches(item)) return item;
              changed += 1;
              return { ...item, read: true };
            }),
          })),
        },
      );
      client.setQueryData<number>(inboxKeys.unread(), (n) => (ids ? Math.max(0, (n ?? 0) - changed) : 0));
    },
    onSettled: () => client.invalidateQueries({ queryKey: inboxKeys.unread() }),
  });
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });
const STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [["minute", 60], ["hour", 3600], ["day", 86400], ["week", 604800]];

/** "now", "5 min. ago", "yesterday", or a date for anything older than a month. */
export function whenLabel(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  if (Math.abs(seconds) < 45) return "now";
  if (Math.abs(seconds) > 30 * 86400) return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  let unit: Intl.RelativeTimeFormatUnit = "minute";
  let size = 60;
  for (const [u, s] of STEPS) if (Math.abs(seconds) >= s) [unit, size] = [u, s];
  return relative.format(Math.round(seconds / size), unit);
}
