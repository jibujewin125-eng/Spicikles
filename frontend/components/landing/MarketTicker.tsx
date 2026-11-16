"use client";

import { AlertTriangle } from "lucide-react";
import {
  COMMODITIES,
  COMMODITY_LABELS,
  formatMarketDate,
  todayInIst,
  useRates,
  type Rate,
} from "@/lib/rates";

/**
 * The market tape on the welcome screen.
 *
 * The prices are the application's own - the same `useRates()` hook the
 * dashboards read, so the tape and the dashboard can never quote
 * different numbers for the same commodity. Nothing here is a
 * demonstration price, and nothing is invented: a commodity whose
 * source could not be reached says so, and a commodity with no price at
 * all shows a dash rather than a zero.
 *
 * The scroll is a CSS marquee over a duplicated track, so the loop has
 * no seam and no JavaScript is involved in moving it.
 */

/**
 * How many times the tape repeats itself.
 *
 * The track is translated by exactly half its width, so it has to hold
 * an even number of copies for the loop to land on a copy boundary. Two
 * copies is not enough on its own: the four commodities make a strip
 * narrower than a wide screen, and the tape would show empty space
 * where it wrapped. Four copies make the strip wider than any display
 * it is likely to meet.
 */
const COPIES = 4;

function TickerItem({ rate }: { rate: Rate }) {
  const name = COMMODITY_LABELS[rate.commodity] || rate.commodity;
  const change = rate.changePercent;
  const isUp = (change ?? 0) >= 0;
  // A price with no auction date cannot be called "today's", but it is
  // also not evidence of a broken source.
  const publishedToday = rate.auctionDate === null || rate.auctionDate === todayInIst();
  const hasPrice = rate.price > 0;

  return (
    <span className="flex items-center gap-2 whitespace-nowrap text-xs font-medium text-muted-foreground">
      <strong className="font-semibold text-foreground">{name}</strong>
      <span className="font-medium">
        {hasPrice
          ? `₹${rate.price.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
          : "—"}
        <span className="text-[10px]">/kg</span>
      </span>
      {change !== null && (
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
            isUp ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
          }`}
        >
          {change === 0 ? "0.0%" : `${isUp ? "+" : "-"}${Math.abs(change).toFixed(1)}%`}
        </span>
      )}
      {rate.stale ? (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-destructive">
          <AlertTriangle className="h-3 w-3" /> Stale
        </span>
      ) : !publishedToday && rate.auctionDate ? (
        <span className="text-[10px]">{formatMarketDate(rate.auctionDate)}</span>
      ) : null}
    </span>
  );
}

/**
 * One pass of the tape.
 *
 * The copies after the first are marked aria-hidden so a screen reader
 * is not read the same list over and over.
 */
function TickerGroup({ rates, duplicate }: { rates: Rate[]; duplicate?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-5" aria-hidden={duplicate || undefined}>
      {rates.map((rate) => (
        <span key={rate.commodity} className="flex items-center gap-5">
          <TickerItem rate={rate} />
          <span className="text-border-strong select-none" aria-hidden="true">
            |
          </span>
        </span>
      ))}
    </div>
  );
}

export function MarketTicker({ className = "" }: { className?: string }) {
  const { rates, loading, error } = useRates();
  // The commodities in the platform's own order, so the tape never
  // rearranges itself between two readings of the same prices.
  const list = COMMODITIES.map((c) => rates[c]).filter(Boolean) as Rate[];

  // A failed read leaves the hook with placeholder entries, so the tape
  // says the prices are unavailable rather than scrolling a row of
  // zeroes that look like prices.
  if (error) {
    return (
      <div className={`border-y border-border bg-[hsl(var(--bg-surface))] ${className}`}>
        <p className="py-3 text-center text-xs text-muted-foreground">
          Market prices are unavailable right now.
        </p>
      </div>
    );
  }

  if (loading && list.length === 0) {
    return (
      <div className={`border-y border-border bg-[hsl(var(--bg-surface))] ${className}`}>
        <p className="py-3 text-center text-xs text-muted-foreground">
          Loading market prices…
        </p>
      </div>
    );
  }

  return (
    <div className={`border-y border-border bg-[hsl(var(--bg-surface))] ${className}`}>
      <div className="ticker-viewport" role="region" aria-label="Market prices">
        <div className="ticker-track py-3">
          {Array.from({ length: COPIES }, (_, copy) => (
            <TickerGroup key={copy} rates={list} duplicate={copy > 0} />
          ))}
        </div>
      </div>
    </div>
  );
}
