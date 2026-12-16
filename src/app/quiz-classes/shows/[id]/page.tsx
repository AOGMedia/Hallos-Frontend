import { Suspense } from "react";
import { ShowPage } from "@/features/quiz-classes";
import { showMetadata } from "@/features/quiz-classes/share/metadata";

type Props = { params: Promise<{ id: string }> };

// Shared links show the show's card.
export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return showMetadata(id);
}

// A repeating show: its episodes and season leaderboard. Public, like a quiz's page.
export default async function QuizShowPage({ params }: Props) {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <ShowPage id={id} />
    </Suspense>
  );
}
