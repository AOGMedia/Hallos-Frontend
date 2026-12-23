"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useUnreadCount } from "../api";

/** The header bell. The red dot shows only when something is unread. */
export function BellButton({ size = 20 }: { size?: number }) {
  const unread = useUnreadCount();
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <Link
      href="/dashboard/notifications"
      className="relative p-2 text-[#888c94] transition-colors hover:text-text-primary"
      aria-label={label}
      title={label}
    >
      <Bell size={size} />
      {unread > 0 ? <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#f5313b] ring-2 ring-background-dark" /> : null}
    </Link>
  );
}
