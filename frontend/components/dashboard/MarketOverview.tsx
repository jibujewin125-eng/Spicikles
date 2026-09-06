'use client';
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PriceInsightModal } from "@/components/rates/PriceInsightModal";

interface Rate {
  commodity: string;
  price_per_kg: number;
  max_price_per_kg: number;
  is_indicative: boolean;
  scraped_at: string;
}

const commodityMeta: Record<string, { name: string }> = {
  cardamom: { name: "Cardamom" },
  black_pepper: { name: "Black Pepper" },
  nutmeg: { name: "Nutmeg" },
  turmeric: { name: "Turmeric" },
};

export function MarketOverview({ loading }: { loading?: boolean }) {
  const [rates, setRates] = useState<Record<string, Rate>>({});
  const [insightCommodity, setInsightCommodity] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/rates/live", { credentials: "include" })
      .then(r => r.json())
      .then(data => {
        const mapped: Record<string, Rate> = {};
        (data.rates || []).forEach((r: Rate) => { mapped[r.commodity] = r; });
        setRates(mapped);
      })
      .catch((err) => console.error("[MarketOverview] Failed to load rates:", err));
  }, []);

  if (loading) {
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

  const commodities = ["cardamom", "black_pepper", "nutmeg", "turmeric"];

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
          {commodities.map((sym) => {
            const r = rates[sym];
            const meta = commodityMeta[sym] || { name: sym };
            const hasBoth = r && r.max_price_per_kg && Math.abs(r.max_price_per_kg - r.price_per_kg) > 0.01;

            return (
              <div
                key={sym}
                onClick={() => setInsightCommodity(sym)}
                className="p-4 rounded-xl border border-border bg-muted/10 cursor-pointer hover:bg-muted/20 transition-colors"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted-foreground truncate">{meta.name}</span>
                </div>
                {hasBoth ? (
                  <div className="space-y-0.5">
                    <div className="flex items-baseline gap-1">
                      <span className="text-xs font-bold text-amber-500">Best</span>
                      <span className="text-lg font-extrabold text-amber-500">₹{r.max_price_per_kg?.toFixed(0)}</span>
                      <span className="text-xs text-amber-500/70">/kg</span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-xs font-bold text-emerald-500">Save</span>
                      <span className="text-sm font-semibold text-emerald-500">₹{r.price_per_kg?.toFixed(0)}</span>
                      <span className="text-xs text-emerald-500/70">/kg</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-baseline gap-1">
                    <span className="text-xs font-bold text-amber-500">Best</span>
                    <span className="text-lg font-extrabold text-amber-500">
                      {r ? `₹${r.price_per_kg?.toFixed(0)}` : <Skeleton className="h-6 w-16 inline-block align-middle" />}
                    </span>
                    <span className="text-xs text-amber-500/70">/kg</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      <PriceInsightModal
        commodity={insightCommodity || ""}
        open={!!insightCommodity}
        onClose={() => setInsightCommodity(null)}
      />
    </>
  );
}
