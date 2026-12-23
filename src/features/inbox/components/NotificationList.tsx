"use client";

import { useRouter } from "next/navigation";
import { Bell, ShoppingBag, Store, type LucideIcon } from "lucide-react";
import { EmptyState } from "@/features/quiz-classes/components/EmptyScene";
import { tap } from "@/features/class-feedback/haptics";
import { useInbox, useMarkRead, whenLabel, type InboxItem } from "../api";

/**
 * The notification list on /dashboard/notifications. Tapping one marks it read
 * and opens what it is about. "Mark all as read" clears the dot.
 */

const iconFor = (kind: string): LucideIcon => (kind.startsWith("marketplace.store_") ? Store : kind.startsWith("marketplace.") ? ShoppingBag : Bell);

// A bell resting on a card, flat brand colours (200 × 156, like the other empty scenes).
const QuietArt = (
  <>
    <circle cx="100" cy="78" r="64" fill="#6a57e5" opacity="0.12" />
    <circle cx="38" cy="36" r="4" fill="#ffb020" />
    <circle cx="166" cy="44" r="3" fill="#5099f8" />
    <path d="M160 106l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#14c877" />
    <rect x="52" y="100" width="96" height="36" rx="8" fill="#1d2436" stroke="rgba(255,255,255,0.14)" />
    <path d="M66 114h40M66 122h24" stroke="rgba(255,255,255,0.2)" strokeWidth="4" strokeLinecap="round" />
    <path d="M100 44a24 24 0 0 0-24 24v14l-6 10h60l-6-10V68a24 24 0 0 0-24-24z" fill="#6a57e5" />
    <circle cx="100" cy="98" r="6" fill="#ffb020" />
    <circle cx="100" cy="40" r="4" fill="#6a57e5" />
    <ellipse cx="100" cy="146" rx="62" ry="6" fill="#000" opacity="0.35" />
  </>
);

function Row({ item, onOpen }: { item: InboxItem; onOpen: (item: InboxItem) => void }) {
  const Icon = iconFor(item.kind);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(item)}
        className={`flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/[0.05] active:bg-white/[0.08] ${item.read ? "" : "bg-white/[0.03]"}`}
      >
        <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${item.read ? "bg-white/[0.06] text-white/50" : "bg-primary/15 text-primary"}`}>
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={`min-w-0 flex-1 truncate text-[15px] ${item.read ? "font-medium text-white/75" : "font-semibold text-white"}`}>{item.title}</span>
            <time dateTime={item.createdAt} className="shrink-0 text-xs text-white/45">
              {whenLabel(item.createdAt)}
            </time>
          </span>
          {item.body ? <span className={`mt-0.5 line-clamp-2 block text-[13px] leading-snug ${item.read ? "text-white/45" : "text-white/65"}`}>{item.body}</span> : null}
        </span>
        {item.read ? null : <span aria-label="Unread" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#f5313b]" />}
      </button>
    </li>
  );
}

function Skeleton() {
  return (
    <ul aria-hidden className="space-y-1">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-start gap-3 px-3 py-3">
          <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-white/[0.06]" />
          <span className="flex-1 space-y-2 pt-1">
            <span className="block h-3.5 w-2/3 animate-pulse rounded bg-white/[0.06]" />
            <span className="block h-3 w-5/6 animate-pulse rounded bg-white/[0.04]" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function NotificationList() {
  const router = useRouter();
  const inbox = useInbox();
  const markRead = useMarkRead();
  const items = inbox.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = items.some((i) => !i.read);

  const open = (item: InboxItem) => {
    tap();
    if (!item.read) markRead.mutate([item.id]);
    if (item.url) router.push(item.url);
  };

  let body;
  if (inbox.isPending) body = <Skeleton />;
  else if (inbox.isError) {
    body = (
      <EmptyState
        art={QuietArt}
        title="Couldn’t load your notifications"
        text="Check your connection and try again."
        action={
          <button type="button" onClick={() => inbox.refetch()} className="rounded-full bg-white/[0.08] px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.12]">
            Try again
          </button>
        }
        testId="inbox-failed"
      />
    );
  } else if (!items.length) {
    body = <EmptyState art={QuietArt} title="You’re all caught up" text="Updates about your orders and your store will show up here." testId="inbox-empty" />;
  } else {
    body = (
      <>
        <ul className="space-y-1">
          {items.map((item) => (
            <Row key={item.id} item={item} onOpen={open} />
          ))}
        </ul>
        {inbox.hasNextPage ? (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => inbox.fetchNextPage()}
              disabled={inbox.isFetchingNextPage}
              className="rounded-full bg-white/[0.06] px-5 py-2.5 text-sm font-semibold text-white/80 hover:bg-white/[0.1] disabled:opacity-60"
            >
              {inbox.isFetchingNextPage ? "Loading…" : "Show older"}
            </button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <section aria-labelledby="inbox-title" className="rounded-3xl border border-white/[0.06] bg-white/[0.02] p-2 sm:p-3">
      <div className="flex items-center justify-between px-3 pb-1 pt-2">
        <h2 id="inbox-title" className="text-base font-semibold text-white">
          Recent
        </h2>
        {unread ? (
          <button type="button" onClick={() => markRead.mutate(undefined)} className="rounded-full px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10">
            Mark all as read
          </button>
        ) : null}
      </div>
      {body}
    </section>
  );
}
