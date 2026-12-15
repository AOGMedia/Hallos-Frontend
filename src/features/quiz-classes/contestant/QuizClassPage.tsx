"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, ChevronRight, Clock, Hourglass, ListChecks, Loader2, Share2, Trophy, Users } from "lucide-react";
import { MemberBackBar } from "@/components/nav/MemberBackBar";
import { useSignedIn } from "@/hooks/useSignedIn";
import { QuizApiError } from "../api";
import { formatMoney, formatPoints, ordinal } from "../lib/draft";
import { success, tap } from "../lib/haptics";
import { EmptyScene, SceneArt } from "../components/EmptyScene";
import { ArenaCard, ArenaHeading } from "../room/components/ArenaSheet";
import { Pill, PrimaryButton, SecondaryButton, surface } from "../components/ui";
import { contestantApi, contestantKeys, type QuizPage, type Registration } from "./api";
import { RegisterSheet } from "./RegisterSheet";
import { closedReason, countdown, paymentReturn, placesLeft, startLabel, withoutPaymentParams } from "./lib";

type Notice = { tone: "info" | "success" | "danger"; text: string; busy?: boolean } | null;

const NOTICE_CLASSES = {
  info: "bg-[#5099f8]/12 text-[#b5d3ff]",
  success: "bg-[#14c877]/12 text-[#7cf0bd]",
  danger: "bg-[#f5313b]/12 text-[#ff9ca1]",
} as const;

/**
 * One quiz class's page: what it is, when, the prizes, the teams, and the
 * place to register. Also where card checkout returns to (?payment=done).
 */
export function QuizClassPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  const teamToken = params.get("team");
  const key = contestantKeys.page(id, teamToken);
  const query = useQuery({
    queryKey: key,
    queryFn: () => contestantApi.page(id, teamToken),
    staleTime: 15_000,
    retry: (count, error) => !(error instanceof QuizApiError && (error.status === 404 || error.status === 400)) && count < 2,
  });
  const quiz = query.data;
  const [registering, setRegistering] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const handledReturn = useRef(false);

  const setRegistration = (registration: Registration | null) =>
    queryClient.setQueryData<QuizPage>(key, (current) =>
      current
        ? {
            ...current,
            registration,
            registered: current.registered + (registration?.status === "confirmed" && current.registration?.status !== "confirmed" ? 1 : 0) -
              (registration?.status !== "confirmed" && current.registration?.status === "confirmed" ? 1 : 0),
          }
        : current,
    );
  const setRegistrationRef = useRef(setRegistration);
  setRegistrationRef.current = setRegistration;

  // Back from card checkout: ask the gateway how it went, once. Waits for the
  // page to load first, so that first load can't overwrite the confirmed place.
  const loaded = query.isSuccess;
  useEffect(() => {
    if (!loaded || handledReturn.current) return;
    const back = paymentReturn(new URLSearchParams(window.location.search));
    if (!back) return;
    handledReturn.current = true;
    window.history.replaceState(window.history.state, "", withoutPaymentParams(window.location.href));
    if (back.cancelled) {
      setNotice({ tone: "info", text: "Payment cancelled. You haven’t been charged." });
      return;
    }
    if (!back.reference) {
      setNotice({ tone: "info", text: "If you paid, your place appears here within a minute." });
      return;
    }
    setNotice({ tone: "info", text: "Checking your payment…", busy: true });
    contestantApi
      .verify(back.reference)
      .then((registration) => {
        if (registration) setRegistrationRef.current(registration);
        void queryClient.invalidateQueries({ queryKey: contestantKeys.mine() });
        void queryClient.invalidateQueries({ queryKey: contestantKeys.list() });
        if (registration?.status === "confirmed") {
          success();
          setNotice({ tone: "success", text: "Payment received. You’re in!" });
        } else if (registration?.payment?.refundReason) {
          setNotice({ tone: "danger", text: "Your payment arrived after the last place went, so it’s on its way back to you." });
        } else {
          setNotice({ tone: "info", text: "We haven’t received your payment yet. If you paid, your place appears here within a minute." });
        }
      })
      .catch((e) => setNotice({ tone: "danger", text: e instanceof Error ? e.message : "We couldn’t check your payment yet." }));
  }, [loaded, queryClient]);

  const startRegistering = () => {
    tap();
    if (!signedIn) {
      const here = window.location.pathname + window.location.search;
      localStorage.setItem("auth_redirect", here);
      router.push(`/signin?redirect=${encodeURIComponent(here)}`);
      return;
    }
    setRegistering(true);
  };

  const leave = async () => {
    setLeaving(true);
    try {
      setRegistration(await contestantApi.leave(id));
      void queryClient.invalidateQueries({ queryKey: contestantKeys.mine() });
      setNotice({ tone: "info", text: "You’ve left this quiz. You can join again while it’s open." });
    } catch (e) {
      setNotice({ tone: "danger", text: e instanceof Error ? e.message : "Couldn’t leave. Try again." });
    } finally {
      setLeaving(false);
    }
  };

  const share = async () => {
    tap();
    const url = window.location.origin + window.location.pathname + (teamToken ? `?team=${encodeURIComponent(teamToken)}` : "");
    try {
      if (navigator.share) await navigator.share({ title: quiz?.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice({ tone: "success", text: "Link copied." });
      }
    } catch {
      // Closing the share sheet isn't an error.
    }
  };

  if (query.isLoading) {
    return (
      <>
        <MemberBackBar fallbackHref="/quiz-classes" />
        <main className="mx-auto max-w-3xl px-4 pb-32 pt-24 sm:px-6" aria-busy="true">
          <div className="aspect-[16/9] w-full animate-pulse rounded-3xl bg-white/[0.06]" />
          <div className="mt-6 h-8 w-2/3 animate-pulse rounded-xl bg-white/[0.06]" />
          <div className="mt-3 h-5 w-1/3 animate-pulse rounded-xl bg-white/[0.06]" />
        </main>
      </>
    );
  }

  if (!quiz) {
    const missing = query.error instanceof QuizApiError && (query.error.status === 404 || query.error.status === 400);
    return (
      <>
        <MemberBackBar fallbackHref="/quiz-classes" />
        <main className="mx-auto max-w-3xl pt-20">
          <EmptyScene
            layout="page"
            heading="h1"
            kind={missing ? "not-found" : "offline"}
            title={missing ? "This quiz class isn’t available" : "Couldn’t load this quiz class"}
            text={missing ? "It may have been removed, or it isn’t open to everyone yet." : query.error instanceof Error ? query.error.message : "Check your connection and try again."}
            action={
              missing ? (
                <Link
                  href="/quiz-classes"
                  className="flex min-h-12 items-center justify-center rounded-2xl bg-primary px-6 text-[15px] font-semibold text-white transition hover:bg-primary/90"
                >
                  See upcoming quiz classes
                </Link>
              ) : (
                <SecondaryButton onClick={() => void query.refetch()}>Try again</SecondaryButton>
              )
            }
          />
        </main>
      </>
    );
  }

  const short = quiz.pointsShort || "pts";
  const mine = quiz.registration;
  const confirmed = mine?.status === "confirmed";
  const closed = closedReason(quiz);
  const left = placesLeft(quiz);
  const soon = countdown(quiz.startsAt);
  const priceLabel = quiz.pricePoints > 0 && quiz.fees ? `${formatMoney(quiz.fees[quiz.currency].amount, quiz.currency)}` : "Free";
  const room = roomEntry(quiz, confirmed);

  return (
    <>
      <MemberBackBar fallbackHref="/quiz-classes" />
      <main className="mx-auto max-w-3xl px-4 pb-40 pt-24 sm:px-6">
        {notice ? (
          <div role="status" className={`mb-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${NOTICE_CLASSES[notice.tone]}`}>
            {notice.busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : null}
            <span>{notice.text}</span>
          </div>
        ) : null}

        <div className="relative overflow-hidden rounded-3xl bg-[#161c2b]">
          {quiz.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers are user uploads on our storage
            <img src={quiz.coverUrl} alt="" fetchPriority="high" decoding="async" className="aspect-[16/9] w-full object-cover" />
          ) : (
            <div className="flex aspect-[16/9] w-full items-center justify-center bg-[#151a2e]">
              <SceneArt kind="no-quizzes" className="h-3/4 w-auto" />
            </div>
          )}
        </div>

        <header className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {quiz.status === "live" ? <Pill tone="success">Live now</Pill> : null}
            {quiz.status === "cancelled" ? <Pill tone="danger">Cancelled</Pill> : null}
            {quiz.status === "ended" ? <Pill tone="neutral">Ended</Pill> : null}
            <Pill tone={quiz.pricePoints > 0 ? "warning" : "info"}>{priceLabel}</Pill>
            {quiz.kind === "competition" ? <Pill tone="neutral">Team competition</Pill> : null}
          </div>
          <h1 className="text-[26px] font-bold leading-tight text-white sm:text-3xl">{quiz.title}</h1>
          {quiz.series ? (
            <Link
              href={`/quiz-classes/shows/${quiz.series.showId}`}
              data-testid="show-link"
              className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              Episode {quiz.series.episode} · See the whole show
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {quiz.host.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts
                <img src={quiz.host.avatarUrl} alt="" loading="lazy" decoding="async" className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white/80">
                  {quiz.host.name.slice(0, 1)}
                </span>
              )}
              <p className="truncate text-sm text-white/70">
                Hosted by <span className="font-medium text-white">{quiz.host.name}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={share}
              aria-label="Share"
              className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full border border-white/10 text-white/80 transition hover:bg-white/10 active:scale-95"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>
        </header>

        {quiz.replays?.length ? <Replays replays={quiz.replays} /> : null}

        {confirmed ? <YouAreIn quiz={quiz} registration={mine!} soon={soon} leaving={leaving} onLeave={leave} /> : null}

        <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Fact icon={CalendarClock} label="Starts" value={startLabel(quiz.startsAt)} />
          <Fact icon={Clock} label="Length" value={`${quiz.durationMinutes} min`} />
          <Fact icon={ListChecks} label="Questions" value={String(quiz.questionCount)} />
          <Fact icon={Users} label="Places left" value={quiz.status === "open" ? `${left} of ${quiz.maxContestants}` : `${quiz.registered} joined`} />
        </dl>

        {quiz.description ? <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-white/75">{quiz.description}</p> : null}

        <section className={`${surface} mt-6 space-y-3 p-5`} aria-labelledby="qc-prizes">
          <h2 id="qc-prizes" className="flex items-center gap-2 text-[17px] font-semibold text-white">
            <Trophy className="h-5 w-5 text-[#ffc85c]" aria-hidden /> Prizes
          </h2>
          {quiz.rewardPoints > 0 ? (
            <ul className="space-y-2 text-sm">
              {quiz.rewards.positions.map((points, i) => (
                <li key={i} className="flex items-center justify-between gap-3">
                  <span className="text-white/70">{ordinal(i + 1)} place</span>
                  <span className="font-semibold text-white">{formatPoints(points, short)}</span>
                </li>
              ))}
              {quiz.rewards.perCorrect > 0 ? (
                <li className="flex items-center justify-between gap-3">
                  <span className="text-white/70">Each correct answer</span>
                  <span className="font-semibold text-white">{formatPoints(quiz.rewards.perCorrect, short)}</span>
                </li>
              ) : null}
              {quiz.kind === "competition" && quiz.rewards.teamPool > 0 ? (
                <li className="flex items-center justify-between gap-3">
                  <span className="text-white/70">Winning team, shared</span>
                  <span className="font-semibold text-white">{formatPoints(quiz.rewards.teamPool, short)}</span>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="text-sm text-white/55">Played for fun. No prizes this time.</p>
          )}
          <p className="text-[13px] text-white/45">
            Points per correct answer: easy {quiz.points.easy}, medium {quiz.points.medium}, hard {quiz.points.hard}.
          </p>
        </section>

        {quiz.kind === "competition" ? (
          <section className={`${surface} mt-4 space-y-3 p-5`} aria-labelledby="qc-teams">
            <h2 id="qc-teams" className="text-[17px] font-semibold text-white">
              Teams
            </h2>
            <ul className="space-y-2">
              {quiz.teams.map((team) => (
                <li key={team.id} className="flex items-center gap-3">
                  <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: team.colour }}>
                    {team.badge}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-white">
                    {team.name}
                    {mine?.team?.id === team.id && confirmed ? <span className="ml-2 text-xs font-normal text-[#7cf0bd]">Your team</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-white/50">
                    {team.members}
                    {team.cap != null ? ` / ${team.cap}` : ""} joined
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {quiz.sponsor ? (
          <p className="mt-6 text-center text-[13px] text-white/50">
            Sponsored by{" "}
            {quiz.sponsor.url ? (
              <a href={quiz.sponsor.url} target="_blank" rel="noopener noreferrer" className="font-medium text-white/80 underline-offset-4 hover:underline">
                {quiz.sponsor.name}
              </a>
            ) : (
              <span className="font-medium text-white/80">{quiz.sponsor.name}</span>
            )}
          </p>
        ) : null}
      </main>

      {room ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0b0f1a]/95 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-lg">
          <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[15px] font-semibold text-white">
                {quiz.status === "live" ? <span aria-hidden className="h-2 w-2 rounded-full bg-[#f5313b]" /> : null}
                {quiz.status === "live" ? "Live now" : soon ? `Starts ${soon}` : "Starting soon"}
              </p>
              <p className="truncate text-xs text-white/55">{room.hint}</p>
            </div>
            <Link
              href={`/quiz-classes/${quiz.id}/room`}
              data-testid="room-link"
              className="flex min-h-[52px] w-48 shrink-0 items-center justify-center rounded-2xl bg-primary px-4 text-[15px] font-bold text-white transition hover:bg-primary/90 active:scale-[0.98] sm:w-56"
            >
              {room.label}
            </Link>
          </div>
        </div>
      ) : !confirmed ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0b0f1a]/95 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-lg">
          <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-white">{priceLabel}</p>
              <p className="truncate text-xs text-white/55">
                {closed ?? (mine?.status === "pending" ? "Waiting for your payment" : soon ? `Starts ${soon}` : startLabel(quiz.startsAt))}
              </p>
            </div>
            {closed ? null : (
              <div className="w-48 shrink-0 sm:w-56">
                <PrimaryButton onClick={startRegistering}>{signedIn ? (quiz.kind === "competition" ? "Join a team" : "Register") : "Sign in to join"}</PrimaryButton>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {registering ? (
        <RegisterSheet
          quiz={quiz}
          teamToken={teamToken}
          onClose={() => setRegistering(false)}
          onRegistered={(result) => {
            setRegistering(false);
            setRegistration(result.registration);
            void queryClient.invalidateQueries({ queryKey: contestantKeys.mine() });
            setNotice({ tone: "success", text: "You’re in! We’ll remind you before it starts." });
          }}
        />
      ) : null}
    </>
  );
}

/** The room opens to the host and contestants shortly before the start, and to everyone once live. */
const ROOM_EARLY_MS = 30 * 60 * 1000;
function roomEntry(quiz: QuizPage, confirmed: boolean): { label: string; hint: string } | null {
  const live = quiz.status === "live";
  const soon = quiz.status === "open" && quiz.startsAt != null && Date.parse(quiz.startsAt) - Date.now() <= ROOM_EARLY_MS;
  if (quiz.isHost && (live || soon)) return { label: live ? "Back to your room" : "Open your room", hint: "You're the host" };
  if (confirmed && (live || soon)) return { label: live ? "Join the quiz" : "Go to the room", hint: live ? "Raise your hand to answer" : "Check your camera while you wait" };
  if (live) return { label: "Watch live", hint: "Registration has closed. You can still watch." };
  return null;
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#161c2b] px-3.5 py-3">
      <dt className="flex items-center gap-1.5 text-xs text-white/50">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="mt-1 text-[15px] font-semibold text-white">{value}</dd>
    </div>
  );
}

function YouAreIn({
  quiz,
  registration,
  soon,
  leaving,
  onLeave,
}: {
  quiz: QuizPage;
  registration: Registration;
  soon: string | null;
  leaving: boolean;
  onLeave: () => void;
}) {
  const [confirmLeave, setConfirmLeave] = useState(false);
  const paidWith = registration.payment && registration.method !== "free" ? `${formatMoney(registration.payment.amount, registration.payment.currency)} paid by ${registration.method}` : null;
  return (
    <section className="mt-5 space-y-3 rounded-3xl border border-[#14c877]/25 bg-[#14c877]/[0.08] p-5" data-testid="registered" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#14c877] text-white">
          <Check className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[17px] font-semibold text-white">You’re in</p>
          <p className="text-sm text-white/65">
            {[registration.team ? `Team ${registration.team.name}` : null, soon ? `Starts ${soon}` : null, paidWith].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {quiz.status === "open" ? (
        <p className="flex items-start gap-2 text-[13px] text-white/55">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Come back here when it starts. We’ll email you a reminder.
        </p>
      ) : null}
      {registration.method === "free" && quiz.status === "open" ? (
        confirmLeave ? (
          <div className="flex gap-2">
            <SecondaryButton className="flex-1" onClick={() => setConfirmLeave(false)}>
              Stay
            </SecondaryButton>
            <SecondaryButton className="flex-1 text-[#ff7a80]" disabled={leaving} onClick={onLeave}>
              {leaving ? "Leaving…" : "Give up my place"}
            </SecondaryButton>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmLeave(true)} className="min-h-10 text-sm font-medium text-white/60 underline-offset-4 hover:underline">
            Can’t make it? Give up your place
          </button>
        )
      ) : null}
    </section>
  );
}

/** The host's shared recordings of the quiz, to watch after it. Videos load only when played. */
function Replays({ replays }: { replays: NonNullable<QuizPage["replays"]> }) {
  return (
    <section className="mt-6" aria-label="Replay" data-testid="replays">
      <ArenaCard>
        <ArenaHeading tag={replays.length > 1 ? `${replays.length} parts` : "Replay"} title="Watch the" accent="replay" />
        <ol className="space-y-3">
          {replays.map((r, i) => (
            <li key={r.id} className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
              <video src={r.url} controls preload="none" playsInline className="aspect-video w-full object-contain" aria-label={replays.length > 1 ? `Replay, part ${i + 1}` : "Replay"} />
            </li>
          ))}
        </ol>
      </ArenaCard>
    </section>
  );
}
