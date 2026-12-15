"use client";

import { createPortal } from "react-dom";
import { Clock, Info, MessageCircle, ShieldCheck } from "lucide-react";
import { Sheet } from "@/features/live/getstream/components/Sheet";
import { ArenaCard, ArenaFact, ArenaHeading } from "./ArenaSheet";

/** What slow mode does, from the "i" beside the timer or the "Slow mode" pill. */
export function SlowModeInfo({ open, onClose, seconds, runner }: { open: boolean; onClose: () => void; seconds: number; runner: boolean }) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <Sheet open onClose={onClose} title="About slow mode" icon={<Info className="h-4 w-4 text-[#3ee8ff]" aria-hidden />}>
      <div className="px-3 pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="slow-mode-info">
        <ArenaCard>
          <ArenaHeading
            tag={seconds ? `On · ${seconds}s` : "Off right now"}
            title="Slow"
            accent="mode"
            note="Keeps a busy chat readable, so messages don't fly past before anyone can read them."
          />
          <div className="space-y-2">
            <ArenaFact
              icon={<Clock className="h-4 w-4" aria-hidden />}
              title={seconds ? `One message every ${seconds} seconds` : "Everyone can chat freely"}
              text={seconds ? `After sending, each person waits ${seconds} seconds before the next message. The send button counts down.` : "When it's on, each person waits a few seconds between messages."}
            />
            <ArenaFact icon={<ShieldCheck className="h-4 w-4" aria-hidden />} title="Hosts aren't slowed" text="The host and co-hosts can always post, so announcements get through." />
            <ArenaFact
              icon={<MessageCircle className="h-4 w-4" aria-hidden />}
              title={runner ? "You choose the wait" : "The host chooses the wait"}
              text={runner ? "Tap the timer beside the message box to set 5 to 60 seconds, or turn it off." : "It can change during the quiz. Answers and hands aren't affected."}
            />
          </div>
        </ArenaCard>
      </div>
    </Sheet>,
    document.body,
  );
}
