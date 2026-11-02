"use client";

import { TrendingUp, TrendingDown, AlertTriangle, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/StatusPill";
import { cn } from "@/lib/utils";
import { type Rate } from "@/lib/rates";

interface RateCardProps {
  rate: Rate;
  label?: string;
  showMax?: boolean;
  onClick?: () => void;
}

const COMMODITY_LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

export function RateCard({ rate, label, showMax = true, onClick }: RateCardProps) {
  const name = label || COMMODITY_LABELS[rate.commodity] || rate.commodity;
  const hasMax = showMax && rate.maxPrice && Math.abs(rate.maxPrice - rate.price) > 0.01;
  const change = rate.changePercent ?? 0;
  const isUp = change >= 0;

  return (
    <Card className="p-4 relative overflow-hidden border-border bg-card cursor-pointer" onClick={onClick}>
      <div className="flex items-start justify-between mb-2">
        <span className="text-xs font-semibold text-muted-foreground">{name}</span>
        {rate.stale ? (
          <Badge variant="destructive" className="text-xs">
            <AlertTriangle className="w-3 h-3 mr-1" /> Stale
          </Badge>
        ) : (
          <Badge variant="outline" className="flex items-center gap-1 text-xs border-primary/30 text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Live
          </Badge>
        )}
      </div>
      <div className="space-y-0.5">
        {hasMax ? (
          <div className="space-y-0.5">
            <div className="flex items-baseline gap-1">
              <span className="text-[10px] font-bold text-amber-500">Auction high</span>
              <span className="text-lg font-extrabold text-amber-500">₹{rate.maxPrice.toFixed(0)}</span>
              <span className="text-[10px] text-amber-500/70">/kg</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[10px] font-bold text-brand-text">Average</span>
              <span className="text-sm font-semibold text-brand-text">₹{rate.price.toFixed(0)}</span>
              <span className="text-[10px] text-brand-text/70">/kg</span>
            </div>
          </div>
        ) : (
          <div className="flex items-baseline gap-1">
            <span className="text-[10px] font-bold text-amber-500">Price</span>
            <span className="text-lg font-extrabold text-amber-500">₹{rate.price.toFixed(0)}</span>
            <span className="text-[10px] text-amber-500/70">/kg</span>
          </div>
        )}
        <div className="flex items-center gap-1">
          {change !== null ? (
            <>
              <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${isUp ? "text-green-400" : "text-red-400"}`}>
                {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {Math.abs(change).toFixed(1)}%
              </span>
              <span className="text-[10px] text-muted-foreground">vs previous auction day</span>
            </>
          ) : (
            <span className="text-[10px] text-muted-foreground">Change —</span>
          )}
        </div>
      </div>
      {rate.stale && (
        <CardContent className="pt-2">
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground/70">
            <Clock className="w-3 h-3" />
            <span>Indicative — source recovering, verify before trading</span>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
