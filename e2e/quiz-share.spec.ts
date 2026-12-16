import { test, expect } from "./support/test";

/** Shared quiz links: the page tags apps read, and the card picture (see features/quiz-classes/share). */

test("a quiz page tells apps which card to show", async ({ page, request }) => {
  await page.goto("/quiz-classes/abc?team=tok1");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(image).toContain("/quiz-classes/abc/card?team=tok1");
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  // The API is unreachable here: the card still comes back, as the plain Hallos card.
  const res = await request.get("/quiz-classes/abc/card");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/image\/(jpeg|png)/);
  expect((await res.body()).length).toBeLessThan(300_000);
});

test("a show page and a room link carry a card too", async ({ page, request }) => {
  await page.goto("/quiz-classes/shows/s1");
  expect(await page.locator('meta[property="og:image"]').getAttribute("content")).toContain("/quiz-classes/shows/s1/card?v=");
  const res = await request.get("/quiz-classes/shows/s1/card");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/image\/(jpeg|png)/);

  // The room's page (a link copied from inside the quiz) points at the quiz's card.
  const room = await (await request.get("/quiz-classes/abc/room")).text();
  expect(room).toMatch(/property="og:image" content="[^"]*\/quiz-classes\/abc\/card\?v=/);
});
