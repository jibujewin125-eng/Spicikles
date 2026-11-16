import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

/**
 * The market tape has to be honest about the prices it shows.
 *
 * The tape is the first thing a visitor sees, and it is made of the
 * application's own rates - so the one thing it must never do is show a
 * number that is not a price, or show a price as though it were live
 * when the source could not be reached.
 */

const mocks = vi.hoisted(() => ({ useRates: vi.fn() }));

vi.mock("@/lib/rates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rates")>();
  return { ...actual, useRates: mocks.useRates };
});

import { MarketTicker } from "@/components/landing/MarketTicker";
import { todayInIst, type Rate } from "@/lib/rates";

function makeRate(overrides: Partial<Rate> = {}): Rate {
  return {
    commodity: "cardamom",
    price: 3018,
    maxPrice: 3018,
    previous: 2900,
    changePercent: 4.6,
    auctionDate: todayInIst(),
    stale: false,
    isIndicative: false,
    scrapedAt: new Date().toISOString(),
    ...overrides,
  };
}

function mockRates(over: Record<string, unknown> = {}) {
  mocks.useRates.mockReturnValue({
    rates: { cardamom: makeRate() },
    loading: false,
    error: null,
    retry: vi.fn(),
    ...over,
  });
}

describe("MarketTicker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRates();
  });

  it("shows the commodity, its price and the movement", () => {
    render(<MarketTicker />);

    expect(screen.getAllByText("Cardamom").length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹3,018").length).toBeGreaterThan(0);
    expect(screen.getAllByText("/kg").length).toBeGreaterThan(0);
    // The movement carries its sign, the way a market tape does.
    expect(screen.getAllByText("+4.6%").length).toBeGreaterThan(0);
  });

  it("repeats the tape so the loop has no seam", () => {
    const { container } = render(<MarketTicker />);

    // The track holds the items more than once: the copies are what make
    // the scroll wrap without a gap, and four of them make the strip
    // wider than a wide display. The count has to be even, because the
    // track is moved by exactly half its width.
    const track = container.querySelector(".ticker-track");
    const copies = track?.children.length ?? 0;
    expect(copies).toBeGreaterThanOrEqual(4);
    expect(copies % 2).toBe(0);
    expect(screen.getAllByText("Cardamom")).toHaveLength(copies);
    // The copies after the first are hidden from assistive technology,
    // so the list is not read over and over.
    expect(track?.children[0].getAttribute("aria-hidden")).toBeNull();
    for (let i = 1; i < copies; i++) {
      expect(track?.children[i].getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("never presents a stale price as live", () => {
    mockRates({
      rates: {
        cardamom: makeRate({ stale: true, isIndicative: true, changePercent: null }),
      },
    });
    render(<MarketTicker />);

    expect(screen.getAllByText("Stale").length).toBeGreaterThan(0);
    // The price is still shown - it is the last known one - but it is
    // marked, and no change is invented for it.
    expect(screen.getAllByText("₹3,018").length).toBeGreaterThan(0);
    expect(screen.queryByText(/4\.6%/)).toBeNull();
  });

  it("shows the market date when the source published on another day", () => {
    mockRates({ rates: { cardamom: makeRate({ auctionDate: "2020-01-15" }) } });
    render(<MarketTicker />);

    expect(screen.getAllByText("15 Jan 2020").length).toBeGreaterThan(0);
    expect(screen.queryByText("Stale")).toBeNull();
  });

  it("shows a dash rather than a price it does not have", () => {
    mockRates({ rates: { cardamom: makeRate({ price: 0, stale: true }) } });
    render(<MarketTicker />);

    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(screen.queryByText("₹0")).toBeNull();
  });

  it("says the prices are unavailable when the read failed", () => {
    mockRates({ error: "Backend offline", rates: {} });
    render(<MarketTicker />);

    expect(screen.getByText(/unavailable/i)).toBeTruthy();
    expect(screen.queryByText("Cardamom")).toBeNull();
  });

  it("says it is loading before the first prices arrive", () => {
    mockRates({ loading: true, rates: {} });
    render(<MarketTicker />);

    expect(screen.getByText(/loading market prices/i)).toBeTruthy();
  });
});
