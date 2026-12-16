import { styleFor } from "../contestant/posterStyles";
import type { CardModel } from "./card";
import { fetchPicture, type ShareQuiz, type ShareShow } from "./data";
import { quizFacts, quizTag, showFacts, showTag } from "./text";

/** From page data to what the card draws. Pictures are fetched here, in parallel. */

const clip = (title: string, max = 70) => (title.length > max ? `${title.slice(0, max - 1).trimEnd()}…` : title);

export async function quizCardModel(q: ShareQuiz | null): Promise<CardModel> {
  if (!q) return plain();
  const [cover, avatar] = await Promise.all([fetchPicture(q.coverUrl), fetchPicture(q.host?.avatarUrl ?? null)]);
  return {
    look: cover ? "arena" : "poster",
    title: clip(q.title),
    kicker: q.series ? `Quiz show · Episode ${q.series.episode}` : "Quiz classes",
    tag: quizTag(q),
    facts: quizFacts(q),
    host: q.host ? { name: q.host.name, avatar } : null,
    cover,
    style: styleFor(q.id, q.poster?.style),
  };
}

export async function showCardModel(s: ShareShow | null): Promise<CardModel> {
  if (!s) return plain();
  const [cover, avatar] = await Promise.all([fetchPicture(s.coverUrl), fetchPicture(s.host?.avatarUrl ?? null)]);
  return {
    look: cover ? "arena" : "poster",
    title: clip(s.title),
    kicker: "Quiz show",
    tag: showTag(s),
    facts: showFacts(s),
    host: s.host ? { name: s.host.name, avatar } : null,
    cover,
    style: styleFor(s.id, s.posterStyle),
  };
}

export function plain(): CardModel {
  return { look: "plain", title: "Quiz classes", kicker: "Live quizzes", tag: null, facts: [], host: null, cover: null, style: "neon" };
}
