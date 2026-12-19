"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Loader2, Share2 } from "lucide-react";
import { tap } from "@/features/quiz-classes/lib/haptics";
import { shareLink } from "../lib";

/**
 * The marketplace's UI kit. Sheets, buttons, fields and pills are the ones
 * quiz classes already use, so both feel like one product; only pieces the
 * marketplace adds are defined here.
 */
export {
  Field,
  Pill,
  PrimaryButton,
  SecondaryButton,
  Segmented,
  Sheet,
  Stepper,
  TextArea,
  TextInput,
  Toggle,
  surface,
} from "@/features/quiz-classes/components/ui";
export { success, tap } from "@/features/quiz-classes/lib/haptics";

/** A link that looks like the primary (or secondary) button. */
export function LinkButton({ href, children, tone = "primary", className = "" }: { href: string; children: ReactNode; tone?: "primary" | "secondary"; className?: string }) {
  const look = tone === "primary" ? "bg-primary text-white hover:bg-primary/90" : "border border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.08]";
  return (
    <Link href={href} className={`flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-semibold transition ${look} ${className}`}>
      {children}
    </Link>
  );
}

/** Shares this page (native sheet on phones, copies the link elsewhere and shows a tick). */
export function ShareButton({ title, label, className = "bg-white/[0.06] hover:bg-white/10" }: { title: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Link copied" : label}
      onClick={async () => {
        tap();
        if (await shareLink(title)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }
      }}
      className={`flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-white transition ${className}`}
    >
      {copied ? <Check className="h-5 w-5 text-[#4fe3a0]" /> : <Share2 className="h-5 w-5" />}
    </button>
  );
}

/** Rounded filter chips, the same look as the quiz class filters. */
export function Chips<T extends string | null>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.label}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`flex min-h-10 shrink-0 touch-manipulation items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${
              on ? "bg-white text-[#0d1220]" : "bg-white/[0.06] text-white/75 hover:bg-white/10"
            }`}
          >
            {o.label}
            {o.count !== undefined ? <span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-[#0d1220]/10" : "bg-white/10"}`}>{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff80' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

/** A native select styled like the text fields (phones get their own picker). */
export function Select({ id, value, onChange, options }: { id?: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> }) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ backgroundImage: CHEVRON }}
      className="min-h-[52px] w-full appearance-none rounded-2xl border border-white/10 bg-[#0f1422] bg-[length:16px] bg-[right_16px_center] bg-no-repeat px-4 pr-11 text-[15px] text-white outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-[#0f1422]">
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A small caps heading for a section card ("Receipt", "From the seller"). */
export function Eyebrow({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-[13px] font-semibold uppercase tracking-wider text-white/50">
      {children}
    </h2>
  );
}

export type Notice = { tone: "info" | "success" | "danger"; text: string; busy?: boolean } | null;

const NOTICE_CLASSES = {
  info: "bg-[#5099f8]/12 text-[#b5d3ff]",
  success: "bg-[#14c877]/12 text-[#7ef0bd]",
  danger: "bg-[#f5313b]/12 text-[#ff9a9f]",
} as const;

/** A one-line message at the top of a page (payment checked, saved, failed). */
export function NoticeBar({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <div role="status" className={`mb-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${NOTICE_CLASSES[notice.tone]}`}>
      {notice.busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : null}
      <span>{notice.text}</span>
    </div>
  );
}

/** A red inline error inside a form or a sheet. */
export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-[#f5313b]/10 px-4 py-3 text-sm text-[#ff7a80]">
      {children}
    </p>
  );
}

export function PageSpinner() {
  return (
    <div className="flex justify-center py-16" aria-label="Loading">
      <Loader2 className="h-7 w-7 animate-spin text-white/40" />
    </div>
  );
}
