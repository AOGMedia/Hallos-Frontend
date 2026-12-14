import { expect, footerButton, isPhone, test } from "./support/test";

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

test.describe("quiz class cards", () => {
  test("live and coming-up quizzes are poster cards in sideways rows", async ({ page, api }) => {
    api.addPublic({ title: "Live Quiz", status: "live", rewardPoints: 50 });
    api.addPublic({ title: "Maths Marathon", startsAt: inHours(5), pricePoints: 2, rewardPoints: 20 });
    api.addPublic({ title: "Brain Blast", startsAt: inHours(8) });
    await page.goto("/quiz-classes");

    const live = page.getByRole("region", { name: "Live now" });
    await expect(live.getByTestId("quiz-poster")).toHaveCount(1);
    await expect(live.getByTestId("quiz-poster")).toContainText("Live");
    const coming = page.getByRole("region", { name: "Coming up" });
    await expect(coming.getByTestId("quiz-poster")).toHaveCount(2);

    // Prices and prizes are in the points name the server sends (Morgan Points: MP).
    const maths = coming.getByTestId("quiz-poster").filter({ hasText: "Maths Marathon" });
    await expect(maths).toContainText("2 MP");
    await expect(maths).toContainText("20 MP");
    await expect(coming.getByTestId("quiz-poster").filter({ hasText: "Brain Blast" })).toContainText("Free");

    // The row scrolls sideways, it doesn't wrap.
    const row = coming.getByRole("list");
    expect(await row.evaluate((el) => getComputedStyle(el).overflowX)).toBe("auto");
    expect(await row.evaluate((el) => getComputedStyle(el).flexWrap)).toBe("nowrap");

    await maths.click();
    await expect(page.getByRole("heading", { name: "Maths Marathon", level: 1 })).toBeVisible();
  });

  test("a renamed points unit shows on the cards", async ({ page, api }) => {
    api.addPublic({ title: "Quiz Night", pricePoints: 3, pointsShort: "XP" });
    await page.goto("/quiz-classes");
    await expect(page.getByTestId("quiz-poster")).toContainText("3 XP");
  });

  test("the host's chosen style is used, and a cover with its own title isn't covered up", async ({ page, api }) => {
    api.addPublic({ title: "Picked Style", poster: { style: "sports", hideTitle: false } });
    api.addPublic({ title: "Own Title Cover", coverUrl: "/images/live-class-preview.jpg", poster: { style: "auto", hideTitle: true } });
    api.addPublic({ title: "Cover With Band", coverUrl: "/images/hero-student.webp" });
    await page.goto("/quiz-classes");

    await expect(page.getByTestId("quiz-poster").filter({ hasText: "Picked Style" })).toHaveAttribute("data-style", "sports");
    const bare = page.getByTestId("quiz-poster").filter({ hasText: "Own Title Cover" });
    await expect(bare.getByTestId("poster-title")).toHaveCount(0);
    await expect(bare).toHaveAccessibleName(/Own Title Cover/);
    await expect(page.getByTestId("quiz-poster").filter({ hasText: "Cover With Band" }).getByTestId("poster-title")).toBeVisible();
  });

  test("the host picks the card style; it saves without sending an approved quiz back to review", async ({ page, api }) => {
    const quiz = api.readyClass({ status: "open", coverUrl: "/images/hero-student.webp" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    const picker = page.getByTestId("poster-picker");
    await picker.scrollIntoViewIfNeeded();
    await expect(picker.getByRole("radio", { name: "Surprise me" })).toHaveAttribute("aria-checked", "true");

    await picker.getByRole("radio", { name: "Neon" }).click();
    await expect(picker.getByTestId("quiz-poster")).toHaveAttribute("data-style", "neon");
    await picker.getByRole("switch", { name: "My cover already shows the title" }).click();
    // The preview card drops its printed title (the style tiles keep their samples).
    await expect(picker.getByTestId("quiz-poster").getByTestId("poster-title")).toHaveCount(0);
    await footerButton(page, "Save changes").click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Send it back to review?" })).toHaveCount(0);
    expect(quiz.status).toBe("open");
    expect(quiz.poster).toEqual({ style: "neon", hideTitle: true });
  });
});

test.describe("leaderboards", () => {
  const people = ["Tunde Bello", "Chioma Eze", "Musa Ibrahim", "Ada Player", "Grace Okafor"].map((name, i) => ({
    rank: i + 1,
    userId: name === "Ada Player" ? 7 : 100 + i,
    name,
    teamId: null,
    points: 100 - i * 10,
    correct: 4 - (i % 3),
    answered: 5,
  }));
  const me = people[3];

  test("the room shows live rankings, with your row marked and scores in pts", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", title: "Friday Science Night" });
    const room = api.addRoom(quiz.id);
    room.state.leaderboard = { people, teams: [], me };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    if (isPhone(page)) await page.getByTestId("board-button").click();

    const board = page.getByTestId("leaderboard").first();
    await expect(board).toContainText("Live rankings");
    await expect(board).toContainText("Friday Science Night");
    const rows = board.getByRole("list", { name: "Individuals" }).getByRole("listitem");
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("Tunde Bello");
    await expect(rows.first()).toContainText("100");
    await expect(rows.first()).toContainText("pts");
    const mine = rows.filter({ hasText: "Ada Player" });
    await expect(mine).toContainText("You");
    await expect(board).not.toContainText("MP"); // a score is never money
  });

  test("the results list everyone with scores in pts, and prizes in MP", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.state.leaderboard = { people, teams: [], me };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    room.end();
    const everyone = page.getByRole("region", { name: "Everyone" });
    await expect(everyone).toBeVisible({ timeout: 9000 });
    await expect(everyone).toContainText("Final standings");
    await expect(everyone.getByRole("listitem")).toHaveCount(5);
    await expect(everyone.getByRole("listitem").first()).toContainText("pts");
    await expect(everyone.getByRole("listitem").filter({ hasText: "Ada Player" })).toContainText("You");
  });
});
