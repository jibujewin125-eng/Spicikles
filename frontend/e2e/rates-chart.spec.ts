import { expect, test } from "@playwright/test";

const BASE = "http://localhost:6174";

const COMMODITIES = ["cardamom", "black_pepper", "nutmeg", "turmeric"] as const;

/**
 * The throwaway account this spec registers, and its removal.
 *
 * The suite registers against whatever backend the local frontend points
 * at, and that is not always a disposable one - so the account is deleted
 * again through the product's own account-deletion flow, which scrubs the
 * personal data and retires the row. Without this, every run leaves
 * another account behind.
 */
let throwaway: { email: string; password: string } | null = null;

test.afterEach(async ({ page }) => {
  if (!throwaway) return;
  const account = throwaway;
  throwaway = null;
  try {
    await page.request.post(`${BASE}/api/settings/account/delete`, {
      data: { password: account.password, confirmation: "DELETE" },
    });
  } catch {
    // A failure to clean up must not fail the test that passed.
  }
});

/**
 * Regression test for the reported rate chart defects.
 *
 * 1. A commodity whose series held fewer than two points rendered as nothing
 *    at all: recharts draws no line segment for a single point, and the old
 *    code only enabled markers when the *whole* dataset was sparse. Black
 *    pepper and turmeric disappeared from the chart while their data was
 *    frozen.
 * 2. The window said "14 Days" regardless of what the backend returned, so the
 *    badge disagreed with the data.
 *
 * The expected series are read from the API rather than hard-coded, so this
 * asserts "everything that has data is drawn" instead of pinning today's row
 * counts.
 */
test("every commodity with history is drawn on the rate chart", async ({ page }, testInfo) => {
  test.setTimeout(180_000);

  // The backend rate-limits login per email+IP, so register a throwaway farmer
  // and sign in through the form once. Run with --retries=0. The account is
  // removed again in the afterEach hook above.
  const email = `chart_${Date.now()}_${process.pid}@test.com`;
  const password = "ChartPass123!";
  throwaway = { email, password };
  const reg = await page.request.post(`${BASE}/api/auth/register`, {
    data: { email, password, confirm_password: password, role: "farmer", name: "Chart QA" },
  });
  expect(reg.ok(), `register failed: ${reg.status()} ${await reg.text()}`).toBeTruthy();

  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 30_000 });

  await page.goto(`${BASE}/en/dashboard`, { waitUntil: "domcontentloaded" });
  await page.emulateMedia({ colorScheme: "dark" });

  const heading = page.getByText("Spice Price Trends").first();
  await expect(heading).toBeVisible({ timeout: 30_000 });

  const wrapper = page.locator(".recharts-wrapper").first();
  await expect(wrapper).toBeVisible({ timeout: 30_000 });
  // Let recharts finish its mount animation before measuring anything.
  await page.waitForTimeout(1500);

  const series = await page.evaluate(async () => {
    const res = await fetch("/api/rates/chart?days=30", { credentials: "include" });
    const json = await res.json();
    return json.series ?? {};
  });

  const withData = COMMODITIES.filter((c) => (series[c] ?? []).length > 0);
  const withSegments = COMMODITIES.filter((c) => (series[c] ?? []).length >= 2);
  expect(withData.length, `no commodity has history: ${JSON.stringify(series)}`).toBeGreaterThan(0);

  // Legend lists every commodity the chart draws.
  for (const commodity of withData) {
    const label = commodity.replace("_", " ").replace(/\b\w/g, (m) => m.toUpperCase());
    await expect(page.locator(".recharts-legend-wrapper").getByText(label, { exact: true })).toBeVisible();
  }

  const drawn = await page.evaluate(() => {
    const drawable = Array.from(document.querySelectorAll("path.recharts-line-curve"))
      // A path with only a move command is not a visible trend.
      .filter((p) => /[LC]/.test(p.getAttribute("d") ?? ""));
    const dots = Array.from(document.querySelectorAll("circle.recharts-dot")).filter((c) => {
      const box = (c as SVGCircleElement).getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
    return { drawable: drawable.length, dots: dots.length };
  });

  console.log("series with data:", withData.join(", "));
  console.log("series with >=2 points:", withSegments.join(", "));
  console.log("drawn line paths:", drawn.drawable, "drawn dots:", drawn.dots);

  // One path per series that has at least two points — this is the assertion
  // that would have failed for black pepper and turmeric before the fix.
  expect(drawn.drawable).toBe(withSegments.length);

  // A series with exactly one point must still be visible as a marker.
  const singlePoint = withData.filter((c) => (series[c] ?? []).length === 1);
  if (singlePoint.length > 0) {
    expect(drawn.dots).toBeGreaterThanOrEqual(singlePoint.length);
  }

  // The badge must state the window actually requested.
  await expect(page.getByText(/(Last 30 days|of 30 days)/).first()).toBeVisible();

  const chartBox = await wrapper.boundingBox();
  expect(chartBox?.height ?? 0).toBeGreaterThan(150);

  await wrapper.screenshot({ path: testInfo.outputPath("spice-rate-chart.png") });
});
