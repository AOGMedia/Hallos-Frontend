import { expect, isPhone, test } from "./support/test";

/**
 * The live quiz room without video (the room polls the server): the lobby,
 * going live, a question, raising a hand, answering, the run sheet and the
 * results. Polling is every 3 seconds while live, so waits allow for it.
 */

const POLL = { timeout: 9_000 };

test.describe("contestant", () => {
  test("raise a hand, get picked, answer right, then see the results", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.push();
    await page.goto(`/quiz-classes/${quiz.id}/room`);

    const card = page.getByTestId("question-card");
    await expect(card.getByText("What is the closest planet to the sun?")).toBeVisible();
    await expect(page.getByText("Q1/2")).toBeVisible();

    await page.getByTestId("hand-button").click();
    await expect(page.getByTestId("hand-button")).toContainText("1st in line");
    expect(room.calls.find((c) => c.action === "hand")?.body).toMatchObject({ up: true, seat: "seat-1" });

    room.pick();
    await expect(card.getByText("You're answering. Pick one!")).toBeVisible(POLL);
    await card.getByRole("button", { name: /Mercury/ }).click();
    await expect(page.getByTestId("moment")).toContainText("You got it!");
    expect(room.calls.find((c) => c.action === "answer")?.body).toMatchObject({ roundId: "round-1", option: 1, seat: "seat-1" });

    room.end();
    const results = page.getByTestId("results");
    await expect(results).toBeVisible(POLL);
    await expect(results.getByTestId("my-result")).toContainText("1st");
    await expect(results.getByTestId("my-result")).toContainText("10 HP");
  });

  test("waits in the lobby until the host goes live", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "open" });
    api.addRoom(quiz.id, { status: "open" });
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("lobby")).toBeVisible();
    await expect(page.getByText("You're in. Stay here: the quiz starts when the host goes live.")).toBeVisible();
    await expect(page.getByTestId("go-live")).toHaveCount(0);
    await expect(page.getByText(/Starts in \d+m/)).toBeVisible();
  });

  test("opens gifts for the host from the side rail", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    api.addRoom(quiz.id);
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await page.getByTestId("gift-button").click();
    const sheet = page.getByTestId("gift-sheet");
    await expect(sheet.getByRole("button", { name: /Send Rose for/ })).toBeVisible();
    await expect(sheet.getByText("Your wallet")).toBeVisible();
  });

  test("a quiz that isn't there shows a friendly page", async ({ page }) => {
    await page.goto("/quiz-classes/22222222-2222-4222-8222-999999999999/room");
    await expect(page.getByRole("heading", { name: "This quiz isn't here", level: 1 })).toBeVisible();
    await expect(page.getByTestId("empty-not-found").locator("svg")).toBeVisible();
  });
});

test.describe("team competition", () => {
  test("shows whose turn it is, team standings and team results", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", kind: "competition" });
    const room = api.addRoom(quiz.id, { competition: true });
    room.push();
    room.state.leaderboard = {
      people: [{ rank: 1, userId: 21, name: "Tunde Bello", teamId: "team-eagles", points: 20, correct: 1, answered: 1 }],
      teams: [
        { id: "team-eagles", name: "Covenant Eagles", badge: "CE", colour: "#14c877", points: 20, correct: 1, rank: 1 },
        { id: "team-owls", name: "UNILAG Owls", badge: "UO", colour: "#6a57e5", points: 0, correct: 0, rank: 2 },
      ],
      me: null,
    };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("question-card").getByText("UNILAG Owls' turn")).toBeVisible();

    if (isPhone(page)) await page.getByTestId("board-button").click();
    const board = page.getByTestId("leaderboard").first();
    await board.getByRole("tab", { name: "Teams" }).click();
    await expect(board.getByText("Covenant Eagles").first()).toBeVisible();
    if (isPhone(page)) await page.keyboard.press("Escape");

    room.end();
    const results = page.getByTestId("results");
    await expect(results).toBeVisible(POLL);
    await expect(results.getByRole("region", { name: "Teams" }).getByText("Covenant Eagles")).toBeVisible();
  });
});

test.describe("host", () => {
  test("go live, push and skip a question, then end the quiz", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "open", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host", status: "open" });
    await page.goto(`/quiz-classes/${quiz.id}/room`);

    await expect(page.getByText("You're the host")).toBeVisible();
    await page.getByTestId("go-live").click();
    const sheet = page.getByTestId("run-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("What is the closest planet to the sun?")).toBeVisible();

    await sheet.getByRole("button", { name: "Push question 1" }).click();
    await expect(sheet.getByText(/On air/)).toBeVisible();
    // Hosts on phones read the question in the run sheet; elsewhere the card shows too.
    if (!isPhone(page)) await expect(page.getByTestId("question-card").getByText("What is the closest planet to the sun?")).toBeVisible();
    await expect(sheet.getByText("No hands yet. They'll show here in order.")).toBeVisible();
    await expect(sheet.getByText("Mercury")).toBeVisible();

    await sheet.getByRole("button", { name: "Skip question" }).click();
    await expect(sheet.getByRole("button", { name: "Push question 2" })).toBeVisible();

    await sheet.getByRole("button", { name: "End quiz", exact: true }).click();
    await page.getByTestId("confirm-end").click();
    await expect(page.getByTestId("results")).toBeVisible(POLL);
    await expect(page.getByText("No scores this time")).toBeVisible();
    expect(room.calls.map((c) => c.action)).toEqual(expect.arrayContaining(["go-live", "push", "skip", "end"]));
  });
});

test.describe("getting in", () => {
  test("a live quiz offers Watch live to visitors", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    await page.goto(`/quiz-classes/${quiz.id}`);
    const link = page.getByTestId("room-link");
    await expect(link).toHaveText("Watch live");
    await expect(link).toHaveAttribute("href", `/quiz-classes/${quiz.id}/room`);
  });

  test("registered contestants get Join the quiz", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    api.state.registrations.set(quiz.id, {
      id: "r1", status: "confirmed", method: "free", team: null, payment: null, registeredAt: new Date().toISOString(), cancelledAt: null, isTest: false,
    });
    await page.goto(`/quiz-classes/${quiz.id}`);
    await expect(page.getByTestId("room-link")).toHaveText("Join the quiz");
  });

  test("a quiz days away has no room button yet", async ({ page, api }) => {
    const quiz = api.addPublic();
    await page.goto(`/quiz-classes/${quiz.id}`);
    await expect(page.getByRole("button", { name: "Register", exact: true })).toBeVisible();
    await expect(page.getByTestId("room-link")).toHaveCount(0);
  });
});
