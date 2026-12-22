import { expect, test } from "./support/test";

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

test.describe("quiz classes page", () => {
  test("the live quiz is in the spotlight, and still in the Live now row", async ({ page, api }) => {
    api.addPublic({ title: "Science Showdown", status: "live", rewardPoints: 200 });
    api.addPublic({ title: "Maths Marathon", startsAt: inHours(5), pricePoints: 2 });
    await page.goto("/quiz-classes");

    await expect(page.getByRole("heading", { name: "Quiz classes", level: 1 })).toBeVisible();
    const featured = page.getByTestId("featured-quiz");
    await expect(featured).toContainText("Science Showdown");
    await expect(featured).toContainText("200 MP prize");
    await expect(featured.getByTestId("featured-countdown")).toHaveCount(0);
    await expect(featured).toContainText("It’s on right now");

    // The rows are complete as before: the spotlight doesn't take a card away.
    await expect(page.getByRole("region", { name: "Live now" }).getByTestId("quiz-poster")).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Coming up" }).getByTestId("quiz-poster")).toHaveCount(1);

    await featured.getByTestId("featured-cta").filter({ visible: true }).click();
    await expect(page.getByRole("heading", { name: "Science Showdown", level: 1 })).toBeVisible();
  });

  test("with nothing live, the next quiz with places counts down; Register opens its page", async ({ page, api }) => {
    api.addPublic({ title: "Packed Quiz", startsAt: inHours(1), registered: 100, maxContestants: 100 });
    api.addPublic({ title: "Friday Night Trivia", startsAt: inHours(2), pricePoints: 5, rewardPoints: 500, registered: 38, maxContestants: 50 });
    api.addPublic({ title: "Later Quiz", startsAt: inHours(30) });
    await page.goto("/quiz-classes");

    const featured = page.getByTestId("featured-quiz");
    await expect(featured).toContainText("Friday Night Trivia");
    await expect(featured).toContainText("5 MP entry");
    await expect(featured).toContainText("12 places left");
    const timer = featured.getByTestId("featured-countdown");
    await expect(timer).toHaveAttribute("aria-label", /^Starts in 1 hour (59|58) minutes$/);
    await expect(timer).toContainText("Secs");

    const cta = featured.getByTestId("featured-cta").filter({ visible: true });
    await expect(cta).toContainText("Register");
    await cta.click();
    await expect(page.getByRole("heading", { name: "Friday Night Trivia", level: 1 })).toBeVisible();
  });

  test("quizzes you registered for are never the spotlight", async ({ page, api }) => {
    const mine = api.addPublic({ title: "My Quiz", startsAt: inHours(1) });
    api.addPublic({ title: "Other Quiz", startsAt: inHours(3) });
    api.state.registrations.set(mine.id, {
      id: "reg-1", status: "confirmed", method: "free", team: null, payment: null, registeredAt: new Date().toISOString(), cancelledAt: null, isTest: false,
    });
    await page.goto("/quiz-classes");
    await expect(page.getByRole("region", { name: "You’re registered" })).toContainText("My Quiz");
    await expect(page.getByTestId("featured-quiz")).toContainText("Other Quiz");
  });

  test("no quizzes: the quiet stage; people who can host get the steps and a button to the builder", async ({ page }) => {
    await page.goto("/quiz-classes");
    const empty = page.getByTestId("empty-no-quizzes");
    await expect(empty).toContainText("The stage is quiet.");
    await expect(empty).toContainText("For now.");
    await expect(page.getByText("No quiz classes coming up yet")).toBeVisible();
    await expect(empty.locator("svg").first()).toBeVisible();
    await expect(page.getByTestId("featured-quiz")).toHaveCount(0);

    const steps = empty.getByRole("list", { name: "How hosting works" }).getByRole("listitem");
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(1)).toContainText("Reward the top players in MP.");
    await expect(empty.getByTestId("empty-host")).toHaveAttribute("href", "/quiz-classes/studio/new");
  });

  test("no quizzes, and you can't host: the quiet stage without the host part", async ({ page, api }) => {
    api.state.canHost = false;
    await page.goto("/quiz-classes");
    const empty = page.getByTestId("empty-no-quizzes");
    await expect(empty).toContainText("Check back soon.");
    await expect(empty.getByTestId("empty-host")).toHaveCount(0);
    await expect(empty.getByTestId("empty-host-steps")).toHaveCount(0);
  });

  test("registered, nothing else on: says so, under your quiz", async ({ page, api }) => {
    const mine = api.addPublic({ title: "My Quiz", startsAt: inHours(1) });
    api.state.registrations.set(mine.id, {
      id: "reg-1", status: "confirmed", method: "free", team: null, payment: null, registeredAt: new Date().toISOString(), cancelledAt: null, isTest: false,
    });
    await page.goto("/quiz-classes");
    await expect(page.getByRole("region", { name: "You’re registered" })).toContainText("My Quiz");
    await expect(page.getByTestId("empty-no-quizzes")).toContainText("Nothing else coming up yet.");
  });

  test("last week's winners: prizes in MP, in the arena panel; hidden when there are none or the server is older", async ({ page, api }) => {
    api.addPublic({ title: "Quiz Night", startsAt: inHours(4) });
    api.state.winners = {
      days: 7,
      pointsShort: "MP",
      items: [
        { rank: 1, userId: 11, name: "Chioma E.", avatarUrl: null, points: 800, quizzes: 3 },
        { rank: 2, userId: 12, name: "Musa K.", avatarUrl: null, points: 450, quizzes: 1 },
        { rank: 3, userId: 13, name: "Ada O.", avatarUrl: null, points: 300, quizzes: 2 },
      ],
    };
    await page.goto("/quiz-classes");
    const panel = page.getByTestId("recent-winners");
    await expect(panel).toContainText("Last week’s");
    await expect(panel).toContainText("Winners");
    const rows = panel.getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText("Chioma E.");
    await expect(rows.first()).toContainText("800");
    await expect(rows.first()).toContainText("MP");
    await expect(rows.first()).toContainText("Won in 3 quizzes");
    await expect(rows.nth(1)).toContainText("Won in 1 quiz");
    await expect(panel).not.toContainText("pts"); // prizes are money, not scores

    api.state.winners = { days: 7, pointsShort: "MP", items: [] };
    await page.reload();
    await expect(page.getByTestId("featured-quiz")).toBeVisible();
    await expect(page.getByTestId("recent-winners")).toHaveCount(0);

    api.state.winners = null; // an older server: 404
    await page.reload();
    await expect(page.getByTestId("featured-quiz")).toBeVisible();
    await expect(page.getByTestId("recent-winners")).toHaveCount(0);
  });

  test("Big prizes and Free to play rows appear only when there are plenty of quizzes", async ({ page, api }) => {
    for (let i = 0; i < 5; i++) api.addPublic({ title: `Quiz ${i + 1}`, startsAt: inHours(2 + i), rewardPoints: i % 2 ? 100 * i : 0, pricePoints: i % 2 });
    await page.goto("/quiz-classes");
    await expect(page.getByRole("region", { name: "Coming up" }).getByTestId("quiz-poster")).toHaveCount(5);
    await expect(page.getByRole("region", { name: "Big prizes" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Free to play" })).toHaveCount(0);

    api.addPublic({ title: "Quiz 6", startsAt: inHours(9), rewardPoints: 900, pricePoints: 1 });
    await page.reload();
    const prizes = page.getByRole("region", { name: "Big prizes" });
    await expect(prizes.getByTestId("quiz-poster")).toHaveCount(3);
    await expect(prizes.getByTestId("quiz-poster").first()).toContainText("Quiz 6"); // biggest first
    await expect(page.getByRole("region", { name: "Free to play" }).getByTestId("quiz-poster")).toHaveCount(3);
  });
});
