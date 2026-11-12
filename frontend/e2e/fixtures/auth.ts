import { test as base, Page, BrowserContext } from "@playwright/test";

// The frontend under test. The backend is reached through the frontend's own
// /api proxy, so no backend address is needed here.
const BASE_URL = "http://localhost:6174";

type AuthFixtures = {
  authedContext: BrowserContext;
  authedPage: Page;
};

export const test = base.extend<AuthFixtures>({
  authedContext: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    const passwordInput = page.locator('input[type="password"], input[name="password"]');

    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await passwordInput.fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home)/, { timeout: 15000 }).catch(() => {});
    }

    await use(context);
    await context.close();
  },

  authedPage: async ({ authedContext }, use) => {
    const page = await authedContext.newPage();
    await use(page);
    await page.close();
  },
});

export { expect } from "@playwright/test";
