import { test as base, Page, BrowserContext } from "@playwright/test";

const BASE_URL = "http://localhost:6174";
const API_URL = "http://localhost:8000";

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

    await context.close();
    const newContext = await browser.newContext({
      storageState: undefined,
    });
    await use(newContext);
    await newContext.close();
  },

  authedPage: async ({ authedContext }, use) => {
    const page = await authedContext.newPage();
    await use(page);
    await page.close();
  },
});

export { expect } from "@playwright/test";
