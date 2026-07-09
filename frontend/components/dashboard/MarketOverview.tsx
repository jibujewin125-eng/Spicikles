'use client';
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface Rate {
  commodity: string;
  price_per_kg: number;
  is_indicative: boolean;
  scraped_at: string;
}

const commodityMeta: Record<string, { name: string; change: number }> = {
  cardamom: { name: "Cardamom", change: 1.2 },
  black_pepper: { name: "Black Pepper", change: -0.5 },
  nutmeg: { name: "Nutmeg", change: 0.3 },
  turmeric: { name: "Turmeric", change: -0.8 },
};

export function MarketOverview({ loading }: { loading?: boolean }) {
  const [rates, setRates] = useState<Record<string, Rate>>({});

  useEffect(() => {
    fetch("/api/rates/live", { credentials: "include" })
      .then(r => r.json())
      .then(data => {
        const mapped: Record<string, Rate> = {};
        (data.rates || []).forEach((r: Rate) => { mapped[r.commodity] = r; });
        setRates(mapped);
      })
      .catch(() => {});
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
    <Card className="p-5 border-border bg-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-foreground">Market Prices</h3>
        <Badge variant="outline" className="flex items-center gap-1 text-xs border-primary/30 text-primary">
          <span className="w-1.5 h-1.5 rounded-full bg-primary live-pulse" /> Live
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {commodities.map((sym) => {
          const r = rates[sym];
          const meta = commodityMeta[sym] || { name: sym, change: 0 };
          const price = r?.price_per_kg;
          const isUp = meta.change >= 0;

          return (
            <div key={sym} className="p-4 rounded-xl border border-border bg-muted/10 hover:bg-muted/20 transition-colors">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground truncate">{meta.name}</span>
                <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${
                  isUp ? "text-green-400" : "text-red-400"
                }`}>
                  {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {Math.abs(meta.change)}%
                </span>
              </div>
              <div className="text-lg font-extrabold text-foreground">
                {price ? `₹${price.toFixed(0)}` : <Skeleton className="h-6 w-16 inline-block" />}
              </div>
              <div className="text-xs text-muted-foreground">/ kg</div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
