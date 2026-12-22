"use client";

import { useQuery } from "@tanstack/react-query";
import { ArenaPanel, ArenaRow } from "../components/Arena";
import { contestantApi, contestantKeys } from "./api";

/**
 * "Last week's winners": the people who won the most prize money in quiz
 * classes in the last 7 days, in the same arena panel as the leaderboards, so
 * visitors see that real people really win. Prizes are money (MP), never
 * game scores. Shows nothing at all until there are winners, or when the
 * server is older and has no such list.
 */
export function RecentWinners() {
  const query = useQuery({ queryKey: contestantKeys.winners(), queryFn: contestantApi.winners, staleTime: 60_000, retry: false });
  const data = query.data;
  if (!data || !data.items.length) return null;
  const short = data.pointsShort || "MP";

  return (
    <section aria-labelledby="qc-winners">
      <h2 id="qc-winners" className="sr-only">
        Last week’s winners
      </h2>
      <ArenaPanel
        testId="recent-winners"
        tag="Hall of fame"
        title="Last week’s"
        accent="Winners"
        columns={false}
        accuracy={false}
        note="Real prizes, paid straight to their wallets."
      >
        <ol className="space-y-2">
          {data.items.map((w) => (
            <ArenaRow
              key={w.userId}
              rank={w.rank}
              name={w.name}
              avatarUrl={w.avatarUrl}
              points={w.points}
              short={short}
              sub={`Won in ${w.quizzes} ${w.quizzes === 1 ? "quiz" : "quizzes"}`}
            />
          ))}
        </ol>
      </ArenaPanel>
    </section>
  );
}
