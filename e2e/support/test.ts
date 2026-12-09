import { expect, type Page, test as base } from "@playwright/test";
import { FakeApi } from "./fake-api";

/**
 * `api` is a fresh fake backend per test, already wired into the page and
 * signed in as a host. Change `api.state` before the first `page.goto`.
 */
export const test = base.extend<{ api: FakeApi }>({
  api: [
    async ({ page }, use) => {
      const api = new FakeApi();
      await api.install(page);
      await use(api);
    },
    { auto: true },
  ],
});

export { expect };

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768;

/** The studio's sticky footer button (Continue, Submit for review, Save changes). */
export const footerButton = (page: Page, name: string | RegExp) => page.locator("footer").getByRole("button", { name });

/** "2026-12-20T18:00" for a datetime-local input, `days` from now. */
export function localDateTime(days: number): string {
  const d = new Date(Date.now() + days * 86400_000);
  d.setHours(18, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
