import { QuizRoomEntry } from "@/features/quiz-classes/room";

export default async function QuizRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuizRoomEntry id={id} />;
}
