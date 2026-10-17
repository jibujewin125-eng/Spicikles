import { test, expect } from "@playwright/test";

/**
 * Switching accounts must work on the first attempt.
 *
 * The failure this covers: sign out, sign in as a different account, and the app
 * keeps showing the previous one until you try again. Three things combined to
 * cause it —
 *
 *  1. the login screen called the endpoint directly, so `useAuth()` never
 *     learned who signed in and `AdminGuard` bounced the redirect back to /login;
 *  2. a 401 arriving after sign-out still went through `/auth/refresh`, which
 *     hands back the session the user just discarded;
 *  3. a session-expired redirect fired for anyone, so signing out dropped the
 *     user onto the login screen rather than the page they were sent to.
 *
 * Both sign-ins below are driven from the login screen without a full page
 * reload, so a regression in client-side session state fails the test.
 */

const ACCOUNT_A = { email: "admin@ispice.in", password: "admin123" };
const ACCOUNT_B = { email: "admin@spicikles.com", password: "AdminPass2026!" };

/** Who the browser's current cookies actually belong to, per the backend. */
async function whoami(page: import("@playwright/test").Page) {
  return page.evaluate(async () => {
    const r = await fetch("/api/auth/me", { credentials: "include" });
    if (!r.ok) return { status: r.status as number, email: null as string | null };
    const j = await r.json();
    return { status: 200, email: j.email as string | null };
  });
}

async function signIn(page: import("@playwright/test").Page, account: { email: string; password: string }) {
  await expect(page.locator("#login-email")).toBeVisible();
  await page.fill("#login-email", account.email);
  await page.fill("#login-password", account.password);
  await page.click('form button[type="submit"]');
}

test("signing in as a different account takes effect on the first attempt", async ({ page }) => {
  /** Every /auth/refresh seen, so we can prove none follows the sign-out. */
  const refreshes: number[] = [];
  let mark = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/auth/refresh") refreshes.push(mark);
  });

  // --- sign in as A ------------------------------------------------------
  await page.goto("/en/login", { waitUntil: "domcontentloaded" });

  // A sentinel on `window` proves the rest of this test runs without a page
  // reload, so it is really exercising client-side session state.
  await page.evaluate(() => {
    (window as unknown as { __noReload?: boolean }).__noReload = true;
  });

  await signIn(page, ACCOUNT_A);

  // The whole point: the redirect must survive client-side. Previously
  // AdminGuard had no user to authorise and replaced it with /login.
  await page.waitForURL(/\/admin$/, { timeout: 25000 });
  expect((await whoami(page)).email).toBe(ACCOUNT_A.email);

  // --- sign out ----------------------------------------------------------
  mark = 1;
  await page.click('[aria-label="Open account menu"]');
  await page.click("text=Sign Out");

  await expect
    .poll(async () => (await whoami(page)).status, { timeout: 20000 })
    .toBe(401);
  await expect(page).not.toHaveURL(/\/admin$/);

  // Nothing may refresh the session the user just ended.
  expect(refreshes.filter((m) => m === 1)).toHaveLength(0);

  // --- sign in as B, from the same loaded page ---------------------------
  await expect(page.locator("#login-email")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);

  await signIn(page, ACCOUNT_B);

  await page.waitForURL(/\/admin$/, { timeout: 25000 });

  const final = await whoami(page);
  expect(final.email).toBe(ACCOUNT_B.email);
  expect(final.email).not.toBe(ACCOUNT_A.email);

  // The console's own idea of who is signed in must agree with the cookies —
  // reading it from the account menu, which renders straight from useAuth().
  await page.click('[aria-label="Open account menu"]');
  await expect(page.getByText(ACCOUNT_B.email)).toBeVisible();
  await expect(page.getByText(ACCOUNT_A.email)).toHaveCount(0);

  // And the sign-out is still not followed by a refresh, even after a second
  // sign-in has cleared the latch.
  expect(refreshes.filter((m) => m === 1)).toHaveLength(0);
});
