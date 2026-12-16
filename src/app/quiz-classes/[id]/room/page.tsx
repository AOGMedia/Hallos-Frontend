import { QuizRoomEntry } from "@/features/quiz-classes/room";
import { quizMetadata } from "@/features/quiz-classes/share/metadata";

type Props = { params: Promise<{ id: string }> };

// A room link pasted into a chat shows the same card as the quiz's page.
export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return quizMetadata(id);
}

export default async function QuizRoomPage({ params }: Props) {
  const { id } = await params;
  return <QuizRoomEntry id={id} />;
}
