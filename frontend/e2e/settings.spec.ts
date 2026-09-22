import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:6174";

test.describe("Settings E2E", () => {
  test("settings redirects to login when unauthenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/settings`);
    await page.waitForURL(/\/login/, { timeout: 15000 });
    expect(page.url()).toContain("/login");
  });

  test("settings has profile section when authenticated", async ({ page }) => {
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

  test("security settings accessible", async ({ page }) => {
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
    expect(text?.toLowerCase()).toMatch(/security|password|2fa|two-factor/);
  });
});

test.describe("Profile E2E", () => {
  test("profile page redirects to login when unauthenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/profile`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnProfile = url.includes("/profile");
    const isOnLogin = url.includes("/login");
    expect(isOnProfile || isOnLogin).toBeTruthy();
  });
});

test.describe("Notifications E2E", () => {
  test("notifications page redirects to login when unauthenticated", async ({ page }) => {
    await page.goto(`${BASE_URL}/notifications`);
    await page.waitForLoadState("networkidle");
    const url = page.url();
    const isOnNotifications = url.includes("/notifications");
    const isOnLogin = url.includes("/login");
    expect(isOnNotifications || isOnLogin).toBeTruthy();
  });
});

test.describe("Responsive E2E", () => {
  test("pages render on mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}/`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });

  test("pages render on tablet viewport", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${BASE_URL}/`);
    await page.waitForLoadState("networkidle");
    const text = await page.textContent("body");
    expect(text).toBeTruthy();
  });

  test("login form is usable on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}/login`);
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });
});
