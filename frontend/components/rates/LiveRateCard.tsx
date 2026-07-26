'use client';
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { PriceInsightModal } from "@/components/rates/PriceInsightModal";

interface Rate {
  id: string;
  commodity: string;
  price_per_kg: number;
  max_price_per_kg: number;
  unit: string;
  source: string;
  is_indicative: boolean;
  scraped_at: string;
}

const COMMODITIES = ["cardamom", "black_pepper", "nutmeg", "turmeric"];

const commodityMeta: Record<string, { label: string; indicator: string }> = {
  cardamom: { label: "Cardamom", indicator: "●" },
  black_pepper: { label: "Black Pepper", indicator: "●" },
  nutmeg: { label: "Nutmeg", indicator: "●" },
  turmeric: { label: "Turmeric", indicator: "●" },
};

export default function LiveRateCard() {
  const t = useTranslations();
  const [rates, setRates] = useState<Record<string, Rate>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [insightCommodity, setInsightCommodity] = useState<string | null>(null);

  useEffect(() => {
    const fetchRates = async () => {
      try {
        const res = await fetch("/api/rates/live", { credentials: "include" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const mapped: Record<string, Rate> = {};
        (data.rates || []).forEach((r: Rate) => { mapped[r.commodity] = r; });
        setRates(mapped);
        setError("");
      } catch (e: any) {
        setError(e.message || "Failed to load rates");
      } finally { setLoading(false); }
    };
    fetchRates();
    const interval = setInterval(fetchRates, 60000);
    return () => clearInterval(interval);
  }, []);

  if (loading) return (
    <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-6 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1,2,3,4].map(i=>(
          <div key={i} className="space-y-3 p-4">
            <div className="h-4 w-[40%] bg-muted/30 animate-pulse rounded" />
            <div className="h-8 w-[60%] bg-muted/30 animate-pulse rounded" />
            <div className="h-4 w-[30%] bg-muted/30 animate-pulse rounded" />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-6 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {COMMODITIES.map((sym) => {
          const r = rates[sym];
          const meta = commodityMeta[sym] || { label: sym, indicator: "●" };
          const hasBoth = r && r.max_price_per_kg && Math.abs(r.max_price_per_kg - r.price_per_kg) > 0.01;

          return (
            <div
              key={sym}
              onClick={() => setInsightCommodity(sym)}
              className="relative p-5 rounded-lg bg-[hsl(var(--card))] border border-[hsl(var(--border))] hover:border-[hsl(var(--primary))/0.3] transition-all group cursor-pointer"
            >
              {error && !r ? (
                <div className="flex flex-col items-center justify-center py-4 text-[hsl(var(--muted-foreground))] text-sm">
                  <AlertTriangle className="w-6 h-6 mb-2" />
                  <span>{t("rates.noData")}</span>
                </div>
              ) : !r ? (
                <div className="flex flex-col items-center justify-center py-4 text-[hsl(var(--muted-foreground))] text-sm">
                  <Clock className="w-6 h-6 mb-2" />
                  <span>{t("rates.loading")}</span>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary/60 inline-block flex-shrink-0" />
                      <span className="text-xs text-[hsl(var(--muted-foreground))] uppercase tracking-wider font-medium">{meta.label}</span>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      r.is_indicative ? 'bg-amber-500/10 text-amber-400' : 'bg-primary/10 text-primary'
                    }`}>
                      {!r.is_indicative && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                      {r.is_indicative ? "Indicative" : "Live"}
                    </span>
                  </div>

                  {hasBoth ? (
                    <div className="space-y-1.5 mb-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500">Best Deal</span>
                        <span className="text-2xl font-bold text-amber-500">₹{r.max_price_per_kg?.toFixed(0)}</span>
                        <span className="text-xs text-amber-500/70">/{r.unit || "kg"}</span>
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">Save Deal</span>
                        <span className="text-lg font-semibold text-emerald-500">₹{r.price_per_kg?.toFixed(0)}</span>
                        <span className="text-xs text-emerald-500/70">/{r.unit || "kg"}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-1.5 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500 mr-1">Best Deal</span>
                      <span className="text-2xl font-bold text-amber-500">₹{r.price_per_kg?.toFixed(0)}</span>
                      <span className="text-xs text-amber-500/70">/{r.unit || "kg"}</span>
                    </div>
                  )}

                  <div className="text-xs text-[hsl(var(--muted-foreground))] truncate mt-2" title={r.source}>
                    {r.source?.replace("https://", "").split("/")[0] || "Market"}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-4 pt-4 border-t border-[hsl(var(--border))] text-center">
        <span className="text-xs text-[hsl(var(--muted-foreground))]">
          {t("rates.source")} • Last updated: {rates[COMMODITIES[0]]?.scraped_at ? new Date(rates[COMMODITIES[0]].scraped_at).toLocaleTimeString() : "—"}
        </span>
      </div>
      <PriceInsightModal
        commodity={insightCommodity || ""}
        open={!!insightCommodity}
        onClose={() => setInsightCommodity(null)}
      />
    </div>
  );
}
