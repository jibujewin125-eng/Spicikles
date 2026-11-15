import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

/**
 * Regression test for the "revenue never loads" bug.
 *
 * The analytics page loads two payloads: the overview (revenue) and the
 * sales summary. It awaited both with `Promise.allSettled` and then set
 * `loading` to false — but it only set `failed` when BOTH requests had
 * been rejected.
 *
 * So when ONE request failed and the other succeeded:
 *
 *   - `loading` became false,
 *   - `failed` stayed false,
 *   - the failed request's data stayed undefined,
 *
 * and the render condition `loading || !overview` was still true, so the
 * skeleton stayed on screen for ever. The user saw a spinner that never
 * ended and no revenue figures.
 *
 * Each request is now tracked on its own, so a partial failure renders the
 * section that did load and reports the one that did not.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const OVERVIEW = {
  total_revenue: 125000,
  total_revenue_formatted: "₹1,25,000",
  change_percent: 0,
  stats: [{ label: "This Month", value: "₹1,25,000", change: "—", up: true }],
  commodity_breakdown: [
    { name: "Cardamom", revenue: "₹1,25,000", share: 100, color: "#16a34a" },
  ],
  market_trends: [],
  monthly_revenue: [{ month: "Month 11", value: 125000 }],
  earnings_spark: [125000],
  price_trend: [674.16],
};

const SALES = { this_month: "₹1,25,000", last_month: "₹0", best_month: "—" };

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Install a fetch that fails one endpoint and succeeds the other. */
function installFetch(failUrl: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request) => {
      const u = typeof url === "string" ? url : url.toString();
      if (failUrl && u.includes(failUrl)) {
        return json({ detail: "boom" }, 500);
      }
      if (u.includes("/analytics/overview")) return json(OVERVIEW);
      if (u.includes("/analytics/sales")) return json(SALES);
      return json({});
    })
  );
}

async function renderAnalytics() {
  const { default: AnalyticsPage } = await import(
    "@/app/[locale]/analytics/page"
  );
  return render(<AnalyticsPage />);
}

describe("analytics page loading state", () => {
  it("shows the revenue figures when both requests succeed", async () => {
    installFetch(null);
    await renderAnalytics();

    await waitFor(() => {
      expect(screen.getAllByText("₹1,25,000").length).toBeGreaterThan(0);
    });
  });

  it("does not spin for ever when the sales request fails", async () => {
    // The bug: the overview loaded but the page kept its skeleton because
    // `failed` was only set when BOTH requests failed.
    installFetch("/analytics/sales");
    await renderAnalytics();

    // The revenue figures must appear — the request that succeeded is
    // enough to render the section.
    await waitFor(() => {
      expect(screen.getAllByText("₹1,25,000").length).toBeGreaterThan(0);
    });

    // And the skeleton must be gone.
    expect(screen.queryByText("Couldn't load analytics")).not.toBeInTheDocument();
  });

  it("does not spin for ever when the overview request fails", async () => {
    installFetch("/analytics/overview");
    await renderAnalytics();

    // A failed overview is reported rather than hidden behind a spinner.
    await waitFor(() => {
      expect(screen.getByText("Couldn't load analytics")).toBeInTheDocument();
    });
  });
});
