'use client';
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PriceInsightModal } from "@/components/rates/PriceInsightModal";
import { useRates } from "@/lib/rates";
import { RateCard } from "@/components/rates/RateCard";

const COMMODITIES = ["cardamom", "black_pepper", "nutmeg", "turmeric"];

const COMMODITY_LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

export function MarketOverview({ loading }: { loading?: boolean }) {
  const { rates, loading: ratesLoading, error } = useRates();
  const [insightCommodity, setInsightCommodity] = useState<string | null>(null);

  if (loading || ratesLoading) {
    return (
      <Card className="p-5 border-border bg-card">
        <div className="flex items-center justify-between mb-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-16" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map(i => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      </Card>
    );
  }

  const allFailed = error && Object.values(rates).every((r) => r.stale && !r.price);

  return (
    <>
      <Card className="p-5 border-border bg-card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-foreground">Market Prices</h3>
          <Badge variant="outline" className="flex items-center gap-1 text-xs border-primary/30 text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Live
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {COMMODITIES.map((sym) => {
            const rate = rates[sym];
            return (
              <RateCard
                key={sym}
                rate={rate}
                label={COMMODITY_LABELS[sym] || sym}
                onClick={() => setInsightCommodity(sym)}
              />
            );
          })}
        </div>
        {allFailed && (
          <div className="mt-3 p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-xs text-destructive">
            Unable to reach the price source right now. Showing last-known indicative rates — verify before trading.
          </div>
        )}
      </Card>
      <PriceInsightModal
        commodity={insightCommodity || ""}
        open={!!insightCommodity}
        onClose={() => setInsightCommodity(null)}
      />
    </>
  );
}
