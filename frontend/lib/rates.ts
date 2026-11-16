"use client";

/**
 * Single source of truth for live spice rates.
 *
 * Every surface that shows a rate (dashboard cards, trader dashboard, the
 * rate chart, analytics market trends) reads from this hook so the headline
 * price, change percentage and staleness flag can never drift apart.
 */
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export interface Rate {
  commodity: string;
  price: number;
  maxPrice: number;
  previous: number | null;
  changePercent: number | null;
  auctionDate: string | null;
  stale: boolean;
  isIndicative: boolean;
  scrapedAt: string | null;
}

interface UseRatesReturn {
  rates: Record<string, Rate>;
  loading: boolean;
  error: string | null;
  retry: () => Promise<void>;
}

/**
 * The commodities the platform quotes, in the order it lists them.
 *
 * The order is fixed here rather than taken from the response, so a
 * surface that lists every commodity - the market tape - does not
 * rearrange itself when the API happens to answer in a different order.
 */
export const COMMODITIES = ["cardamom", "black_pepper", "nutmeg", "turmeric"];

/**
 * How a commodity is written when it is shown to a person.
 *
 * Every surface that names a commodity - the rate card, the market
 * ticker - reads the name from here, so the two can never disagree.
 */
export const COMMODITY_LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

/**
 * The Spices Board dates its rows in Indian Standard Time, so "published
 * today" is judged in IST rather than in the reader's own timezone.
 *
 * Without this, someone in a timezone behind IST sees a price the Board
 * published today marked as being from yesterday - and the same card
 * would disagree with itself depending on who is looking at it.
 */
const IST_OFFSET_MINUTES = 330;

export function todayInIst(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

/** "9 Nov" from the Board's "2026-11-09", with the year when it is not this one. */
export function formatMarketDate(value: string): string {
  const day = new Date(`${value}T00:00:00Z`);
  const thisYear = new Date().getUTCFullYear();
  return day.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: day.getUTCFullYear() === thisYear ? undefined : "numeric",
    timeZone: "UTC",
  });
}

function mapRate(r: any): Rate {
  return {
    commodity: r.commodity,
    price: r.price_per_kg ?? 0,
    maxPrice: r.max_price_per_kg ?? r.price_per_kg ?? 0,
    previous: r.previous_price_per_kg ?? null,
    changePercent: r.change_percent ?? null,
    auctionDate: r.auction_date ?? null,
    stale: Boolean(r.stale || r.is_indicative),
    isIndicative: Boolean(r.is_indicative),
    scrapedAt: r.scraped_at ?? null,
  };
}

export function useRates(): UseRatesReturn {
  const [rates, setRates] = useState<Record<string, Rate>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchRates() {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{ rates: any[]; last_updated: string | null }>("/rates/live");
      const mapped: Record<string, Rate> = {};
      (data.rates || []).forEach((r) => {
        mapped[r.commodity] = mapRate(r);
      });
      // Ensure every tracked commodity has an entry even if the API omits it.
      COMMODITIES.forEach((c) => {
        if (!mapped[c]) {
          mapped[c] = {
            commodity: c,
            price: 0,
            maxPrice: 0,
            previous: null,
            changePercent: null,
            auctionDate: null,
            stale: true,
            isIndicative: true,
            scrapedAt: null,
          };
        }
      });
      setRates(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rates.");
      // Mark every tracked commodity stale so surfaces show the fallback state.
      const fallback: Record<string, Rate> = {};
      COMMODITIES.forEach((c) => {
        fallback[c] = {
          commodity: c,
          price: 0,
          maxPrice: 0,
          previous: null,
          changePercent: null,
          auctionDate: null,
          stale: true,
          isIndicative: true,
          scrapedAt: null,
        };
      });
      setRates((prev) => ({ ...prev, ...fallback }));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    (async () => {
      await fetchRates();
      timer = setInterval(async () => {
        if (!cancelled) await fetchRates();
      }, 60000);
    })();
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, []);

  return { rates, loading, error, retry: fetchRates };
}

export { mapRate };
