"use client";

import { memo, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, Loader2, Search, ShieldCheck, ShieldOff } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { resolveAvatarUrl } from "@/components/ui/Avatar";
import { tap } from "../../lib/haptics";
import { roomApi } from "../api";
import type { RoomPerson } from "../feed";
import { useRoom } from "../store";
import { nameColour } from "./ChatView";

const SHOW_MAX = 500;

/**
 * The eye in the top bar: how many people are really in the room (each person
 * once), and tapping it lists them, host and co-hosts first.
 */
export const WatchingButton = memo(function WatchingButton({ people }: { people: RoomPerson[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const myId = useRoom((s) => s.me.userId);
  const hostId = useRoom((s) => s.host.id);
  const cohostIds = useRoom((s) => s.cohosts.map((c) => c.userId).join(","));
  const roomId = useRoom((s) => s.id);
  const amHost = useRoom((s) => s.me.role === "host");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The host makes someone a co-host (or not) from here. The room updates from the server's event.
  const setCohost = async (userId: number, on: boolean) => {
    tap();
    setBusyId(userId);
    setError(null);
    try {
      await roomApi.cohost(roomId, userId, on);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  const sorted = useMemo(() => {
    const cohosts = new Set(cohostIds.split(",").filter(Boolean).map(Number));
    const rank = (p: RoomPerson) => (p.userId === hostId ? 0 : cohosts.has(p.userId) ? 1 : p.userId === myId ? 2 : 3);
    const needle = q.trim().toLowerCase();
    return people
      .filter((p) => !needle || p.name.toLowerCase().includes(needle))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
      .map((p) => ({ ...p, role: p.userId === hostId ? "Host" : cohosts.has(p.userId) ? "Co-host" : null }));
  }, [people, q, hostId, cohostIds, myId]);

  if (!people.length) return null;
  const count = people.length;
  return (
    <>
      <button
        type="button"
        data-testid="watching-button"
        onClick={() => {
          tap();
          setOpen(true);
        }}
        aria-label={`${count} in the room. See who`}
        className="pointer-events-auto flex h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-full bg-black/45 px-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-black/60"
      >
        <Eye className="h-4 w-4" aria-hidden />
        <span className="tabular-nums">{count.toLocaleString("en-US")}</span>
      </button>
      {/* At page level: inside the top bar it would sit under the chat on phones. */}
      {open && typeof document !== "undefined" ? createPortal(<Sheet open={open} onClose={() => setOpen(false)} title={`In the room · ${count.toLocaleString("en-US")}`} icon={<Eye className="h-4 w-4 text-primary" aria-hidden />}>
        <div className="px-3 pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="watching-list">
          {count > 8 ? (
            <label className="mb-2 flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 focus-within:border-primary">
              <Search className="h-4 w-4 text-white/45" aria-hidden />
              <span className="sr-only">Find someone</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Find someone"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder:text-white/40 focus:outline-none"
              />
            </label>
          ) : null}
          {error ? (
            <p role="alert" className="mb-2 rounded-2xl bg-[#f5313b]/15 px-3 py-2 text-sm text-[#ffb3b7]">
              {error}
            </p>
          ) : null}
          {amHost ? <p className="mb-2 px-1 text-xs text-white/50">Co-hosts can push questions, pick hands and keep the chat tidy.</p> : null}
          <ul className="max-h-[60dvh] space-y-0.5 overflow-y-auto overscroll-contain">
            {sorted.slice(0, SHOW_MAX).map((p) => (
              <li key={p.userId} className="flex min-h-12 items-center gap-3 rounded-2xl px-2">
                <Avatar person={p} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium" style={{ color: p.role ? "#fff" : nameColour(p.userId) }}>
                  {p.name}
                  {p.userId === myId ? <span className="ml-1.5 text-white/45">(you)</span> : null}
                </span>
                {p.role ? (
                  <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${p.role === "Host" ? "bg-primary text-white" : "bg-[#3e8bff] text-white"}`}>
                    {p.role}
                  </span>
                ) : null}
                {amHost && p.userId !== hostId && p.userId !== myId ? (
                  <button
                    type="button"
                    data-testid="cohost-toggle"
                    disabled={busyId !== null}
                    onClick={() => void setCohost(p.userId, p.role !== "Co-host")}
                    aria-label={p.role === "Co-host" ? `Remove ${p.name} as co-host` : `Make ${p.name} a co-host`}
                    className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold transition disabled:opacity-50 ${
                      p.role === "Co-host" ? "bg-white/[0.08] text-white/80 hover:bg-white/[0.14]" : "border border-[#3ee8ff]/40 text-[#3ee8ff] hover:bg-[#3ee8ff]/10"
                    }`}
                  >
                    {busyId === p.userId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : p.role === "Co-host" ? (
                      <ShieldOff className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                    )}
                    {p.role === "Co-host" ? "Remove" : "Make co-host"}
                  </button>
                ) : null}
              </li>
            ))}
            {sorted.length > SHOW_MAX ? <li className="px-2 py-3 text-center text-sm text-white/50">And {sorted.length - SHOW_MAX} more</li> : null}
            {!sorted.length ? <li className="px-2 py-6 text-center text-sm text-white/50">Nobody by that name.</li> : null}
          </ul>
        </div>
      </Sheet>, document.body) : null}
    </>
  );
});

function Avatar({ person }: { person: RoomPerson }) {
  const src = resolveAvatarUrl(person.image ?? null);
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-[#0b1020]"
      style={{ backgroundColor: nameColour(person.userId) }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        person.name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
