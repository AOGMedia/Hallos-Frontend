import type { Metadata } from "next";
import { buildMetadata } from "@/lib/metadata";
import { fetchShareQuiz, fetchShareShow } from "./data";
import { quizDescription, showDescription, version } from "./text";

const CARD_SIZE = { width: 1200, height: 630 };

/**
 * Page tags for shared quiz links, so WhatsApp, Telegram, X and the rest show
 * a proper card (picture, title, one line) instead of a bare link. The picture
 * comes from the card routes next to each page. noIndex: quiz classes stay out
 * of search for now; previews still work.
 */

export async function quizMetadata(id: string, team?: string | null): Promise<Metadata> {
  const q = await fetchShareQuiz(id, team);
  const query = new URLSearchParams();
  if (team) query.set("team", team);
  query.set("v", q ? version(q.status, q.title, q.coverUrl, q.startsAt, q.pricePoints, q.rewardPoints, q.poster?.style, q.hasReplay, q.joiningTeam?.name) : "0");
  return buildMetadata({
    title: q?.title ?? "Live quiz",
    description: q ? quizDescription(q) : "Play live quizzes on Hallos. Answer fast and win Morgan Points.",
    thumbnail: `/quiz-classes/${encodeURIComponent(id)}/card?${query}`,
    path: `/quiz-classes/${encodeURIComponent(id)}`,
    thumbnailSize: CARD_SIZE,
    noIndex: true,
  });
}

export async function showMetadata(id: string): Promise<Metadata> {
  const s = await fetchShareShow(id);
  const v = s ? version(s.title, s.coverUrl, s.episodes, s.next?.startsAt, s.next?.status) : "0";
  return buildMetadata({
    title: s?.title ?? "Quiz show",
    description: s ? showDescription(s) : "Play live quiz shows on Hallos. Answer fast and win Morgan Points.",
    thumbnail: `/quiz-classes/shows/${encodeURIComponent(id)}/card?v=${v}`,
    path: `/quiz-classes/shows/${encodeURIComponent(id)}`,
    thumbnailSize: CARD_SIZE,
    noIndex: true,
  });
}
