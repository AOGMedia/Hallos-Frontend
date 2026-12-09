"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Loader2, Minus, Plus, X } from "lucide-react";
import { tap } from "../lib/haptics";

/**
 * The building blocks of the quiz class studio: fields, steppers, segmented
 * choices, buttons and a bottom sheet. Dark Hallos surfaces, brand purple for
 * actions, 44px+ touch targets, safe areas respected.
 */

export const surface = "rounded-3xl border border-white/[0.07] bg-[#161c2b]";
const inputBase =
  "w-full rounded-2xl border bg-[#0f1422] px-4 text-[15px] text-white placeholder:text-white/35 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-50";

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  optional,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
  optional?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="flex items-baseline justify-between gap-3 text-sm font-medium text-white/90">
        <span>{label}</span>
        {optional ? <span className="text-xs font-normal text-white/40">Optional</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[13px] text-[#ff7a80]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-white/50">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({
  value,
  onChange,
  invalid,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  return (
    <input
      {...rest}
      value={value}
      aria-invalid={invalid || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputBase} min-h-[52px] ${invalid ? "border-[#ff7a80]" : "border-white/10"} ${rest.className ?? ""}`}
    />
  );
}

export function TextArea({
  value,
  onChange,
  invalid,
  ...rest
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  return (
    <textarea
      {...rest}
      value={value}
      aria-invalid={invalid || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputBase} min-h-[96px] resize-y py-3 leading-relaxed ${invalid ? "border-[#ff7a80]" : "border-white/10"}`}
    />
  );
}

/** A number with − and + buttons, big enough for thumbs. Typing works too. */
export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  decimals = 0,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  decimals?: number;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Number(n.toFixed(decimals))));
  const id = useId();
  // While typing, keep what was typed ("0." or "") and settle it on blur.
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="text-[15px] text-white/90">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <RoundButton label={`Less ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(clamp(value - step))}>
          <Minus className="h-4 w-4" />
        </RoundButton>
        <div className="flex items-baseline gap-1">
          <input
            id={id}
            inputMode={decimals ? "decimal" : "numeric"}
            value={typing ?? String(value)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const text = e.target.value.replace(decimals ? /[^\d.]/g : /\D/g, "");
              setTyping(text);
              const n = Number(text);
              if (text !== "" && Number.isFinite(n) && n >= min && n <= max) onChange(Number(n.toFixed(decimals)));
            }}
            onBlur={() => {
              if (typing !== null) {
                const n = Number(typing);
                onChange(typing === "" || !Number.isFinite(n) ? value : clamp(n));
              }
              setTyping(null);
            }}
            className="w-14 rounded-xl bg-transparent text-center text-[17px] font-semibold tabular-nums text-white outline-none focus:ring-2 focus:ring-primary/40"
          />
          {suffix ? <span className="text-xs text-white/45">{suffix}</span> : null}
        </div>
        <RoundButton label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(clamp(value + step))}>
          <Plus className="h-4 w-4" />
        </RoundButton>
      </div>
    </div>
  );
}

function RoundButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        tap();
        onClick();
      }}
      className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-white/[0.08] text-white transition hover:bg-white/[0.14] active:scale-95 disabled:opacity-30 motion-reduce:transform-none"
    >
      {children}
    </button>
  );
}

/** One choice out of a few, as a segmented control. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string; hint?: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => {
              tap();
              onChange(option.value);
            }}
            className={`min-h-[52px] touch-manipulation rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.99] motion-reduce:transform-none ${
              selected ? "border-primary bg-primary/15 text-white" : "border-white/10 bg-[#0f1422] text-white/75 hover:border-white/20"
            }`}
          >
            <span className="block text-[15px] font-semibold">{option.label}</span>
            {option.hint ? <span className="mt-0.5 block text-xs text-white/50">{option.hint}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <label htmlFor={id} className="text-[15px] text-white/90">
          {label}
        </label>
        {hint ? <p className="text-[13px] text-white/50">{hint}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => {
          tap();
          onChange(!checked);
        }}
        className={`relative h-8 w-[52px] shrink-0 touch-manipulation rounded-full transition ${checked ? "bg-primary" : "bg-white/15"}`}
      >
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? "left-[24px]" : "left-1"}`} />
      </button>
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  busy,
  type = "button",
  tone = "primary",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  type?: "button" | "submit";
  tone?: "primary" | "danger";
}) {
  return (
    <button
      type={type}
      onClick={() => {
        tap();
        onClick?.();
      }}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`flex min-h-[52px] w-full touch-manipulation items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold text-white outline-none transition focus-visible:ring-2 focus-visible:ring-white/70 active:scale-[0.99] disabled:opacity-40 motion-reduce:transform-none ${
        tone === "danger" ? "bg-[#f5313b] hover:bg-[#f5313b]/90" : "bg-primary hover:bg-primary/90"
      }`}
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        tap();
        onClick?.();
      }}
      disabled={disabled}
      className={`flex min-h-[48px] touch-manipulation items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-4 text-[15px] font-medium text-white transition hover:bg-white/[0.08] active:scale-[0.99] disabled:opacity-40 motion-reduce:transform-none ${className}`}
    >
      {children}
    </button>
  );
}

const TONE_CLASSES = {
  neutral: "bg-white/10 text-white/80",
  info: "bg-[#5099f8]/15 text-[#8cbcff]",
  warning: "bg-[#ffb020]/15 text-[#ffc85c]",
  success: "bg-[#14c877]/15 text-[#4fe3a0]",
  danger: "bg-[#f5313b]/15 text-[#ff7a80]",
} as const;

export function Pill({ tone, children }: { tone: keyof typeof TONE_CLASSES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${TONE_CLASSES[tone]}`}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/**
 * A sheet that slides up from the bottom on phones and sits centred on larger
 * screens. Escape and the backdrop close it; focus moves into it.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Kept in a ref so a parent re-render (a new onClose) doesn't re-run the focus effect mid-typing.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] border border-white/[0.08] bg-[#121726] text-white outline-none animate-in slide-in-from-bottom duration-200 sm:max-w-lg sm:rounded-[28px] motion-reduce:animate-none"
      >
        <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-5">
          <h2 id={titleId} className="text-[17px] font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer ? <footer className="border-t border-white/[0.06] px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">{footer}</footer> : null}
      </div>
    </div>
  );
}
