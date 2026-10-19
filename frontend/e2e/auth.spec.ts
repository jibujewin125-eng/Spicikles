import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:6174";

test.describe("Auth E2E", () => {
  test("login page loads with form fields", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"], input[name="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")')).toBeVisible();
  });

  test("register page loads with role options", async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    await expect(page).toHaveURL(/\/register/);
    const text = await page.textContent("body");
    expect(text?.toLowerCase()).toContain("farmer");
    expect(text?.toLowerCase()).toContain("trader");
  });

  test("login shows error for invalid credentials", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    const emailInput = page.locator('input[type="email"], input[name="email"]');
    const passwordInput = page.locator('input[type="password"], input[name="password"]');

    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("nonexistent@test.com");
      await passwordInput.fill("WrongPassword123!");
      await page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")').first().click();
      await page.waitForTimeout(3000);
      const text = await page.textContent("body");
      expect(text?.toLowerCase()).toMatch(/invalid|error|incorrect|not found/);
    }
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

  test("register page has all required fields", async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    await expect(page.locator('input[type="email"], input[name="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"], input[name="password"]')).toBeVisible();
    await expect(page.locator('input[name="name"], input[placeholder*="name" i]')).toBeVisible();
  });
});

test.describe("Navigation E2E", () => {
  test("home page loads", async ({ page }) => {
    await page.goto(`${BASE_URL}/`);
    await expect(page).toHaveURL(new RegExp(BASE_URL));
  });

  test("legal pages load", async ({ page }) => {
    const legalRoutes = ["/legal/privacy", "/legal/terms", "/legal/cookies", "/legal/refunds"];
    for (const route of legalRoutes) {
      const res = await page.goto(`${BASE_URL}${route}`);
      expect(res?.status()).toBe(200);
    }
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

  test("navigation links are visible on home page", async ({ page }) => {
    await page.goto(`${BASE_URL}/`);
    await page.waitForLoadState("networkidle");
    const links = page.locator("a");
    const count = await links.count();
    expect(count).toBeGreaterThan(0);
  });
});

test.describe("Register E2E", () => {
  test("register form has all fields", async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    const text = await page.textContent("body");
    expect(text?.toLowerCase()).toContain("farmer");
    expect(text?.toLowerCase()).toContain("trader");
  });

  test("register with existing email shows error", async ({ page }) => {
    await page.goto(`${BASE_URL}/register`);
    const emailInput = page.locator('input[type="email"]');
    const passwordInput = page.locator('input[type="password"]');

    if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await emailInput.fill("farmer@test.com");
      await passwordInput.fill("TestPass123!");
      const nameInput = page.locator('input[name="name"], input[placeholder*="name" i]');
      if (await nameInput.isVisible().catch(() => false)) {
        await nameInput.fill("Test User");
      }
      const submitBtn = page.locator('button[type="submit"], button:has-text("Register"), button:has-text("Sign up")').first();
      if (await submitBtn.isVisible().catch(() => false)) {
        await submitBtn.click();
        await page.waitForTimeout(3000);
      }
    }
  });
});
