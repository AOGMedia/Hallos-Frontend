import { Suspense } from "react";
import { QuizClassPage } from "@/features/quiz-classes";

// One quiz class: public, so a shared link works for visitors too.
export default async function QuizClassPublicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <QuizClassPage id={id} />
    </Suspense>
  );
}
