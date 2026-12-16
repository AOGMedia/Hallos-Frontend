import { renderCard } from "@/features/quiz-classes/share/card";
import { fetchShareShow } from "@/features/quiz-classes/share/data";
import { showCardModel } from "@/features/quiz-classes/share/model";

// The picture under a shared quiz show link (see share/metadata.ts).
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const show = await fetchShareShow(id);
  return renderCard(await showCardModel(show), show ? 300 : 60);
}
