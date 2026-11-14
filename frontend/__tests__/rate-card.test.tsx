import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { RateCard } from "@/components/rates/RateCard";
import type { Rate } from "@/lib/rates";

/**
 * The rate card has three states, and they mean three different things.
 *
 * The one that was wrong is the third: a commodity whose publisher
 * quotes on some days and not others was shown as "Stale - source
 * recovering", which told a trader that the source was failing when it
 * was not. The price's own market date is what says how old it is.
 */

/** Today, in the Spices Board's own timezone - the card's rule. */
function todayInIst(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

function makeRate(overrides: Partial<Rate> = {}): Rate {
  return {
    commodity: "nutmeg",
    price: 615,
    maxPrice: 615,
    previous: 615,
    changePercent: 0,
    auctionDate: todayInIst(),
    stale: false,
    isIndicative: false,
    scrapedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("RateCard", () => {
  it("shows Live when the source published the price today", () => {
    render(<RateCard rate={makeRate()} />);
    expect(screen.getByText("Live")).toBeTruthy();
  });

  it("shows the market date when the source's newest price is from another day", () => {
    render(<RateCard rate={makeRate({ auctionDate: "2020-01-15" })} />);
    expect(screen.getByText(/As of/)).toBeTruthy();
    expect(screen.getByText(/15 Jan 2020/)).toBeTruthy();
    expect(screen.queryByText("Live")).toBeNull();
    expect(screen.queryByText("Stale")).toBeNull();
  });

  it("shows Stale only when the platform could not reach the source", () => {
    render(<RateCard rate={makeRate({ stale: true, isIndicative: true })} />);
    expect(screen.getByText("Stale")).toBeTruthy();
    expect(screen.getByText(/source recovering/)).toBeTruthy();
  });

  it("does not call a healthy source stale, whatever the price's age", () => {
    // The Board's last nutmeg price was five days old when this was
    // written. The source was fine; it had simply not published since.
    render(<RateCard rate={makeRate({ auctionDate: "2026-11-09" })} />);
    expect(screen.queryByText("Stale")).toBeNull();
    expect(screen.getByText(/As of/)).toBeTruthy();
  });
});
