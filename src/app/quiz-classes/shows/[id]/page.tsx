import { Suspense } from "react";
import { ShowPage } from "@/features/quiz-classes";

// A repeating show: its episodes and season leaderboard. Public, like a quiz's page.
export default async function QuizShowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <ShowPage id={id} />
    </Suspense>
  );
}
