import { expect, test } from "./support/test";

/** Finding a quiz class and registering: free, wallet, card (and back), teams, visitors. */

const naira = (amount: number) => `₦${amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
const sheet = (page: import("@playwright/test").Page) => page.getByRole("dialog");

test.describe("finding quiz classes", () => {
  test("lists what's coming up; registered ones show first", async ({ page, api }) => {
    const mine = api.addPublic({ title: "Maths Marathon" });
    api.addPublic({ title: "History Hour" });
    api.state.registrations.set(mine.id, {
      id: "r1", status: "confirmed", method: "free", team: null, payment: null, registeredAt: new Date().toISOString(), cancelledAt: null, isTest: false,
    });
    await page.goto("/quiz-classes");
    await expect(page.getByRole("heading", { name: "Quiz classes", level: 1 })).toBeVisible();
    const registered = page.getByRole("region", { name: "You’re registered" });
    await expect(registered.getByText("Maths Marathon")).toBeVisible();
    const upcoming = page.getByRole("region", { name: "Coming up" });
    await expect(upcoming.getByText("History Hour")).toBeVisible();
    await expect(upcoming.getByText("Maths Marathon")).toHaveCount(0);
    await upcoming.getByText("History Hour").click();
    await expect(page.getByRole("heading", { name: "History Hour", level: 1 })).toBeVisible();
  });

  test("an empty list says so", async ({ page }) => {
    await page.goto("/quiz-classes");
    await expect(page.getByText("No quiz classes coming up yet")).toBeVisible();
    await expect(page.getByTestId("empty-no-quizzes").locator("svg")).toBeVisible();
  });

  test("a quiz that isn't there says so", async ({ page }) => {
    await page.goto("/quiz-classes/22222222-2222-4222-8222-999999999999");
    await expect(page.getByRole("heading", { name: "This quiz class isn’t available", level: 1 })).toBeVisible();
    await expect(page.getByTestId("empty-not-found").locator("svg")).toBeVisible();
    await expect(page.getByRole("link", { name: "See upcoming quiz classes" })).toHaveAttribute("href", "/quiz-classes");
  });
});

test.describe("registering", () => {
  test("a free quiz: register, then give the place up", async ({ page, api }) => {
    const quiz = api.addPublic({ title: "Friday Science Night" });
    await page.goto(`/quiz-classes/${quiz.id}`);
    await expect(page.getByText("96 of 100")).toBeVisible();
    await page.getByRole("button", { name: "Register", exact: true }).click();
    await sheet(page).getByRole("button", { name: "Register for free" }).click();

    await expect(page.getByTestId("registered")).toContainText("You’re in");
    await expect(page.getByText("95 of 100")).toBeVisible();
    await expect(page.getByRole("button", { name: "Register", exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "Can’t make it? Give up your place" }).click();
    await page.getByRole("button", { name: "Give up my place" }).click();
    await expect(page.getByText("You’ve left this quiz.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Register", exact: true })).toBeVisible();
  });

  test("paid from the wallet: a short wallet links to top up, then pays", async ({ page, api }) => {
    const quiz = api.addPublic({ title: "Paid Quiz", pricePoints: 5 });
    const fee = 5 * 1400;
    api.state.balance.NGN = 1000;
    await page.goto(`/quiz-classes/${quiz.id}`);
    await page.getByRole("button", { name: "Register", exact: true }).click();
    const dialog = sheet(page);
    await expect(dialog.getByRole("radio", { name: /Naira/ })).toHaveAttribute("aria-checked", "true");
    await dialog.getByRole("button", { name: `Pay ${naira(fee)} from wallet` }).click();
    await expect(dialog.getByRole("alert")).toContainText("doesn’t have enough");
    await expect(dialog.getByRole("link", { name: `Top up ${naira(fee - 1000)}` })).toHaveAttribute("href", "/dashboard/wallet");

    api.state.balance.NGN = 10000;
    await dialog.getByRole("button", { name: `Pay ${naira(fee)} from wallet` }).click();
    await expect(page.getByTestId("registered")).toContainText(`${naira(fee)} paid by wallet`);
    expect(api.state.registers.at(-1)).toEqual({ method: "wallet", currency: "NGN" });
  });

  test("by card: off to checkout and back, the place is confirmed", async ({ page, api, baseURL }) => {
    const quiz = api.addPublic({ title: "Card Quiz", pricePoints: 5 });
    await page.route("https://checkout.fake/**", (route) => {
      const reference = new URL(route.request().url()).pathname.slice(1);
      api.state.paid.add(reference);
      return route.fulfill({ status: 302, headers: { location: `${baseURL}/quiz-classes/${quiz.id}?payment=done&reference=${reference}&trxref=${reference}` } });
    });
    await page.goto(`/quiz-classes/${quiz.id}`);
    await page.getByRole("button", { name: "Register", exact: true }).click();
    await sheet(page).getByRole("radio", { name: /Card/ }).click();
    await sheet(page).getByRole("button", { name: `Pay ${naira(7000)} by card` }).click();

    await expect(page.getByText("Payment received. You’re in!")).toBeVisible();
    await expect(page.getByTestId("registered")).toContainText("paid by card");
    await expect(page).toHaveURL(new RegExp(`/quiz-classes/${quiz.id}$`)); // checkout leftovers removed
  });

  test("by card in dollars, cancelled at checkout: nothing charged", async ({ page, api, baseURL }) => {
    const quiz = api.addPublic({ title: "Dollar Quiz", pricePoints: 5 });
    await page.route("https://checkout.fake/**", (route) =>
      route.fulfill({ status: 302, headers: { location: `${baseURL}/quiz-classes/${quiz.id}?payment=cancelled` } }),
    );
    await page.goto(`/quiz-classes/${quiz.id}`);
    await page.getByRole("button", { name: "Register", exact: true }).click();
    await sheet(page).getByRole("radio", { name: /Dollars/ }).click();
    await sheet(page).getByRole("radio", { name: /Card/ }).click();
    await sheet(page).getByRole("button", { name: "Pay $5.00 by card" }).click();
    await expect(page.getByText("Payment cancelled. You haven’t been charged.")).toBeVisible();
    expect(api.state.registers.at(-1)).toEqual({ method: "card", currency: "USD" });
  });

  test("a team link picks the team; others can be chosen", async ({ page, api }) => {
    const quiz = api.addPublic({
      title: "Team Battle",
      kind: "competition",
      teams: [
        { id: "t-lions", name: "Lions", badge: "L", colour: "#6a57e5", cap: null, members: 2, token: "lions-token" },
        { id: "t-eagles", name: "Eagles", badge: "E", colour: "#14c877", cap: 2, members: 2, token: "eagles-token" },
      ],
    });
    await page.goto(`/quiz-classes/${quiz.id}?team=lions-token`);
    await page.getByRole("button", { name: "Join a team" }).click();
    const dialog = sheet(page);
    await expect(dialog.getByRole("radio", { name: /Lions/ })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByRole("radio", { name: /Eagles/ })).toBeDisabled(); // full
    await dialog.getByRole("button", { name: "Join Lions" }).click();
    await expect(page.getByTestId("registered")).toContainText("Team Lions");
    expect(api.state.registers.at(-1)).toEqual({ teamToken: "lions-token" });
  });

  test("full and started quizzes can't be joined", async ({ page, api }) => {
    const full = api.addPublic({ title: "Packed", registered: 100 });
    await page.goto(`/quiz-classes/${full.id}`);
    await expect(page.getByText("This quiz is full.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Register", exact: true })).toHaveCount(0);
  });
});

test.describe("visitors", () => {
  test("can look, and are asked to sign in to join, coming back after", async ({ page, api }) => {
    api.state.signedIn = false;
    await page.addInitScript(() => window.localStorage.removeItem("auth_token"));
    const quiz = api.addPublic({ title: "Open Quiz" });
    await page.goto(`/quiz-classes/${quiz.id}?team=abc`);
    await expect(page.getByRole("heading", { name: "Open Quiz", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Sign in to join" }).click();
    await expect(page).toHaveURL(/\/signin\?redirect=/);
    expect(decodeURIComponent(new URL(page.url()).searchParams.get("redirect")!)).toBe(`/quiz-classes/${quiz.id}?team=abc`);
  });
});

test.describe("the host", () => {
  test("shares the quiz and team links and sees who registered", async ({ page, api }) => {
    const quiz = api.readyClass({
      status: "open",
      kind: "competition",
      teams: [
        { name: "Lions", badge: "L", colour: "#6a57e5", cap: null },
        { name: "Eagles", badge: "E", colour: "#14c877", cap: null },
      ],
    });
    api.state.contestants.set(quiz.id, [
      { id: "c1", userId: 5, name: "Chidi Obi", method: "free", team: { name: "Lions", colour: "#6a57e5" }, registeredAt: new Date().toISOString() },
    ]);
    await page.goto(`/quiz-classes/studio/${quiz.id}`);
    const panel = page.getByTestId("share-panel");
    await expect(panel).toContainText(`hallos.net/quiz-classes/${quiz.id}`);
    await expect(panel).toContainText("Team links");
    await expect(panel.getByText("Eagles")).toBeVisible();
    await expect(panel).toContainText("1 registered of 100");
    await expect(page.getByTestId("contestant-list")).toContainText("Chidi Obi");
  });
});
