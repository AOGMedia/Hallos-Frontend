import { QuizClassStudio } from "@/features/quiz-classes";

export default async function QuizClassStudioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuizClassStudio id={id} />;
}
