"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronLeft, CloudOff, Loader2 } from "lucide-react";
import { quizApi, QuizApiError, quizKeys, type ClassStatus, type Draft, type QuizClass, type QuizConfig } from "../api";
import { emptyDraft, needsReview, problemsOf, STEPS, stepOfField, toDraft, toPayload, type StepKey } from "../lib/draft";
import { success } from "../lib/haptics";
import { BasicsStep } from "./steps/BasicsStep";
import { FormatStep } from "./steps/FormatStep";
import { QuestionsStep } from "./steps/QuestionsStep";
import { ReviewStep } from "./steps/ReviewStep";
import { RewardsStep } from "./steps/RewardsStep";
import type { StepProps } from "./steps/types";
import { SeriesPanel } from "./SeriesPanel";
import { SharePanel } from "./SharePanel";
import { HostRoomCard } from "./HostRoomCard";
import { StatusPanel } from "./StatusPanel";
import { PrimaryButton, SecondaryButton, Sheet } from "./ui";

const LIST_URL = "/dashboard/quiz-classes";
/** Saved as the host types; approved quizzes save on request (a change may send them back to review). */
const AUTOSAVE: ClassStatus[] = ["draft", "changes_requested"];
const APPROVED: ClassStatus[] = ["awaiting_funds", "open"];
const AUTOSAVE_DELAY = 1200;

type SaveState = "idle" | "saving" | "saved" | "error" | "conflict";

/** The quiz class builder, full screen. `id` is "new" or a saved quiz. */
export function QuizClassStudio({ id }: { id: string }) {
  const isNew = id === "new";
  const config = useQuery({ queryKey: quizKeys.config(), queryFn: quizApi.config, staleTime: 60_000 });
  const remote = useQuery({
    queryKey: quizKeys.one(id),
    queryFn: () => quizApi.get(id),
    enabled: !isNew && Boolean(config.data?.canHost),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: (count, error) => !(error instanceof QuizApiError && error.status !== null && error.status < 500) && count < 2,
  });

  if (config.isLoading || (!isNew && config.data?.canHost && remote.isLoading)) return <Loading />;
  if (config.isError) return <Message title="Couldn’t load quiz classes" text={(config.error as Error).message} retry={() => config.refetch()} />;
  if (!config.data?.canHost) return <Message title="Quiz classes aren’t open yet" text="Check back soon. We’ll let you know when you can host your own." />;
  if (!isNew && remote.isError) {
    const status = remote.error instanceof QuizApiError ? remote.error.status : null;
    return status === 404 ? (
      <Message title="Quiz class not found" text="It may have been deleted." />
    ) : (
      <Message title="Couldn’t load this quiz class" text={(remote.error as Error).message} retry={() => remote.refetch()} />
    );
  }
  // Keyed by id so moving between a show's episodes starts a fresh editor.
  return <Editor key={id} config={config.data} initial={isNew ? null : (remote.data ?? null)} />;
}

function Editor({ config, initial }: { config: QuizConfig; initial: QuizClass | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [quiz, setQuiz] = useState<QuizClass | null>(initial);
  const [draft, setDraft] = useState<Draft>(() => (initial ? toDraft(initial) : emptyDraft(config)));
  const [step, setStep] = useState<StepKey>(initial?.status === "changes_requested" ? "review" : "basics");
  const [tried, setTried] = useState<Set<StepKey>>(() => new Set(initial && initial.status !== "draft" ? STEPS.map((s) => s.key) : []));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [serverError, setServerError] = useState<{ field: string | null; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmReview, setConfirmReview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const status = quiz?.status ?? "draft";
  const editable = !quiz || AUTOSAVE.includes(status) || APPROVED.includes(status);
  const autosave = !quiz || AUTOSAVE.includes(status);
  const approved = APPROVED.includes(status);
  /** Once anyone has registered, only the time, length and limit can change (the server refuses the rest). */
  const registered = approved ? quiz?.registrations?.confirmed ?? 0 : 0;

  // Refs so the save loop always works with the newest values.
  const latest = useRef(draft);
  latest.current = draft;
  const quizRef = useRef(quiz);
  quizRef.current = quiz;
  const dirty = useRef(false);
  const inFlight = useRef<Promise<QuizClass | null> | null>(null);
  const again = useRef(false);

  // An approved quiz can move to 1 hour from now without a new review (the server's rule).
  const problems = useMemo(
    () => problemsOf(draft, approved ? { ...config.limits, noticeHours: 1 } : config.limits),
    [draft, config.limits, approved]
  );
  const errors = useMemo(() => {
    const out: Record<string, string> = {};
    problems.forEach((p) => {
      if (tried.has(p.step) && !out[p.field]) out[p.field] = p.message;
    });
    if (serverError?.field) out[serverError.field] = serverError.message;
    return out;
  }, [problems, tried, serverError]);

  const adopt = useCallback(
    (next: QuizClass) => {
      quizRef.current = next;
      setQuiz(next);
      queryClient.setQueryData(quizKeys.one(next.id), next);
      void queryClient.invalidateQueries({ queryKey: quizKeys.mine() });
    },
    [queryClient],
  );

  /** Saves the newest draft. Calls made during a save run once more afterwards. */
  const save = useCallback(async (): Promise<QuizClass | null> => {
    if (inFlight.current) {
      again.current = true;
      return inFlight.current;
    }
    const run = (async () => {
      const sent = latest.current;
      setSaveState("saving");
      try {
        const current = quizRef.current;
        const result = current ? await quizApi.save(current.id, toPayload(sent), current.version) : await quizApi.create(toPayload(sent));
        if (!current) window.history.replaceState(window.history.state, "", `/quiz-classes/studio/${result.id}`);
        adopt(result);
        if (latest.current === sent) dirty.current = false;
        if (result.notice) setNotice(result.notice);
        setServerError(null);
        setSaveState("saved");
        return result;
      } catch (e) {
        const error = e instanceof QuizApiError ? e : new QuizApiError("Couldn’t save. Check your connection.", null, null, null);
        if (error.status === 409 && error.field === "version") setSaveState("conflict");
        else {
          setSaveState("error");
          // 409 here is a rule (a locked price, or a series' shared details): show why.
          if (error.status === 400 || error.status === 409) {
            setServerError({ field: error.field, message: error.message });
            if (error.field) setTried((t) => new Set(t).add(stepOfField(error.field)));
          }
        }
        return null;
      }
    })();
    inFlight.current = run;
    const result = await run;
    inFlight.current = null;
    if (again.current && result) {
      again.current = false;
      if (dirty.current) return save();
    }
    again.current = false;
    return result;
  }, [adopt]);

  const change = useCallback(
    (patch: Partial<Draft>) => {
      setDraft((d) => ({ ...d, ...patch }));
      dirty.current = true;
      setServerError((current) => (current && current.field && Object.keys(patch).some((k) => current.field!.startsWith(k)) ? null : current));
      if (saveState === "saved") setSaveState("idle");
    },
    [saveState],
  );

  // Autosave a moment after the host stops typing. A new quiz is only created once it has a title.
  useEffect(() => {
    if (!autosave || !dirty.current || saveState === "conflict") return;
    if (!quizRef.current && !draft.title.trim()) return;
    const timer = setTimeout(() => void save(), AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [draft, autosave, save, saveState]);

  // Don't lose work by closing the tab mid-save.
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (dirty.current || inFlight.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const index = STEPS.findIndex((s) => s.key === step);
  const goTo = (next: StepKey) => {
    // Review lists every problem, so from there on each step shows its own.
    setTried((t) => (next === "review" ? new Set(STEPS.map((s) => s.key)) : new Set(t).add(step)));
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const leave = async () => {
    if (autosave && dirty.current && (quizRef.current || draft.title.trim())) await save();
    router.push(LIST_URL);
  };

  const saveApproved = async () => {
    setConfirmReview(false);
    const result = await save();
    if (result) success();
  };

  /** Puts back everything the host may no longer change, keeping their new time, length and limit. */
  const keepAllowedChanges = () => {
    if (!quiz) return;
    change({ ...toDraft(quiz), startsAt: draft.startsAt, durationMinutes: draft.durationMinutes, maxContestants: draft.maxContestants });
    setConfirmReview(false);
  };

  const submit = async () => {
    setTried(new Set(STEPS.map((s) => s.key)));
    if (problems.length) return;
    setSubmitting(true);
    try {
      // Let any save in progress finish, then save what's left, so we submit the newest version.
      while (inFlight.current) await inFlight.current;
      if (dirty.current || !quizRef.current) await save();
      const saved = quizRef.current;
      if (!saved || dirty.current) return;
      const result = await quizApi.submit(saved.id, saved.version);
      success();
      adopt(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      if (e instanceof QuizApiError) {
        const first = e.problems[0];
        setServerError({ field: first?.field ?? e.field, message: first?.message ?? e.message });
        if (e.status === 409 && e.field === "version") setSaveState("conflict");
      } else setServerError({ field: null, message: "Couldn’t submit. Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async () => {
    if (!quizRef.current) return router.push(LIST_URL);
    try {
      await quizApi.remove(quizRef.current.id);
      dirty.current = false;
      queryClient.removeQueries({ queryKey: quizKeys.one(quizRef.current.id) });
      void queryClient.invalidateQueries({ queryKey: quizKeys.mine() });
      router.push(LIST_URL);
    } catch (e) {
      setConfirmDelete(false);
      setServerError({ field: null, message: e instanceof Error ? e.message : "Couldn’t delete. Try again." });
    }
  };

  const props: StepProps = { draft, change, config, errors, quiz };
  const stepsWithProblems = new Set(problems.filter((p) => tried.has(p.step)).map((p) => p.step));
  const title = draft.title.trim() || (quiz ? "Untitled quiz class" : "New quiz class");

  return (
    <div className="min-h-dvh bg-[#0d0f18] text-white">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0d0f18]/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-2">
          <button
            type="button"
            onClick={leave}
            aria-label="Back to my quiz classes"
            className="flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-white/80 transition hover:bg-white/10"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{title}</h1>
          <SaveBadge state={saveState} autosave={autosave} dirty={dirty.current} />
        </div>
        {editable ? (
          <nav aria-label="Steps" className="no-scrollbar mx-auto flex max-w-2xl gap-1 overflow-x-auto px-3 pb-2.5">
            {STEPS.map((s, i) => {
              const current = s.key === step;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => goTo(s.key)}
                  aria-current={current ? "step" : undefined}
                  className="group flex min-h-11 min-w-[64px] flex-1 touch-manipulation flex-col justify-end gap-1.5 px-0.5 text-left"
                >
                  <span className={`flex items-center gap-1 text-[12px] font-medium ${current ? "text-white" : "text-white/45 group-hover:text-white/70"}`}>
                    {s.label}
                    {stepsWithProblems.has(s.key) ? <span aria-label="needs attention" className="h-1.5 w-1.5 rounded-full bg-[#ffb020]" /> : null}
                  </span>
                  <span className={`h-1 rounded-full transition-colors ${i <= index ? "bg-primary" : "bg-white/10"}`} />
                </button>
              );
            })}
          </nav>
        ) : null}
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pb-40 pt-5">
        {saveState === "conflict" ? (
          <Banner tone="warning">
            This quiz changed in another tab or device.{" "}
            <button type="button" className="font-semibold underline underline-offset-4" onClick={() => window.location.reload()}>
              Reload the latest
            </button>
          </Banner>
        ) : null}
        {notice ? <Banner tone="info">{notice}</Banner> : null}
        {serverError && !serverError.field ? <Banner tone="danger">{serverError.message}</Banner> : null}
        {quiz && quiz.status !== "draft" ? <StatusPanel quiz={quiz} onUpdated={(next) => { adopt(next); setDraft(toDraft(next)); dirty.current = false; }} /> : null}
        {quiz && (quiz.status === "open" || quiz.status === "live") ? <HostRoomCard quiz={quiz} /> : null}
        {quiz && (quiz.status === "open" || quiz.status === "live") ? <SharePanel quiz={quiz} /> : null}
        {quiz?.series ? (
          <SeriesPanel
            quiz={quiz}
            onSeries={(series) => {
              // The other episodes' cached copies have an old episode list.
              series.episodes.forEach((e) => e.id !== quiz.id && queryClient.removeQueries({ queryKey: quizKeys.one(e.id) }));
              adopt({ ...quiz, series });
            }}
          />
        ) : null}
        {approved ? (
          <p data-testid="edit-rules" className="px-1 text-[13px] leading-relaxed text-white/50">
            {registered > 0
              ? `${registered} ${registered === 1 ? "person has" : "people have"} registered, so only the start time, length and contestant limit can change now. The price, teams, questions and rewards stay as they are.`
              : "You can change the start time, length and contestant limit freely. Other changes send the quiz back to review."}
          </p>
        ) : null}

        {editable ? (
          <>
            {step === "basics" ? <BasicsStep {...props} /> : null}
            {step === "format" ? <FormatStep {...props} /> : null}
            {step === "questions" ? <QuestionsStep {...props} /> : null}
            {step === "rewards" ? <RewardsStep {...props} /> : null}
            {step === "review" ? <ReviewStep {...props} problems={problems} goTo={goTo} /> : null}
            {step === "review" && status === "draft" ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="mx-auto block min-h-11 rounded-full px-4 text-sm text-[#ff7a80] transition hover:bg-white/5"
              >
                Delete draft
              </button>
            ) : null}
          </>
        ) : (
          <ReviewStep {...props} problems={[]} goTo={() => undefined} readOnly />
        )}
      </main>

      {editable ? (
        <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0d0f18]/95 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur">
          <div className="mx-auto flex max-w-2xl gap-2 px-4">
            {index > 0 ? (
              <SecondaryButton className="w-28 shrink-0" onClick={() => goTo(STEPS[index - 1].key)}>
                Back
              </SecondaryButton>
            ) : null}
            {approved ? (
              <PrimaryButton
                busy={saveState === "saving"}
                disabled={!dirty.current || saveState === "conflict"}
                onClick={() => (quiz && needsReview(toDraft(quiz), draft) ? setConfirmReview(true) : void saveApproved())}
              >
                Save changes
              </PrimaryButton>
            ) : step === "review" ? (
              <PrimaryButton busy={submitting} disabled={saveState === "conflict"} onClick={submit}>
                {status === "changes_requested" ? "Submit again" : "Submit for review"}
              </PrimaryButton>
            ) : (
              <PrimaryButton onClick={() => goTo(STEPS[index + 1].key)}>Continue</PrimaryButton>
            )}
          </div>
        </footer>
      ) : null}

      {confirmReview && registered > 0 ? (
        <Sheet
          title="Some changes can’t be saved"
          onClose={() => setConfirmReview(false)}
          footer={<PrimaryButton onClick={keepAllowedChanges}>Undo those changes</PrimaryButton>}
        >
          <p className="pt-1 text-sm leading-relaxed text-white/65">
            {registered} {registered === 1 ? "person has" : "people have"} registered for this quiz, so only the start time, length and contestant
            limit can change. Undo the other changes, then save.
          </p>
        </Sheet>
      ) : confirmReview ? (
        <Sheet
          title="Send it back to review?"
          onClose={() => setConfirmReview(false)}
          footer={<PrimaryButton onClick={saveApproved}>Save and send to review</PrimaryButton>}
        >
          <p className="pt-1 text-sm leading-relaxed text-white/65">
            These changes go beyond the time, length and contestant limit, so our team checks the quiz again.
            {quiz?.hold ? " The held rewards go back to your wallet until it’s approved." : ""}
          </p>
        </Sheet>
      ) : null}
      {confirmDelete ? (
        <Sheet
          title="Delete this draft?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <PrimaryButton tone="danger" onClick={remove}>
              Delete draft
            </PrimaryButton>
          }
        >
          <p className="pt-1 text-sm text-white/65">The draft and its questions are deleted for good.</p>
        </Sheet>
      ) : null}
    </div>
  );
}

function SaveBadge({ state, autosave, dirty }: { state: SaveState; autosave: boolean; dirty: boolean }) {
  const base = "flex shrink-0 items-center gap-1.5 pr-2 text-xs";
  if (state === "saving")
    return (
      <span className={`${base} text-white/50`} role="status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving
      </span>
    );
  if (state === "error")
    return (
      <span className={`${base} text-[#ffc85c]`} role="status">
        <CloudOff className="h-3.5 w-3.5" aria-hidden /> Not saved
      </span>
    );
  if (state === "conflict")
    return (
      <span className={`${base} text-[#ffc85c]`} role="status">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Out of date
      </span>
    );
  if (state === "saved" && !dirty)
    return (
      <span className={`${base} text-white/50`} role="status">
        <Check className="h-3.5 w-3.5" aria-hidden /> Saved
      </span>
    );
  if (!autosave && dirty) return <span className={`${base} text-white/50`}>Unsaved changes</span>;
  return null;
}

function Banner({ tone, children }: { tone: "info" | "warning" | "danger"; children: React.ReactNode }) {
  const tones = {
    info: "bg-[#5099f8]/12 text-[#b9d6ff]",
    warning: "bg-[#ffb020]/12 text-[#ffd58a]",
    danger: "bg-[#f5313b]/12 text-[#ff9ca1]",
  };
  return (
    <div role={tone === "info" ? "status" : "alert"} className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${tones[tone]}`}>
      {children}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0d0f18]" aria-label="Loading">
      <Loader2 className="h-7 w-7 animate-spin text-white/40" />
    </div>
  );
}

function Message({ title, text, retry }: { title: string; text: string; retry?: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#0d0f18] px-6 text-center text-white">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="max-w-sm text-sm text-white/60">{text}</p>
      <div className="mt-3 flex gap-2">
        {retry ? <SecondaryButton onClick={retry}>Try again</SecondaryButton> : null}
        <Link href={LIST_URL} className="flex min-h-12 items-center rounded-2xl bg-primary px-5 text-[15px] font-semibold text-white">
          My quiz classes
        </Link>
      </div>
    </div>
  );
}
