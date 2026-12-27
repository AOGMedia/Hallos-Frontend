import { expect, test } from "./support/test";

/**
 * Paying with Whop: the return page confirms with the backend (never trusting
 * Whop's status in the link), keeps asking while Whop confirms, and the
 * embedded checkout page refuses links that weren't made by Hallos.
 */

const verifyUrl = (query: Record<string, string>) => `/payments/verify?${new URLSearchParams(query).toString()}`;
const paidPurchase = {
  success: true,
  gateway: "whop",
  kind: "purchase",
  message: "Payment verified successfully",
  purchase: { id: "p1", userId: "host-1", contentType: "live_series", contentId: "series-1", amount: "10000.00", currency: "NGN", paymentGateway: "whop", paymentReference: "whp_1", paymentStatus: "completed" },
};

test.describe("coming back from Whop", () => {
  test("waits while Whop confirms, then shows the purchase", async ({ page, api }) => {
    api.state.verifyReplies.set("whp_wait", [
      { status: 202, body: { success: false, pending: true, gateway: "whop", message: "Waiting" } },
      { status: 202, body: { success: false, pending: true, gateway: "whop", message: "Waiting" } },
      { status: 200, body: paidPurchase },
    ]);
    await page.goto(verifyUrl({ gateway: "whop", reference: "whp_wait", currency: "NGN", payment: "pay_123", status: "succeeded" }));

    await expect(page.getByText("Confirming your payment…")).toBeVisible();
    await expect(page.getByText("Payment verified")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "View Series" })).toBeVisible();
    // Whop's payment id was passed on, so the backend can fetch that payment from Whop.
    expect(api.state.verifyCalls.every((c) => c.reference === "whp_wait" && c.query.payment === "pay_123")).toBe(true);
    expect(api.state.verifyCalls.length).toBeGreaterThanOrEqual(3);
  });

  test("a cancelled checkout says nothing was charged, without asking the backend", async ({ page, api }) => {
    await page.goto(verifyUrl({ gateway: "whop", reference: "whp_cancel", currency: "NGN", payment: "pay_9", status: "canceled" }));
    await expect(page.getByText("Payment cancelled. You haven’t been charged.")).toBeVisible();
    expect(api.state.verifyCalls).toHaveLength(0);
  });

  test("a declined payment shows why", async ({ page, api }) => {
    api.state.verifyReplies.set("whp_declined", [{ status: 400, body: { success: false, gateway: "whop", message: "Your card was declined." } }]);
    await page.goto(verifyUrl({ gateway: "whop", reference: "whp_declined", currency: "NGN", payment: "pay_2", status: "failed" }));
    await expect(page.getByText("Verification failed", { exact: true })).toBeVisible();
    await expect(page.getByText("Your card was declined.")).toBeVisible();
  });

  test("“succeeded” in the link alone never unlocks anything", async ({ page, api }) => {
    api.state.verifyReplies.set("whp_liar", [{ status: 400, body: { success: false, gateway: "whop", message: "Payment verification failed" } }]);
    await page.goto(verifyUrl({ gateway: "whop", reference: "whp_liar", currency: "NGN", payment: "pay_3", status: "succeeded" }));
    await expect(page.getByText("Verification failed", { exact: true })).toBeVisible();
    await expect(page.getByText("Payment verified")).toHaveCount(0);
  });
});

test.describe("the embedded Whop checkout page", () => {
  test("refuses a link with a bad checkout id or a return link to another site", async ({ page, baseURL }) => {
    await page.goto(`/payments/checkout?${new URLSearchParams({ config: "not-a-checkout", return: `${baseURL}/payments/verify` })}`);
    await expect(page.getByText("This checkout link isn’t valid")).toBeVisible();

    await page.goto(
      `/payments/checkout?${new URLSearchParams({ config: "ch_abc123", return: "https://evil.example/steal", fallback: "https://whop.com/checkout/ch_abc123/" })}`,
    );
    await expect(page.getByText("This checkout link isn’t valid")).toBeVisible();
    // Whop's own page is still offered, because it really is Whop's.
    await expect(page.getByRole("link", { name: "Pay on Whop’s secure page" })).toHaveAttribute("href", "https://whop.com/checkout/ch_abc123/");
  });

  test("never offers a fallback that isn’t Whop’s", async ({ page }) => {
    await page.goto(`/payments/checkout?${new URLSearchParams({ config: "bad", return: "/x", fallback: "https://evil.example/phish" })}`);
    await expect(page.getByText("This checkout link isn’t valid")).toBeVisible();
    await expect(page.getByRole("link", { name: "Pay on Whop’s secure page" })).toHaveCount(0);
  });

  test("shows what’s being paid for and offers Whop’s page if the embed can’t load", async ({ page, baseURL }) => {
    // No network to Whop in tests: the SDK can't load, so the fallback appears.
    await page.route("https://*.whop.com/**", (route) => route.abort());
    await page.goto(
      `/payments/checkout?${new URLSearchParams({
        config: "ch_abc123",
        return: `${baseURL}/payments/verify?gateway=whop&reference=whp_1&currency=NGN`,
        fallback: "https://whop.com/checkout/ch_abc123/",
        title: "Friday Science Night",
        total: "10915",
        currency: "NGN",
      })}`,
    );
    await expect(page.getByText("Friday Science Night")).toBeVisible();
    await expect(page.getByText("Secure checkout by Whop")).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue on Whop" })).toHaveAttribute("href", "https://whop.com/checkout/ch_abc123/", { timeout: 25_000 });
  });
});

test("a quiz class paid by card through Whop opens the embedded checkout on Hallos", async ({ page, api }) => {
  api.state.cardGateway = "whop";
  const quiz = api.addPublic({ title: "Whop Card Quiz", pricePoints: 5 });
  await page.route("https://*.whop.com/**", (route) => route.abort());
  await page.goto(`/quiz-classes/${quiz.id}`);
  await page.getByRole("button", { name: "Register", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: /Card/ }).click();
  await sheet.getByRole("button", { name: /by card/ }).click();

  await expect(page).toHaveURL(/\/payments\/checkout\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("config")).toMatch(/^ch_fake/);
  expect(url.searchParams.get("return")).toContain(`/quiz-classes/${quiz.id}?payment=done&gateway=whop&reference=LQW-`);
  expect(url.searchParams.get("fallback")).toMatch(/^https:\/\/whop\.com\/checkout\//);
  await expect(page.getByText("Whop Card Quiz")).toBeVisible();
});
