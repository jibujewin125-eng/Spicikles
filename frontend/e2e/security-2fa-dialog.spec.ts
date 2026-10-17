import { test, expect, type Locator, type Page } from "@playwright/test";

/**
 * Dialogs must never be clipped by the viewport.
 *
 * The failure this covers: turning on 2FA opened a setup dialog that stacked a
 * "how it works" box, a 160px QR code, the manual secret, two backup codes and
 * a code input — roughly 800px of content. `DialogContent` had no max-height
 * and no overflow, so on a laptop screen (657px of usable viewport height after
 * browser chrome) the dialog was centred, overflowed both edges, and the footer
 * holding "Enable 2FA" sat below the fold with no way to scroll to it.
 *
 * Fixes under test:
 *   1. `DialogContent` clamps itself to the viewport and scrolls;
 *   2. the 2FA dialog pins its header and footer and scrolls only the body, so
 *      the primary action is always on screen;
 *   3. the footer's "no backup codes" button is its own row — it used to carry
 *      `w-full mt-2`, which is a mobile-intent class that is not reset at `sm:`,
 *      so in the desktop row layout it claimed 100% width and overflowed.
 *
 * Also checks two other dialogs built on the same primitive (the admin command
 * palette and the deactivate/delete confirmations) since the clamp lives there.
 *
 * NOTE: this signs in once. The backend rate-limits logins per email+IP, so a
 * full e2e run consumes a few of those attempts.
 */

const ACCOUNT = { email: "admin@spicikles.com", password: "AdminPass2026!" };
const SHOTS = "C:/Users/USER/AppData/Local/Temp/opencode/2fa-shots";

const VIEWPORTS = [
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1280x720", width: 1280, height: 720 },
  { name: "1024x600-short", width: 1024, height: 600 },
];

/** The entry animation applies a -48% translate; measuring mid-flight is meaningless. */
async function settle(dialog: Locator) {
  await dialog.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
}

/** Nothing may extend past the viewport, and nothing may spill out sideways. */
async function checkWithinViewport(dialog: Locator, vp: { name: string; width: number; height: number }) {
  const box = (await dialog.boundingBox())!;
  expect(box.y, `${vp.name}: dialog top cut off`).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, `${vp.name}: dialog bottom cut off`).toBeLessThanOrEqual(vp.height + 1);
  expect(box.x, `${vp.name}: dialog left edge cut off`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${vp.name}: dialog right edge cut off`).toBeLessThanOrEqual(vp.width + 1);

  // Padding/borders are inside the border box, so the content must already fit:
  // a scrollable inner region is what should absorb any overflow, not this box.
  const overflow = await dialog.evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(overflow, `${vp.name}: dialog overflows instead of scrolling internally`).toBeLessThanOrEqual(1);

  return box;
}

async function signIn(page: Page) {
  await expect(page.locator("#login-email")).toBeVisible({ timeout: 20000 });
  await page.fill("#login-email", ACCOUNT.email);
  await page.fill("#login-password", ACCOUNT.password);
  await page.click('form button[type="submit"]');
  await page.waitForURL(/\/admin$/, { timeout: 30000 });
}

test("dialogs fit the viewport and keep their actions on screen", async ({ page }) => {
  test.setTimeout(180000);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 1366, height: 768 });

  await page.goto("/en/login", { waitUntil: "domcontentloaded" });
  await signIn(page);

  // --- the shared primitive, via the admin command palette -----------------
  // AdminGuard resolves after the URL changes, so wait for the console chrome
  // (and therefore the palette's hotkey listener) before opening it.
  const paletteTrigger = page.getByRole("button", { name: /Search or jump to/ });
  await expect(paletteTrigger).toBeVisible({ timeout: 30000 });
  await paletteTrigger.click();
  const palette = page.locator('[role="dialog"]');
  await expect(palette).toBeVisible({ timeout: 15000 });
  await settle(palette);
  await checkWithinViewport(palette, VIEWPORTS[1]);
  await page.screenshot({ path: `${SHOTS}/command-palette.png` });
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);

  // --- the 2FA setup dialog ------------------------------------------------
  await page.goto("/en/settings", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Security", exact: true }).click();
  await expect(page.getByText("Two-Factor Authentication")).toBeVisible({ timeout: 20000 });

  const twfaSwitch = page.locator('[role="switch"]');
  await expect(twfaSwitch).toHaveCount(1);

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });

    if (await page.locator('[role="dialog"]').count()) {
      await page.keyboard.press("Escape");
      await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    }

    await twfaSwitch.click();

    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible({ timeout: 20000 });
    await expect(page.getByPlaceholder("000000").first()).toBeVisible();
    await settle(dialog);

    const box = await checkWithinViewport(dialog, vp);

    // --- the reported bug: the primary action must be on screen ------------
    const enable = page.getByRole("button", { name: "Enable 2FA" });
    await expect(enable).toBeVisible();
    const btn = (await enable.boundingBox())!;
    expect(btn.y, `${vp.name}: Enable 2FA above the fold`).toBeGreaterThanOrEqual(0);
    expect(btn.y + btn.height, `${vp.name}: Enable 2FA not on screen`)
      .toBeLessThanOrEqual(vp.height + 1);
    expect(btn.x + btn.width, `${vp.name}: Enable 2FA within the dialog`)
      .toBeLessThanOrEqual(box.x + box.width + 1);

    await page.screenshot({ path: `${SHOTS}/${vp.name}-verify.png` });

    // --- "forgot code?" step: this row used to overflow horizontally -------
    await page.getByRole("button", { name: "Forgot code?" }).click();
    await expect(page.getByRole("button", { name: "Use Backup Code" })).toBeVisible();
    await settle(dialog);

    const forgotBox = await checkWithinViewport(dialog, vp);
    const buttons = dialog.locator("button");
    for (let i = 0; i < (await buttons.count()); i++) {
      const b = await buttons.nth(i).boundingBox();
      if (!b) continue;
      expect(b.x, `${vp.name}: a button spills out the left of the dialog`)
        .toBeGreaterThanOrEqual(forgotBox.x - 1);
      expect(b.x + b.width, `${vp.name}: a button spills out the right of the dialog`)
        .toBeLessThanOrEqual(forgotBox.x + forgotBox.width + 1);
      expect(b.y + b.height, `${vp.name}: a button is off screen`)
        .toBeLessThanOrEqual(vp.height + 1);
    }

    await page.screenshot({ path: `${SHOTS}/${vp.name}-forgot.png` });

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  }

  // --- other dialogs on the same primitive --------------------------------
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.getByRole("button", { name: "Delete Preferences", exact: true }).click();
  await page.getByRole("button", { name: "Delete Account", exact: true }).click();
  const danger = page.locator('[role="dialog"]');
  await expect(danger).toBeVisible({ timeout: 15000 });
  await settle(danger);
  await checkWithinViewport(danger, VIEWPORTS[3]);
  await page.screenshot({ path: `${SHOTS}/danger-delete.png` });
  await page.keyboard.press("Escape");
});
