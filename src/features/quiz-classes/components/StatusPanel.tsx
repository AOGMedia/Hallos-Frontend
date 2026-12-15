"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, RotateCcw } from "lucide-react";
import { RecordingsPanel } from "../room/components/Recordings";
import { quizApi, QuizApiError, type QuizClass } from "../api";
import { formatMoney, formatWhen, STATUS_TEXT } from "../lib/draft";
import { success } from "../lib/haptics";
import { Field, Pill, PrimaryButton, SecondaryButton, Sheet, TextArea, surface } from "./ui";

const CANCELLABLE = ["in_review", "changes_requested", "awaiting_funds", "open"];
/** Finished: it can be run again as a new quiz, or archived. */
const FINISHED: QuizClass["status"][] = ["ended", "cancelled", "rejected"];

/**
 * Where the quiz stands and what the host can do about it: withdraw from
 * review, pay the rewards, cancel. Shown above the builder (or instead of it
 * when the quiz can't be edited).
 */
export function StatusPanel({ quiz, onUpdated }: { quiz: QuizClass; onUpdated: (quiz: QuizClass) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "withdraw" | "fund" | "cancel" | "again" | "archive">(null);
  const [error, setError] = useState<string | null>(null);
  const [shortfall, setShortfall] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const status = STATUS_TEXT[quiz.status];

  const act = async (kind: "withdraw" | "fund" | "cancel" | "archive", run: () => Promise<QuizClass>) => {
    setBusy(kind);
    setError(null);
    setShortfall(null);
    try {
      const next = await run();
      if (kind !== "withdraw" && kind !== "archive") success();
      setCancelling(false);
      onUpdated(next);
    } catch (e) {
      if (e instanceof QuizApiError && e.status === 402 && typeof e.details?.shortfall === "number") setShortfall(e.details.shortfall);
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const body = (() => {
    switch (quiz.status) {
      case "in_review":
        return {
          title: "Waiting for review",
          text: `Sent ${formatWhen(quiz.submittedAt)}. We’ll email you when it’s checked, usually within a day. To change anything, take it back first.`,
        };
      case "changes_requested":
        return { title: "A few changes needed", text: quiz.review.reason ?? "See the notes from the reviewer, make the changes and submit again." };
      case "rejected":
        return { title: "Not approved", text: quiz.review.reason ?? "This quiz class can’t go ahead." };
      case "awaiting_funds":
        return {
          title: "Approved. Pay the rewards to open it",
          text: `The rewards cost ${formatMoney(quiz.rewardCost.amount, quiz.rewardCost.currency)} and are held from your wallet until the quiz ends.${
            quiz.fundDeadline ? ` Pay by ${formatWhen(quiz.fundDeadline)} or the quiz is cancelled.` : ""
          }`,
        };
      case "open":
        return {
          title: "Approved and open",
          text: quiz.hold
            ? `${formatMoney(quiz.hold.amount, quiz.hold.currency)} is held for the rewards. Starts ${formatWhen(quiz.startsAt)}.`
            : `Starts ${formatWhen(quiz.startsAt)}.`,
        };
      case "cancelled":
        return { title: "Cancelled", text: quiz.cancelReason ?? "This quiz class was cancelled. Any held rewards went back to your wallet." };
      case "live":
        return { title: "Live now", text: "Your quiz class is running." };
      case "ended":
        return { title: "Ended", text: "This quiz class has finished. Run it again as a new quiz with the same questions and rewards, or archive it to tidy your list." };
      default:
        return null;
    }
  })();
  if (!body) return null;

  return (
    <section className={`${surface} space-y-4 p-5`} data-testid="status-panel" aria-live="polite">
      <div className="space-y-2">
        <Pill tone={status.tone}>{status.label}</Pill>
        <h2 className="text-[17px] font-semibold text-white">{body.title}</h2>
        <p className="text-sm leading-relaxed text-white/65">{body.text}</p>
        {quiz.status === "changes_requested" && quiz.review.notes.length ? (
          <p className="text-[13px] text-[#ffc85c]">
            {quiz.review.notes.length} question{quiz.review.notes.length === 1 ? " has a note" : "s have notes"}. You’ll see them under Questions.
          </p>
        ) : null}
        {quiz.status === "awaiting_funds" ? (
          <p className="text-[13px] text-white/50">Wallet: {formatMoney(quiz.walletBalance.amount, quiz.walletBalance.currency)}</p>
        ) : null}
      </div>

      {error ? (
        <div role="alert" className="space-y-2 rounded-2xl bg-[#f5313b]/10 px-4 py-3 text-sm text-[#ff7a80]">
          <p>{error}</p>
          {shortfall !== null ? (
            <Link href="/dashboard/wallet" className="inline-flex min-h-10 items-center font-semibold text-white underline underline-offset-4">
              Top up {formatMoney(shortfall, quiz.rewardCost.currency)}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {quiz.status === "awaiting_funds" ? (
          <PrimaryButton busy={busy === "fund"} disabled={busy !== null} onClick={() => act("fund", () => quizApi.fund(quiz.id))}>
            Pay {formatMoney(quiz.rewardCost.amount, quiz.rewardCost.currency)} and open
          </PrimaryButton>
        ) : null}
        {quiz.status === "in_review" ? (
          <SecondaryButton className="w-full" disabled={busy !== null} onClick={() => act("withdraw", () => quizApi.withdraw(quiz.id))}>
            {busy === "withdraw" ? "Taking it back…" : "Take back to edit"}
          </SecondaryButton>
        ) : null}
        {FINISHED.includes(quiz.status) ? (
          <>
            <PrimaryButton
              busy={busy === "again"}
              disabled={busy !== null}
              onClick={async () => {
                setBusy("again");
                setError(null);
                try {
                  const copy = await quizApi.runAgain(quiz.id);
                  success();
                  router.push(`/quiz-classes/studio/${copy.id}`);
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
                  setBusy(null);
                }
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> Run it again
            </PrimaryButton>
            <SecondaryButton
              className="w-full"
              disabled={busy !== null}
              onClick={() => act("archive", () => quizApi.archive(quiz.id, !quiz.archivedAt))}
            >
              {quiz.archivedAt ? <ArchiveRestore className="h-4 w-4" aria-hidden /> : <Archive className="h-4 w-4" aria-hidden />}
              {quiz.archivedAt ? "Move out of archive" : "Archive"}
            </SecondaryButton>
          </>
        ) : null}
        {quiz.status === "ended" ? <RecordingsPanel id={quiz.id} /> : null}
        {CANCELLABLE.includes(quiz.status) ? (
          <SecondaryButton className="w-full text-[#ff7a80]" disabled={busy !== null} onClick={() => setCancelling(true)}>
            Cancel quiz class
          </SecondaryButton>
        ) : null}
      </div>

      {cancelling ? (
        <Sheet
          title="Cancel this quiz class?"
          onClose={() => setCancelling(false)}
          footer={
            <PrimaryButton tone="danger" busy={busy === "cancel"} onClick={() => act("cancel", () => quizApi.cancel(quiz.id, reason.trim()))}>
              Cancel quiz class
            </PrimaryButton>
          }
        >
          <div className="space-y-4 pt-1">
            <p className="text-sm leading-relaxed text-white/65">
              It can’t be undone.{quiz.hold ? ` The ${formatMoney(quiz.hold.amount, quiz.hold.currency)} held for rewards goes back to your wallet.` : ""}
              {quiz.registrations?.confirmed
                ? ` ${quiz.registrations.confirmed} ${quiz.registrations.confirmed === 1 ? "contestant is" : "contestants are"} told, and every entry fee is refunded in full.`
                : ""}
            </p>
            <Field label="Why are you cancelling?" htmlFor="qc-cancel-reason" optional>
              <TextArea id="qc-cancel-reason" value={reason} onChange={setReason} maxLength={500} placeholder="Contestants who joined will see this." />
            </Field>
            {error ? <p className="text-[13px] text-[#ff7a80]">{error}</p> : null}
          </div>
        </Sheet>
      ) : null}
    </section>
  );
}
