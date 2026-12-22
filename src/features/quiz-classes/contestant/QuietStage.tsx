"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useSignedIn } from "@/hooks/useSignedIn";
import { quizApi, quizKeys } from "../api";
import { ArenaBackdrop } from "../components/Arena";

/**
 * The quiz classes page with nothing live or coming up: an empty stage under
 * the spotlights ("The stage is quiet. For now."). People who can host also
 * get three short steps and a button to build one. Drawn inline in brand
 * colours, flat shapes only: nothing to load, nothing animated.
 */

const OUTFIT = "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
const CYAN = "#3ee8ff";

const STEPS = [
  { title: "Build your quiz", text: "Your own questions, or pick from our pool." },
  { title: "Set a prize", text: "Reward the top players in MP." },
  { title: "Go live", text: "Host it on camera. Players race to answer." },
];

export function QuietStage({ registeredElsewhere = false }: { registeredElsewhere?: boolean }) {
  const signedIn = useSignedIn();
  // Same query as the menus use; visitors aren't asked (they can't host until they sign in).
  const config = useQuery({ queryKey: quizKeys.config(), queryFn: quizApi.config, enabled: signedIn, staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false });
  const canHost = signedIn && Boolean(config.data?.canHost);

  return (
    <div
      className="@container relative overflow-hidden rounded-[24px] border border-[#24357a] px-5 py-7 text-white sm:px-8 lg:py-9"
      style={{ backgroundColor: "#0a1230" }}
    >
      <ArenaBackdrop />
      <div className="relative" data-testid="empty-no-quizzes">
      <div className="relative grid items-center gap-6 text-center @3xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] @3xl:gap-10 @3xl:text-left">
        <EmptyStageArt className="mx-auto h-auto w-full max-w-[300px] @3xl:max-w-[420px]" />
        <div>
          <span className="inline-block text-[12px] font-bold uppercase tracking-[0.16em]" style={{ color: CYAN }}>
            Stage is set
          </span>
          <p className="mt-3 text-[28px] font-bold uppercase leading-[1] @3xl:text-[38px]" style={{ fontFamily: OUTFIT }}>
            The stage is quiet. <span className="whitespace-nowrap" style={{ color: CYAN }}>For now.</span>
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-white/60">
            {registeredElsewhere ? "Nothing else coming up yet." : "No quiz classes coming up yet."} New ones appear here as soon as they’re approved.
            {canHost ? " Or be the one to host the next." : " Check back soon."}
          </p>
          {canHost ? (
            <Link
              href="/quiz-classes/studio/new"
              data-testid="empty-host"
              className="mt-5 inline-flex h-12 w-full touch-manipulation items-center justify-center rounded-[14px] px-6 text-[15px] font-bold transition active:scale-[0.97] motion-reduce:transform-none sm:w-auto"
              style={{ backgroundColor: CYAN, color: "#06122e" }}
            >
              Host a quiz
            </Link>
          ) : null}
        </div>
      </div>

      {canHost ? (
        <ol aria-label="How hosting works" className="relative mt-7 grid gap-2.5 text-left @3xl:grid-cols-3" data-testid="empty-host-steps">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3">
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[18px] font-bold"
                style={{ fontFamily: OUTFIT, color: CYAN, backgroundColor: "rgba(62,232,255,0.12)" }}
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-bold">{step.title}</span>
                <span className="block text-xs leading-snug text-white/55">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      </div>
    </div>
  );
}

/** Three spotlights on an empty podium with a microphone. */
function EmptyStageArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 190" aria-hidden className={className}>
      <path d="M70 0 L40 150 L120 150 L95 0z" fill="rgba(62,232,255,0.10)" />
      <path d="M230 0 L260 150 L180 150 L205 0z" fill="rgba(62,232,255,0.10)" />
      <path d="M140 0 L110 150 L190 150 L160 0z" fill="rgba(255,200,92,0.13)" />
      <ellipse cx="150" cy="156" rx="120" ry="14" fill="#1b2a63" />
      <rect x="96" y="118" width="36" height="34" rx="4" fill="#1d2b5e" stroke="rgba(255,255,255,0.12)" />
      <rect x="132" y="98" width="36" height="54" rx="4" fill="#6a57e5" />
      <rect x="168" y="126" width="36" height="26" rx="4" fill="#1d2b5e" stroke="rgba(255,255,255,0.12)" />
      <text x="150" y="129" textAnchor="middle" fontFamily={OUTFIT} fontWeight="800" fontSize="18" fill="#fff">
        1
      </text>
      <rect x="148" y="52" width="4" height="46" rx="2" fill="#8a93b8" />
      <rect x="141" y="36" width="18" height="24" rx="9" fill="#c7cbd6" />
      <path d="M141 46h18M141 51h18" stroke="#8a93b8" strokeWidth="1.5" />
      <path d="M44 40l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#ffc85c" />
      <path d="M256 70l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill={CYAN} />
      <circle cx="226" cy="30" r="3" fill="#14c877" />
      <circle cx="70" cy="100" r="2.5" fill="#ff7ab6" />
    </svg>
  );
}
