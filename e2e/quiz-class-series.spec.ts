import { expect, test } from "./support/test";

/** Repeating shows: a host adds episodes; contestants see the show, join every episode, and follow the season. */

const DAY = 86400_000;

test.describe("a host's repeating show", () => {
  test("turning a quiz into a weekly show, then moving between episodes", async ({ page, api }) => {
    const quiz = api.readyClass({ status: "open", title: "Friday Science Night" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);

    const panel = page.getByTestId("series-panel");
    await expect(panel).toContainText("Make it a regular show");
    await panel.getByRole("button", { name: "Repeat" }).click();

    const sheet = page.getByRole("dialog", { name: "Repeat this quiz" });
    await expect(sheet.getByRole("radio", { name: "Weekly" })).toHaveAttribute("aria-checked", "true");
    await expect(sheet.getByTestId("repeat-dates").locator("li")).toHaveCount(3);
    await sheet.getByRole("button", { name: "Less new episodes" }).click();
    await expect(sheet.getByTestId("repeat-dates").locator("li")).toHaveCount(2);
    await expect(sheet.getByTestId("repeat-dates")).toContainText("Episode 3");
    await sheet.getByRole("button", { name: "Add 2 episodes" }).click();

    await expect(sheet).toHaveCount(0);
    await expect(panel).toContainText("Episode 1 of 3");
    const rows = panel.getByTestId("episode-list").locator("li");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText("No questions yet");

    // Created a week apart, copying the settings but not the questions.
    const episodes = [...api.state.classes.values()].sort((a, b) => (a.number ?? 1) - (b.number ?? 1));
    expect(episodes.map((e) => e.number)).toEqual([1, 2, 3]);
    expect(new Date(episodes[1].startsAt!).getTime() - new Date(quiz.startsAt!).getTime()).toBe(7 * DAY);
    expect(new Date(episodes[2].startsAt!).getTime() - new Date(quiz.startsAt!).getTime()).toBe(14 * DAY);
    expect(episodes[1].questions).toHaveLength(0);
    expect(episodes[1].rewards).toEqual(quiz.rewards);

    await rows.nth(1).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/quiz-classes/studio/${episodes[1].id}$`));
    await expect(page.getByTestId("series-panel")).toContainText("Episode 2 of 3");
    await expect(page.getByLabel("Title")).toHaveValue("Friday Science Night");
  });

  test("once an episode is approved, the shared details stay as they are", async ({ page, api }) => {
    const first = api.readyClass({ status: "open", title: "Friday Science Night", number: 1 });
    first.showId = first.id;
    const second = api.readyClass({ title: "Friday Science Night", showId: first.id, number: 2 });
    await page.goto(`/quiz-classes/studio/${second.id}`);

    await expect(page.getByTestId("shared-locked")).toContainText("shared by every episode and already approved");
    await page.getByLabel("Title").fill("A different title");
    await expect(page.getByText(/are already approved, so they can’t change/)).toBeVisible();
    expect(second.title).toBe("Friday Science Night");
  });

  test("the list marks each episode", async ({ page, api }) => {
    const first = api.readyClass({ status: "open", title: "Friday Science Night", number: 1 });
    first.showId = first.id;
    api.readyClass({ title: "Friday Science Night", showId: first.id, number: 2 });
    await page.goto("/dashboard/quiz-classes");
    await expect(page.getByTestId("episode-chip")).toHaveText(["Episode 1", "Episode 2"]);
  });
});

test.describe("a show's page", () => {
  test("the quiz page links to its show; a new season says so with a picture", async ({ page, api }) => {
    const { showId, episodes } = api.addShow(2);
    await page.goto(`/quiz-classes/${episodes[1].id}`);
    await page.getByTestId("show-link").click();
    await expect(page).toHaveURL(new RegExp(`/quiz-classes/shows/${showId}$`));

    await expect(page.getByRole("heading", { name: "Friday Science Night", level: 1 })).toBeVisible();
    await expect(page.getByTestId("show-episodes").locator("li")).toHaveCount(2);
    await expect(page.getByTestId("empty-no-season").locator("svg")).toBeVisible();

    await page.getByRole("button", { name: "Join every episode" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Join 2 episodes free" }).click();
    await expect(page.getByText("You’re in 2 episodes.")).toBeVisible();
    await expect(page.getByTestId("in-every-episode")).toBeVisible();
    await expect(page.getByRole("button", { name: "Join every episode" })).toHaveCount(0);
  });

  test("paid episodes come out of the wallet together; a short wallet links to top up", async ({ page, api }) => {
    const { showId } = api.addShow(3, { pricePoints: 5 });
    api.state.balance.NGN = 5000;
    await page.goto(`/quiz-classes/shows/${showId}`);
    await expect(page.getByText("₦21,000.00").first()).toBeVisible();

    await page.getByRole("button", { name: "Join every episode" }).click();
    const sheet = page.getByRole("dialog", { name: "Join every episode" });
    await sheet.getByRole("button", { name: "Pay ₦21,000.00 from wallet" }).click();
    await expect(sheet.getByRole("alert")).toContainText("doesn’t have enough for every episode");
    await expect(sheet.getByRole("link", { name: "Top up ₦16,000.00" })).toHaveAttribute("href", "/dashboard/wallet");

    api.state.balance.NGN = 30000;
    await sheet.getByRole("button", { name: "Pay ₦21,000.00 from wallet" }).click();
    await expect(page.getByText("You’re in 3 episodes. ₦21,000.00 paid from your wallet.")).toBeVisible();
    expect(api.state.balance.NGN).toBe(9000);
    expect(api.state.joinAlls.at(-1)).toEqual({ currency: "NGN" });
  });

  test("a competition asks for the season's team", async ({ page, api }) => {
    const teams = [
      { id: "t1", name: "Lions", badge: "LI", colour: "#6a57e5", cap: null, members: 0, token: "a" },
      { id: "t2", name: "Eagles", badge: "EA", colour: "#5099f8", cap: null, members: 0, token: "b" },
    ];
    const { showId } = api.addShow(2, { kind: "competition", teams });
    await page.goto(`/quiz-classes/shows/${showId}`);
    await page.getByRole("button", { name: "Join every episode" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Join 2 episodes free" })).toBeDisabled();
    await sheet.getByRole("radio", { name: /Eagles/ }).click();
    await sheet.getByRole("button", { name: "Join 2 episodes free" }).click();
    await expect(page.getByText("You’re in 2 episodes.")).toBeVisible();
    expect(api.state.joinAlls.at(-1)).toEqual({ teamId: "t2" });
  });

  test("the season leaderboard adds up the episodes, and shows where you are", async ({ page, api }) => {
    const row = (rank: number, userId: number, name: string, points: number) => ({ rank, userId, name, avatarUrl: null, points, correct: points / 10, episodes: 2 });
    const people = [row(1, 1, "Ada Obi", 180), row(2, 2, "Tunde Bello", 150), row(3, 3, "Ngozi Eze", 120)];
    const { showId } = api.addShow(2, {}, { episodesPlayed: 2, people, me: row(7, 9, "Ada Host", 40) });
    await page.goto(`/quiz-classes/shows/${showId}`);

    const table = page.getByTestId("season-table");
    await expect(page.getByTestId("season")).toContainText("Points added up across 2 episodes so far.");
    await expect(table.locator("li").first()).toContainText("Ada Obi");
    await expect(table.locator("li").first()).toContainText("180");
    await expect(table.locator("li").last()).toContainText("Ada Host");
    await expect(table.locator("li").last()).toContainText("You");
  });

  test("a show that isn't there says so", async ({ page }) => {
    await page.goto("/quiz-classes/shows/33333333-3333-4333-8333-999999999999");
    await expect(page.getByRole("heading", { name: "This show isn’t available", level: 1 })).toBeVisible();
    await expect(page.getByTestId("empty-not-found").locator("svg")).toBeVisible();
  });
});
