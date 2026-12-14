import { expect, footerButton, isPhone, localDateTime, test } from "./support/test";

const CSV = [
  "Question,Option A,Option B,Option C,Option D,Correct,Difficulty",
  "What is the boiling point of water at sea level?,90 C,100 C,110 C,120 C,B,easy",
  "Which gas do plants take in?,Oxygen,Carbon dioxide,Nitrogen,,B,medium",
  "Bad row,Yes,No,,,E,easy",
].join("\n");

test.describe("Quiz class builder", () => {
  test("a host builds a quiz class from scratch and sends it for review", async ({ page, api }) => {
    await page.goto("/quiz-classes/studio/new");

    // Basics: typing a title creates the draft and the address changes to it.
    await page.getByLabel("Title").fill("Friday Science Night");
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await expect(page).toHaveURL(/\/quiz-classes\/studio\/11111111-/);
    expect(api.state.classes.size).toBe(1);
    await footerButton(page, "Continue").click();

    // Format: a competition with two teams, a start time.
    await page.getByRole("radio", { name: /Competition/ }).click();
    await page.getByLabel("Starts").fill(localDateTime(5));
    await page.getByRole("button", { name: "Add a team" }).click();
    await page.getByRole("button", { name: "Add a team" }).click();
    await page.getByLabel("Team 1 name").fill("Red Rockets");
    await page.getByLabel("Team 2 name").fill("Blue Comets");
    await footerButton(page, "Continue").click();

    // Questions: one written by hand...
    await page.getByRole("button", { name: "Write one" }).click();
    const sheet = page.getByRole("dialog", { name: "New question" });
    await sheet.getByLabel("Question").fill("Which planet is closest to the sun?");
    await sheet.getByRole("textbox", { name: "Option A" }).fill("Venus");
    await sheet.getByRole("textbox", { name: "Option B" }).fill("Mercury");
    await sheet.getByRole("textbox", { name: "Option C" }).fill("Mars");
    await sheet.getByRole("textbox", { name: "Option D" }).fill("Earth");
    await sheet.getByRole("button", { name: "Mark option B as correct" }).click();
    await sheet.getByRole("button", { name: "Add question" }).click();
    await expect(page.getByTestId("question-row")).toHaveCount(1);

    // ...two from the pool (answers stay hidden while browsing)...
    await page.getByRole("button", { name: "From the pool" }).click();
    const pool = page.getByRole("dialog", { name: "Question pool" });
    await pool.getByRole("button", { name: /Pool question number 1/ }).click();
    await pool.getByRole("button", { name: /Pool question number 2/ }).click();
    await pool.getByRole("button", { name: "Add 2 questions" }).click();
    await expect(page.getByTestId("question-row")).toHaveCount(3);

    // ...and two from a spreadsheet, with the bad line explained.
    await page.getByRole("button", { name: "Import a file" }).click();
    const importer = page.getByRole("dialog", { name: "Import from a spreadsheet" });
    await importer.getByLabel("Question file").setInputFiles({ name: "questions.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
    await expect(importer.getByText("Line 4")).toBeVisible();
    await importer.getByRole("button", { name: "Add 2 questions" }).click();
    await expect(page.getByTestId("question-row")).toHaveCount(5);
    await footerButton(page, "Continue").click();

    // Rewards: a prize for first place; the cost shows in naira.
    await page.getByRole("button", { name: "Add 1st place" }).click();
    await expect(page.getByTestId("reward-total")).toContainText("₦14,000.00");
    await footerButton(page, "Continue").click();

    // Review and submit.
    await expect(page.getByText("Ready for review")).toBeVisible();
    await footerButton(page, "Submit for review").click();
    await expect(page.getByTestId("status-panel")).toContainText("Waiting for review");

    const [quiz] = [...api.state.classes.values()];
    expect(quiz.status).toBe("in_review");
    expect(quiz.title).toBe("Friday Science Night");
    expect(quiz.kind).toBe("competition");
    expect(quiz.teams.map((t) => t.name)).toEqual(["Red Rockets", "Blue Comets"]);
    expect(quiz.questions).toHaveLength(5);
    expect(quiz.questions[0]).toMatchObject({ text: "Which planet is closest to the sun?", correctIndex: 1, source: "host" });
    expect(quiz.questions[1]).toMatchObject({ source: "pool", poolQuestionId: "00000000-0000-4000-8000-000000000001" });
    expect(quiz.rewards.positions).toEqual([10]);
  });

  test("submitting lists what's missing and jumps to it", async ({ page, api }) => {
    const quiz = api.addClass({ title: "Half done quiz" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await page.getByRole("button", { name: /^Review/ }).click();

    await expect(page.getByText("Before you submit")).toBeVisible();
    await page.getByRole("button", { name: "Choose when it starts." }).click();
    await expect(page.getByLabel("Starts")).toBeVisible();
    await expect(page.getByText("Choose when it starts.")).toBeVisible();
    expect(quiz.status).toBe("draft");
  });

  test("a quiz in review can be taken back to edit", async ({ page, api }) => {
    const quiz = api.readyClass({ status: "in_review" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await expect(page.getByTestId("status-panel")).toContainText("Waiting for review");
    await expect(footerButton(page, /Submit/)).toHaveCount(0);

    await page.getByRole("button", { name: "Take back to edit" }).click();
    await expect(page.getByRole("navigation", { name: "Steps" })).toBeVisible();
    expect(quiz.status).toBe("draft");
  });

  test("paying the rewards: a short wallet gets a top-up link, then it opens", async ({ page, api }) => {
    const quiz = api.readyClass({ status: "awaiting_funds" });
    api.state.balance.NGN = 5000;
    await page.goto(`/quiz-classes/studio/${quiz.id}`);

    const panel = page.getByTestId("status-panel");
    await panel.getByRole("button", { name: "Pay ₦21,000.00 and open" }).click();
    await expect(panel.getByRole("alert")).toContainText("doesn’t have enough");
    await expect(panel.getByRole("link", { name: "Top up ₦16,000.00" })).toHaveAttribute("href", "/dashboard/wallet");

    api.state.balance.NGN = 50000;
    await panel.getByRole("button", { name: "Pay ₦21,000.00 and open" }).click();
    await expect(panel).toContainText("Approved and open");
    expect(quiz.status).toBe("open");
  });

  test("an approved quiz: moving the time saves straight away, other changes ask first", async ({ page, api }) => {
    const quiz = api.readyClass({ status: "open" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await page.getByRole("button", { name: /^Format/ }).click();

    await page.getByLabel("Starts").fill(localDateTime(6));
    await footerButton(page, "Save changes").click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    expect(quiz.status).toBe("open");

    await page.getByRole("button", { name: /^Basics/ }).click();
    await page.getByLabel("Title").fill("Friday Science Night, updated");
    await footerButton(page, "Save changes").click();
    const confirm = page.getByRole("dialog", { name: "Send it back to review?" });
    await expect(confirm).toContainText("held rewards go back");
    await confirm.getByRole("button", { name: "Save and send to review" }).click();
    await expect(page.getByTestId("status-panel")).toContainText("Waiting for review");
    expect(quiz.status).toBe("in_review");
  });

  test("once someone registers, only the time, length and limit can change", async ({ page, api }) => {
    const quiz = api.readyClass({ status: "open" });
    api.state.contestants.set(quiz.id, [
      { id: "c1", userId: 5, name: "Chidi Obi", method: "free", team: null, registeredAt: new Date().toISOString() },
    ]);
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await expect(page.getByTestId("edit-rules")).toContainText("1 person has registered, so only the start time, length and contestant limit can change now.");

    await page.getByRole("button", { name: /^Format/ }).click();
    await page.getByLabel("Starts").fill(localDateTime(6));
    await page.getByRole("button", { name: /^Basics/ }).click();
    await page.getByLabel("Title").fill("A new title");
    await footerButton(page, "Save changes").click();
    const sheet = page.getByRole("dialog", { name: "Some changes can’t be saved" });
    await expect(sheet).toContainText("1 person has registered");
    await sheet.getByRole("button", { name: "Undo those changes" }).click();
    await expect(page.getByLabel("Title")).toHaveValue(quiz.title);

    await footerButton(page, "Save changes").click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    expect(quiz.status).toBe("open");
  });

  test("a change made elsewhere is caught, not overwritten", async ({ page, api }) => {
    const quiz = api.addClass({ title: "Shared quiz" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await expect(page.getByLabel("Title")).toHaveValue("Shared quiz");
    quiz.version = 7; // someone saved from another tab

    await page.getByLabel("Title").fill("Shared quiz, my edit");
    await expect(page.getByText("This quiz changed in another tab or device.")).toBeVisible();
    expect(quiz.title).toBe("Shared quiz");
  });

  test("a draft can be deleted", async ({ page, api }) => {
    const quiz = api.addClass({ title: "Throwaway quiz" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await page.getByRole("button", { name: /^Review/ }).click();
    await page.getByRole("button", { name: "Delete draft" }).click();
    await page.getByRole("dialog", { name: "Delete this draft?" }).getByRole("button", { name: "Delete draft" }).click();
    await expect(page).toHaveURL(/\/dashboard\/quiz-classes$/);
    expect(api.state.classes.size).toBe(0);
  });

  test("people who can't host yet see a friendly message", async ({ page, api }) => {
    api.state.canHost = false;
    await page.goto("/quiz-classes/studio/new");
    await expect(page.getByRole("heading", { name: "Quiz classes aren’t open yet" })).toBeVisible();
  });

  test("the builder fits a phone screen without sideways scrolling", async ({ page }) => {
    test.skip(!isPhone(page), "phone only");
    await page.goto("/quiz-classes/studio/new");
    await expect(page.getByLabel("Title")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("My quiz classes", () => {
  test("lists the host's quiz classes and opens one", async ({ page, api }) => {
    api.readyClass({ status: "awaiting_funds", title: "Maths Marathon" });
    api.addClass({ title: "Draft in progress" });
    await page.goto("/dashboard/quiz-classes");

    const rows = page.getByTestId("quiz-class-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: "Maths Marathon" })).toContainText("Pay rewards");
    await expect(rows.filter({ hasText: "Maths Marathon" })).toContainText("Pay the rewards to open it");
    // The prizes show in MP and in money.
    await expect(rows.filter({ hasText: "Maths Marathon" })).toContainText("15 MP");
    await expect(rows.filter({ hasText: "Maths Marathon" })).toContainText("₦21,000.00");
    // The filters: only drafts and things needing the host.
    await page.getByRole("button", { name: /Upcoming/ }).click();
    await expect(page.getByRole("heading", { name: "Nothing coming up yet" })).toBeVisible();
    await page.getByRole("button", { name: /Needs you/ }).click();
    await expect(rows).toHaveCount(2);
    await rows.filter({ hasText: "Maths Marathon" }).click();
    await expect(page.getByTestId("status-panel")).toContainText("Pay the rewards to open it");
  });

  test("an open quiz shows how full it is", async ({ page, api }) => {
    api.readyClass({ title: "Maths Marathon", status: "open", maxContestants: 200, registered: 64 } as never);
    await page.goto("/dashboard/quiz-classes");
    await expect(page.getByTestId("seats")).toContainText("64 registered");
    await expect(page.getByTestId("seats")).toContainText("of 200");
  });

  test("hosts are told what MP is worth and where the money goes", async ({ page, api }) => {
    const quiz = api.readyClass({ pricePoints: 10 });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /Format/ }).click();
    // 10 MP at 1,400 naira each, minus the 20% Hallos share.
    await expect(page.getByTestId("price-in-money")).toContainText("₦14,000.00 per contestant");
    await expect(page.getByTestId("price-in-money")).toContainText("you get ₦11,200.00 after the 20% Hallos share");
    await page.getByRole("button", { name: "What is MP?" }).click();
    const sheet = page.getByRole("dialog", { name: "How Morgan Points work" });
    await expect(sheet).toContainText("1 MP = ₦1,400.00");
    await expect(sheet).toContainText("1 MP = $1.00");
    await expect(sheet).toContainText("Whatever nobody wins comes back to you");
    await page.keyboard.press("Escape");

    await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /Rewards/ }).click();
    await expect(page.getByTestId("mp-explainer")).toContainText("Game scores aren’t MP");
  });

  test("a finished quiz can be archived, brought back, and run again", async ({ page, api }) => {
    const quiz = api.readyClass({ title: "Tech Trivia Live", status: "ended" });
    api.readyClass({ title: "Maths Marathon", status: "open" });
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    const panel = page.getByTestId("status-panel");
    await panel.getByRole("button", { name: "Archive" }).click();
    await expect(panel.getByRole("button", { name: "Move out of archive" })).toBeVisible();

    await page.goto("/dashboard/quiz-classes");
    const rows = page.getByTestId("quiz-class-row");
    await expect(rows).toHaveCount(1);
    await page.getByRole("button", { name: /Archived/ }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Tech Trivia Live");
    await rows.click();

    await page.getByTestId("status-panel").getByRole("button", { name: "Move out of archive" }).click();
    await expect(page.getByTestId("status-panel").getByRole("button", { name: "Archive" })).toBeVisible();
    await page.getByTestId("status-panel").getByRole("button", { name: "Run it again" }).click();
    await expect(page).not.toHaveURL(new RegExp(`/studio/${quiz.id}$`));
    await expect(page.getByLabel("Title")).toHaveValue("Tech Trivia Live");
  });

  test("first visit shows how to start", async ({ page }) => {
    await page.goto("/dashboard/quiz-classes");
    await page.getByRole("link", { name: "Start building" }).click();
    await expect(page).toHaveURL(/\/quiz-classes\/studio\/new$/);
    await expect(page.getByLabel("Title")).toBeVisible();
  });

  test("the sidebar shows Quiz classes only to people who can host", async ({ page, api }) => {
    test.skip(isPhone(page), "the sidebar is a drawer on phones");
    await page.goto("/dashboard/quiz-classes");
    await expect(page.getByRole("link", { name: "Quiz classes" })).toBeVisible();

    api.state.canHost = false;
    await page.reload();
    await expect(page.getByRole("heading", { name: "Quiz classes aren’t open yet" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Quiz classes" })).toHaveCount(0);
  });
});
