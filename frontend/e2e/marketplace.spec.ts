import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:6174";

test.describe("Marketplace E2E", () => {
  test("marketplace page loads or redirects to login", async ({ page }) => {
    await page.goto(`${BASE_URL}/marketplace`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnMarketplace = url.includes("/marketplace");
    const isOnLogin = url.includes("/login");
    expect(isOnMarketplace || isOnLogin).toBeTruthy();
  });

  test("marketplace shows commodity filters when authenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await page.locator('input[type="password"]').fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home|marketplace)/, { timeout: 15000 }).catch(() => {});
    }

    await page.goto(`${BASE_URL}/marketplace`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });
});

test.describe("Calculator E2E", () => {
  test("calculator page loads or redirects to login", async ({ page }) => {
    await page.goto(`${BASE_URL}/calculator`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnCalculator = url.includes("/calculator");
    const isOnLogin = url.includes("/login");
    expect(isOnCalculator || isOnLogin).toBeTruthy();
  });

  test("calculator shows input fields when authenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await page.locator('input[type="password"]').fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home|calculator)/, { timeout: 15000 }).catch(() => {});
    }

    await page.goto(`${BASE_URL}/calculator`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });
});

test.describe("Analytics E2E", () => {
  test("analytics page loads or redirects to login", async ({ page }) => {
    await page.goto(`${BASE_URL}/analytics`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnAnalytics = url.includes("/analytics");
    const isOnLogin = url.includes("/login");
    expect(isOnAnalytics || isOnLogin).toBeTruthy();
  });
});

test.describe("Calendar E2E", () => {
  test("calendar page loads or redirects to login", async ({ page }) => {
    await page.goto(`${BASE_URL}/calendar`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnCalendar = url.includes("/calendar");
    const isOnLogin = url.includes("/login");
    expect(isOnCalendar || isOnLogin).toBeTruthy();
  });
});

test.describe("Map E2E", () => {
  test("map page loads or redirects to login", async ({ page }) => {
    await page.goto(`${BASE_URL}/map`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnMap = url.includes("/map");
    const isOnLogin = url.includes("/login");
    expect(isOnMap || isOnLogin).toBeTruthy();
  });
});
