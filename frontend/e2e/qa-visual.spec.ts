import { test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "qa-screenshots");
fs.mkdirSync(OUT, { recursive: true });

const BASE = "http://localhost:6174";
// One attempt only: the backend rate-limits login at 5 per email+IP per 5h
// (check_rate_limit("login:{email}:{ip}", 5, 18000)), so retries would burn
// the budget. Run with --retries=0.
const EMAIL = "qa.visual@test.com";
const PASSWORD = "QaVisual123!";

const AUTHED = [
  { name: "calculator", url: "/en/calculator", ready: "Profit Analyzer" },
  { name: "settings", url: "/en/settings", ready: "Settings" },
  { name: "profile", url: "/en/profile", ready: "Profile" },
  { name: "messages", url: "/en/messages/inbox", ready: "Messages" },
  { name: "dashboard", url: "/en/dashboard", ready: "Dashboard" },
];

/**
 * Wait for the page's own content, not merely for the Leaf loader to be
 * absent: the transition mounts asynchronously, so an early "loader absent"
 * probe passes before it ever appears and the screenshot catches the animation.
 */
async function ready(page: import("@playwright/test").Page, text: string) {
  await page
    .getByText(text, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 15000 })
    .catch(() => {});
  // Then confirm the overlay has finished too.
  for (let i = 0; i < 8; i++) {
    const present = await page
      .evaluate(() => !!document.querySelector('[data-slot="leaf-loader"]'))
      .catch(() => false);
    if (!present) break;
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(500);
}



test("authed visual QA, both themes", async ({ page }) => {
  test.setTimeout(600_000);

  // The backend rate-limits login to 5 per email+IP per 5h
  // (check_rate_limit("login:{email}:{ip}", 5, 18000)) and the limiter is
  // in-memory, so a re-run that hits the limit needs a backend restart.
  // Saved storage state does NOT work here: the app mirrors its tokens with
  // document.cookie, and restoring them leaves /auth/me unauthenticated, so
  // always sign in through the form.
  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(6000);

  const landed = new URL(page.url()).pathname;
  if (!/dashboard/.test(landed)) {
    const errors = await page
      .locator("body")
      .innerText()
      .then((t) => t.split("\n").filter((l) => /error|failed|too many|invalid/i.test(l)));
    throw new Error(`login failed (${landed}); page said: ${errors.join(" | ") || "nothing"}`);
  }
  console.log("signed in ->", landed);

  for (const theme of ["dark", "light"] as const) {
    // localStorage needs a real document; the reused-session path never
    // navigated away from about:blank.
    if (page.url() === "about:blank") {
      await page.goto(`${BASE}/en`, { waitUntil: "domcontentloaded" });
    }
    await page.evaluate((t) => localStorage.setItem("spicikles_theme", t), theme);

    for (const s of AUTHED) {
await page.goto(`${BASE}${s.url}`, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      await ready(page, s.ready);
      await page.screenshot({
        path: path.join(OUT, `${s.name}-${theme}.png`),
      });
    }

    // The native <select> popup is OS-rendered and cannot be captured, so
    // verify the fix where it actually lives: the computed option colours
    // and the declared color-scheme on this page's real stylesheet.
    await page.goto(`${BASE}/en/calculator`, { waitUntil: "domcontentloaded" });
    await ready(page, "Profit Analyzer");
    const probe = await page.evaluate(() => {
      const sel = document.createElement("select");
      sel.innerHTML = "<option>Cardamom</option>";
      document.body.appendChild(sel);
      const cs = getComputedStyle(sel.options[0]);
      const out = {
        scheme: getComputedStyle(document.documentElement).colorScheme,
        optionBg: cs.backgroundColor,
        optionColor: cs.color,
      };
      sel.remove();
      return out;
    });
    console.log(`[${theme}] option probe:`, JSON.stringify(probe));
    test.expect(probe.scheme).toBe(theme);
    // White-on-white is the reported bug: the popup background must not be
    // white while the text colour is near-white (dark theme), and vice versa.
    if (theme === "dark") {
      test.expect(probe.optionBg).not.toBe("rgb(255, 255, 255)");
    } else {
      test.expect(probe.optionBg).not.toBe("rgb(0, 0, 0)");
    }

    // Zoomed wordmark for the dot check.
    await page.goto(`${BASE}/en`, { waitUntil: "domcontentloaded" });
    await ready(page, "Bridge the gap");
    const wordmark = page.locator(".font-display").first();
    if (await wordmark.count()) {
      await wordmark.screenshot({ path: path.join(OUT, `wordmark-${theme}.png`) });
    }
  }
});
