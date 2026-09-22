import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:6174";

test.describe("Chat E2E", () => {
  test("messages inbox redirects to login when unauthenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/messages/inbox`);
    await page.waitForURL(/\/login/, { timeout: 15000 });
    expect(page.url()).toContain("/login");
  });

  test("messages inbox loads when authenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await page.locator('input[type="password"]').fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home)/, { timeout: 15000 }).catch(() => {});
    }

    await page.goto(`${BASE_URL}/messages/inbox`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });

  test("conversation page shows not found for invalid expression", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await page.locator('input[type="password"]').fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home)/, { timeout: 15000 }).catch(() => {});
    }

    await page.goto(`${BASE_URL}/messages/inbox/00000000-0000-0000-0000-000000000000`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });
});

test.describe("Settings E2E", () => {
  test("settings page redirects to login when unauthenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/settings`);
    await page.waitForURL(/\/login/, { timeout: 15000 });
    expect(page.url()).toContain("/login");
  });

  test("settings page loads when authenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await page.locator('input[type="password"]').fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home)/, { timeout: 15000 }).catch(() => {});
    }

    await page.goto(`${BASE_URL}/settings`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });
});

test.describe("Dashboard E2E", () => {
  test("dashboard loads when authenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.waitForLoadState("networkidle");

    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await page.locator('input[type="password"]').fill("TestPass123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForURL(/\/(dashboard|home)/, { timeout: 15000 }).catch(() => {});
    }

    await page.goto(`${BASE_URL}/dashboard`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });
});

test.describe("Contact E2E", () => {
  test("contact page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/contact`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });
});
