import type { NextRequest } from "next/server";
import { renderCard } from "@/features/quiz-classes/share/card";
import { fetchShareQuiz } from "@/features/quiz-classes/share/data";
import { quizCardModel } from "@/features/quiz-classes/share/model";

// The picture under a shared quiz link (see share/metadata.ts). Node: it turns the picture into a small JPEG.
export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const quiz = await fetchShareQuiz(id, request.nextUrl.searchParams.get("team"));
  return renderCard(await quizCardModel(quiz), quiz ? 300 : 60);
}
