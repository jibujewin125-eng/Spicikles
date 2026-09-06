import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:6174";

test.describe("Auth E2E", () => {
  test("login page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await expect(page).toHaveURL(/\/login/);
  });

  test("register page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    await expect(page).toHaveURL(/\/register/);
  });

  test("unauthenticated user redirected from settings", async ({ page }) => {
    await page.goto(`${BASE_URL}/settings`);
    await page.waitForURL(/\/login/, { timeout: 15000 });
    expect(page.url()).toContain("/login");
  });

  test("unauthenticated user redirected from dashboard", async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard`);
    await page.waitForURL(/\/login/, { timeout: 15000 });
    expect(page.url()).toContain("/login");
  });

  test("login form has email and password fields", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"], input[name="password"]')).toBeVisible();
  });

  test("register page shows role options", async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    const text = await page.textContent("body");
    expect(text?.toLowerCase()).toContain("farmer");
    expect(text?.toLowerCase()).toContain("trader");
  });
});

test.describe("Navigation E2E", () => {
  test("home page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/`);
    await expect(page).toHaveURL(new RegExp(BASE_URL));
  });

  test("legal privacy page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/legal/privacy`);
    await expect(page).toHaveURL(/\/legal\/privacy/);
  });

  test("legal terms page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/legal/terms`);
    await expect(page).toHaveURL(/\/legal\/terms/);
  });

  test("legal cookies page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/legal/cookies`);
    await expect(page).toHaveURL(/\/legal\/cookies/);
  });

  test("legal refund page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/legal/refund`);
    await expect(page).toHaveURL(/\/legal\/refund/);
  });

  test("protected pages redirect to login", async ({ page }) => {
    const protectedRoutes = ["/settings", "/calculator", "/map", "/calendar", "/analytics"];
    for (const route of protectedRoutes) {
      await page.goto(`${BASE_URL}${route}`);
      await page.waitForURL(/\/login/, { timeout: 10000 });
      expect(page.url()).toContain("/login");
    }
  });

  test("public pages do not redirect", async ({ page }) => {
    const publicRoutes = ["/", "/legal/privacy", "/legal/terms"];
    for (const route of publicRoutes) {
      const res = await page.goto(`${BASE_URL}${route}`);
      expect(res?.status()).toBe(200);
    }
  });
});
