import { Suspense } from "react";
import { QuizClassPage } from "@/features/quiz-classes";
import { quizMetadata } from "@/features/quiz-classes/share/metadata";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ team?: string | string[] }> };

// Shared links (WhatsApp, X...) show the quiz's card: picture, title, when, entry, prize.
export async function generateMetadata({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return quizMetadata(id, typeof query.team === "string" ? query.team : null);
}

// One quiz class: public, so a shared link works for visitors too.
export default async function QuizClassPublicPage({ params }: Props) {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <QuizClassPage id={id} />
    </Suspense>
  );
}
