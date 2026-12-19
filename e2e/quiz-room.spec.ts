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
    // A score is in points, never in the money unit (MP here).
    await expect(results.getByTestId("my-result")).toContainText("10 pts");
    await expect(results.getByTestId("my-result")).not.toContainText("MP");
  });

  test("the results show the prize once it's paid", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.push();
    room.pick();
    room.state.leaderboard.people = [{ rank: 1, userId: 7, name: "Ada Player", avatarUrl: null, teamId: null, answered: 1, correct: 1, points: 10 }];
    room.state.leaderboard.me = room.state.leaderboard.people[0];
    room.prizes = { status: "pending", winners: [], mine: null };
    room.end();
    await page.goto(`/quiz-classes/${quiz.id}/room`);

    const results = page.getByTestId("results");
    await expect(results.getByText("Working out the prizes…")).toBeVisible(POLL);

    const won = { userId: 7, amount: 7000, points: 5, currency: "NGN" };
    room.prizes = { status: "paid", currency: "NGN", winners: [won], mine: won };
    const prize = results.getByTestId("my-prize");
    await expect(prize).toContainText("₦7,000.00", POLL);
    await expect(prize).toContainText("5 MP");
    await expect(prize.getByRole("link", { name: "Open wallet" })).toHaveAttribute("href", "/dashboard/wallet");
    await expect(results.getByLabel("Podium").getByTestId("prize-chip")).toHaveText("+5 MP");
  });

  test("a contestant shares a picture of their finish", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.push();
    room.pick();
    room.state.leaderboard.people = [
      { rank: 1, userId: 7, name: "Ada Player", avatarUrl: null, teamId: null, answered: 2, correct: 2, points: 20 },
      { rank: 2, userId: 8, name: "Tunde Bello", avatarUrl: null, teamId: null, answered: 1, correct: 1, points: 10 },
    ];
    room.state.leaderboard.me = room.state.leaderboard.people[0];
    const won = { userId: 7, amount: 7000, points: 5, currency: "NGN" };
    room.prizes = { status: "paid", currency: "NGN", winners: [won], mine: won };
    room.end();
    await page.goto(`/quiz-classes/${quiz.id}/room`);

    await page.getByTestId("results").getByRole("button", { name: "Share" }).click();
    const sheet = page.getByRole("dialog", { name: "Share your finish" });
    const card = sheet.getByTestId("share-card");
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("alt", /^I finished 1st in /);
    // A full-size 4:5 picture, ready for WhatsApp status and Instagram.
    expect(await card.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1080, 1350]);

    const download = page.waitForEvent("download");
    await sheet.getByRole("button", { name: "Save image" }).click();
    expect((await download).suggestedFilename()).toBe("hallos-quiz-result.png");
    await sheet.getByRole("button", { name: "Copy link" }).click();
    await expect(sheet.getByRole("button", { name: "Copied" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });

  test("a delayed payout says so instead of spinning forever", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.push();
    room.pick();
    room.state.leaderboard.people = [{ rank: 1, userId: 7, name: "Ada Player", avatarUrl: null, teamId: null, answered: 1, correct: 1, points: 10 }];
    room.state.leaderboard.me = room.state.leaderboard.people[0];
    room.prizes = { status: "pending", delayed: true, winners: [], mine: null } as never;
    room.end();
    await page.goto(`/quiz-classes/${quiz.id}/room`);

    const results = page.getByTestId("results");
    await expect(results.getByTestId("prizes-delayed")).toContainText("taking longer than usual", POLL);
    await expect(results.getByText("Working out the prizes…")).toHaveCount(0);
    // One player: the podium shows one place, not empty blocks.
    await expect(results.getByLabel("Podium").getByText("You", { exact: true })).toBeVisible();
  });

  test("the leaderboard opens big", async ({ page, api }) => {
    test.skip(isPhone(page), "phones already open it as a sheet");
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.push();
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await page.getByTestId("board-expand").click();
    const big = page.getByTestId("big-board");
    await expect(big).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(big).toHaveCount(0);
  });

  test("results from a server without prizes still show", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.end();
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("results")).toBeVisible(POLL);
    await expect(page.getByTestId("my-prize")).toHaveCount(0);
    await expect(page.getByText("Working out the prizes…")).toHaveCount(0);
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

  test("the host sees where their money went", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host" });
    room.prizes = {
      status: "paid",
      currency: "NGN",
      winners: [{ userId: 21, amount: 7000, points: 5, currency: "NGN" }],
      mine: null,
      host: [
        { kind: "leftover", position: null, points: 0, amount: 2800, fee: 0, currency: "NGN" },
        { kind: "fees", position: null, points: 0, amount: 22400, fee: 5600, currency: "NGN" },
      ],
      summary: { currency: "NGN", held: 9800, prizes: 7000, returned: 2800, winners: 1, entryFees: { NGN: { host: 22400, hallos: 5600, payments: 4 } } },
    };
    room.end();
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    const payout = page.getByTestId("host-payout");
    await expect(payout).toBeVisible(POLL);
    await expect(payout).toContainText("Prizes to 1 winner");
    await expect(payout).toContainText("₦7,000.00");
    await expect(payout).toContainText("Unused rewards back to you");
    await expect(payout).toContainText("+₦2,800.00");
    await expect(payout).toContainText("Your share of the entry fees");
    await expect(payout).toContainText("+₦22,400.00");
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

test.describe("in the room", () => {
  test("leaving asks first; the live clock runs", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.state.liveAt = new Date(Date.now() - 125_000).toISOString();
    room.push();
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("live-clock")).toHaveText(/^2:0\d$/);

    await page.getByRole("button", { name: "Leave the room" }).click();
    const sheet = page.getByTestId("leave-sheet");
    await expect(sheet).toContainText("Your score stays");
    await sheet.getByRole("button", { name: "Stay" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/quiz-classes/${quiz.id}/room$`));

    await page.getByRole("button", { name: "Leave the room" }).click();
    await page.getByTestId("confirm-leave").click();
    await expect(page).toHaveURL(new RegExp(`/quiz-classes/${quiz.id}$`));
  });

  test("the question folds away and moves out of the way", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.push();
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    const card = page.getByTestId("question-card");
    await expect(card).toBeVisible();

    await page.getByTestId("card-fold").click();
    await expect(card).toHaveCount(0);
    await expect(page.getByTestId("card-folded")).toContainText("Q1");
    await page.getByTestId("card-folded").click();
    await expect(card).toBeVisible();

    // Up with the keyboard (drag works the same way), and it stays there after a reload.
    const before = (await card.boundingBox())!.y;
    await page.getByTestId("card-grip").focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect.poll(async () => (await card.boundingBox())!.y).toBeLessThan(before - 30);
    await page.reload();
    await expect.poll(async () => (await page.getByTestId("question-card").boundingBox())?.y ?? before).toBeLessThan(before - 30);

    // A new question opens it again.
    await page.getByTestId("card-fold").click();
    room.state.round!.status = "skipped";
    room.push();
    await expect(page.getByTestId("question-card")).toBeVisible(POLL);
  });

  test("the quiz poster fills the stage when there's no video", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live" });
    const room = api.addRoom(quiz.id);
    room.state.poster = { style: "arcade", hideTitle: false };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("room-poster").getByTestId("poster-title")).toBeVisible();
  });

  test("a quiz's shared replay shows on its page", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "ended", replays: [{ id: "rec-1", url: "/upload/replay.mp4", startedAt: null, seconds: 600 }] } as never);
    await page.goto(`/quiz-classes/${quiz.id}`);
    await expect(page.getByTestId("replays").getByLabel("Replay")).toHaveAttribute("src", "/upload/replay.mp4");
  });
});

test.describe("host extras", () => {
  test("Push waits until someone has come in to play", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host" });
    room.state.playersJoined = 0;
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    const sheet = page.getByTestId("run-sheet");
    await expect(sheet.getByTestId("waiting-for-players")).toContainText("Nobody has come in to play yet");
    await expect(sheet.getByRole("button", { name: /^Push question/ })).toBeDisabled();

    room.state.playersJoined = 1;
    room.state.seq += 1;
    await expect(sheet.getByRole("button", { name: "Push question 1" })).toBeEnabled(POLL);
  });

  test("recording: choose what to record, start and stop; everyone sees REC", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host" });
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await page.getByTestId("record-button").click();
    const sheet = page.getByTestId("record-sheet");
    await expect(sheet.getByTestId("record-preview")).toContainText("The question card on screen isn't in the video");

    await sheet.getByTestId("record-mode-manual").click();
    await sheet.getByTestId("record-start").click();
    await expect(page.getByTestId("rec-badge")).toBeVisible(POLL);
    await expect(sheet.getByTestId("record-stop")).toBeVisible();
    await sheet.getByTestId("record-stop").click();
    await expect(page.getByTestId("rec-badge")).toHaveCount(0, POLL);
    expect(room.calls.filter((c) => c.action === "recording").map((c) => c.body)).toEqual([
      { action: "mode", mode: "manual" },
      { action: "start" },
      { action: "stop" },
    ]);
  });

  test("after the quiz: preview, save, discard, and share a recording", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host" });
    const part = (n: number) => ({ id: null, filename: `part-${n}.mp4`, status: "ready", isPublic: false, url: null, previewUrl: `/upload/part-${n}.mp4`, startedAt: null, endedAt: null, seconds: 300 + n });
    room.recordings = [part(1), part(2)];
    room.end();
    await page.goto(`/quiz-classes/${quiz.id}/room`);

    const panel = page.getByTestId("recordings");
    await expect(panel.getByTestId("recording")).toHaveCount(2, POLL);
    await expect(panel.getByTestId("recording").first().getByLabel("Recording part 1")).toHaveAttribute("src", "/upload/part-1.mp4#t=0.5");
    await panel.getByTestId("recording").nth(1).getByTestId("recording-discard").click();
    await expect(panel.getByTestId("recording")).toHaveCount(1);
    await panel.getByTestId("recording-save").click();
    await expect(panel).toContainText("Saved · Private");
    await panel.getByTestId("recording-public").click();
    await expect(panel.getByTestId("recording-public")).toHaveAttribute("aria-checked", "true");
    await expect(panel).toContainText("Saved · Public");
  });

  test("the lobby lets the host choose to record the whole quiz", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "open", isHost: true });
    api.addRoom(quiz.id, { role: "host", status: "open" });
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await page.getByTestId("lobby-record").click();
    await page.getByTestId("record-mode-full").click();
    await expect(page.getByTestId("record-sheet")).toContainText("Recording starts the moment you go live");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("lobby-record")).toContainText("the whole quiz");
  });
});

test.describe("host gifts players", () => {
  const people = [
    { rank: 1, userId: 22, name: "Chioma Eze", avatarUrl: null, teamId: null, points: 40, correct: 4, answered: 4 },
    { rank: 2, userId: 7, name: "Ada Player", avatarUrl: null, teamId: null, points: 30, correct: 3, answered: 4 },
    { rank: 3, userId: 21, name: "Tunde Bello", avatarUrl: null, teamId: null, points: 20, correct: 2, answered: 3 },
    { rank: 4, userId: 23, name: "Kemi Adeyemi", avatarUrl: null, teamId: null, points: 10, correct: 1, answered: 2 },
  ];

  test("during the quiz: the top 3 get a Crown each, then one player gets my own amount", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "live", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host" });
    room.state.leaderboard = { people, teams: [], me: null };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("gift-button")).toHaveCount(0); // the host doesn't gift themselves
    await page.getByTestId("gift-players-button").click();
    const sheet = page.getByTestId("gift-players-sheet");
    await expect(sheet.getByTestId("gift-player-23")).toContainText("Kemi Adeyemi");

    await sheet.getByTestId("gift-top3").click();
    for (const id of [22, 7, 21]) await expect(sheet.getByTestId(`gift-player-${id}`)).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByTestId("gift-player-23")).toHaveAttribute("aria-pressed", "false");
    await sheet.getByTestId("gift-choice-crown").click();
    await expect(sheet.getByTestId("gift-summary")).toContainText("3 players each get 4 MP");
    await expect(sheet.getByTestId("gift-summary")).toContainText("You pay ₦21,000.00");
    await sheet.getByTestId("gift-send").click();
    await expect(sheet.getByTestId("gift-outcome")).toContainText("Sent to Chioma Eze, Ada Player, Tunde Bello");
    const sent = room.calls.filter((c) => c.action === "gifts");
    expect(sent.map((c) => [c.body.to, c.body.code])).toEqual([[22, "crown"], [7, "crown"], [21, "crown"]]);
    expect(new Set(sent.map((c) => c.body.idempotencyKey)).size).toBe(3); // one key each: a retry never pays twice
    await expect(sheet.getByTestId("gift-player-22")).toContainText("5 MP"); // what each has been given so far

    await sheet.getByTestId("gift-player-23").click();
    await sheet.getByTestId("gift-choice-custom").click();
    await sheet.getByTestId("gift-own-amount").fill("0.5");
    await expect(sheet.getByText("Enter 1 to 1,000 MP, with at most 2 decimals.")).toBeVisible();
    await expect(sheet.getByTestId("gift-send")).toBeDisabled();
    await sheet.getByTestId("gift-own-amount").fill("25");
    await expect(sheet.getByTestId("gift-summary")).toContainText("Kemi Adeyemi gets 20 MP");
    await sheet.getByTestId("gift-send").click();
    await expect(sheet.getByTestId("gift-outcome")).toContainText("Sent to Kemi Adeyemi");
    expect(room.calls.filter((c) => c.action === "gifts").at(-1)?.body).toMatchObject({ to: 23, code: "custom", points: 25 });
  });

  test("after the quiz: Gift the top 3 from the results", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "ended", isHost: true });
    const room = api.addRoom(quiz.id, { role: "host", status: "ended" });
    room.state.leaderboard = { people, teams: [], me: null };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await page.getByTestId("reward-top3").click();
    const sheet = page.getByTestId("gift-players-sheet");
    for (const id of [22, 7, 21]) await expect(sheet.getByTestId(`gift-player-${id}`)).toHaveAttribute("aria-pressed", "true");
    await sheet.getByTestId("gift-choice-rocket").click();
    await sheet.getByTestId("gift-send").click();
    await expect(sheet.getByTestId("gift-outcome")).toContainText("Sent to");
    expect(room.calls.filter((c) => c.action === "gifts")).toHaveLength(3);
  });

  test("a player sees what the host gifted them on their results; players can't gift players", async ({ page, api }) => {
    const quiz = api.addPublic({ status: "ended" });
    const room = api.addRoom(quiz.id, { status: "ended" });
    const mine = { ...people[1] };
    room.state.leaderboard = { people, teams: [], me: mine };
    room.giftsFromHost = { count: 2, points: 6, received: 4.8 };
    await page.goto(`/quiz-classes/${quiz.id}/room`);
    await expect(page.getByTestId("gifts-from-host")).toContainText("The host gifted you 4.8 MP. It's in your wallet.");
    await expect(page.getByTestId("reward-players")).toHaveCount(0);
  });
});
