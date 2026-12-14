"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Share2, Users } from "lucide-react";
import type { QuizClass } from "../api";
import { contestantApi, contestantKeys } from "../contestant/api";
import { tap } from "../lib/haptics";
import { EmptyScene } from "./EmptyScene";
import { surface } from "./ui";

/**
 * For the host once their quiz is open: the link to share, a join link per
 * team (competitions), and who has registered so far.
 */
export function SharePanel({ quiz }: { quiz: QuizClass }) {
  const confirmed = quiz.registrations?.confirmed ?? 0;
  const contestants = useQuery({
    queryKey: contestantKeys.contestants(quiz.id),
    queryFn: () => contestantApi.contestants(quiz.id),
    enabled: confirmed > 0,
    staleTime: 30_000,
  });
  if (!quiz.shareUrl) return null;

  return (
    <section className={`${surface} space-y-5 p-5`} data-testid="share-panel" aria-labelledby="qc-share">
      <div className="space-y-1">
        <h2 id="qc-share" className="text-[17px] font-semibold text-white">
          Invite contestants
        </h2>
        <p className="text-sm text-white/60">Share the link. Anyone with it can register until the quiz starts.</p>
      </div>
      <LinkRow label="Quiz link" url={quiz.shareUrl} title={quiz.title} />

      {quiz.teamLinks?.length ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-white/90">Team links</p>
          <p className="text-[13px] text-white/50">Send each team its own link and they join that team straight away.</p>
          {quiz.teamLinks.map((link) => {
            const colour = quiz.teams.find((t) => t.id === link.teamId)?.colour;
            return <LinkRow key={link.teamId} label={link.name} url={link.url} title={`${quiz.title}: ${link.name}`} colour={colour} />;
          })}
        </div>
      ) : null}

      <div className="space-y-2">
        {confirmed === 0 ? (
          <EmptyScene layout="inline" kind="no-contestants" title="No one has registered yet" text="Share the link above. Names show here as people join." />
        ) : (
          <p className="flex items-center gap-2 text-sm font-medium text-white/90">
            <Users className="h-4 w-4" aria-hidden />
            {`${confirmed} registered of ${quiz.maxContestants}`}
          </p>
        )}
        {confirmed > 0 ? (
          contestants.isLoading ? (
            <p className="text-[13px] text-white/50">Loading…</p>
          ) : contestants.data?.length ? (
            <ul className="max-h-72 divide-y divide-white/[0.06] overflow-y-auto rounded-2xl border border-white/[0.06]" data-testid="contestant-list">
              {contestants.data.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  {c.team ? <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.team.colour }} /> : null}
                  <span className="min-w-0 flex-1 truncate text-white">{c.name}</span>
                  {c.team ? <span className="shrink-0 text-xs text-white/50">{c.team.name}</span> : null}
                </li>
              ))}
            </ul>
          ) : null
        ) : null}
      </div>
    </section>
  );
}

function LinkRow({ label, url, title, colour }: { label: string; url: string; title: string; colour?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    tap();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the link is visible to copy by hand.
    }
  };
  const share = async () => {
    tap();
    try {
      await navigator.share({ title, url });
    } catch {
      // Closing the share sheet isn't an error.
    }
  };
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0f1422] py-1.5 pl-4 pr-1.5">
      {colour ? <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colour }} /> : null}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-white/50">{label}</p>
        <p className="truncate text-sm text-white">{url.replace(/^https?:\/\//, "")}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
        className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white"
      >
        {copied ? <Check className="h-5 w-5 text-[#4fe3a0]" /> : <Copy className="h-5 w-5" />}
      </button>
      {canShare ? (
        <button
          type="button"
          onClick={share}
          aria-label={`Share ${label.toLowerCase()}`}
          className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <Share2 className="h-5 w-5" />
        </button>
      ) : null}
    </div>
  );
}
