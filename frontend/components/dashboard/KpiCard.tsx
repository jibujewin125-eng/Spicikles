'use client';
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: string | number;
  change?: number;
  icon: React.ReactNode;
  loading?: boolean;
  color?: string;
}

export function KpiCard({ label, value, change, icon, loading, color }: KpiCardProps) {
  if (loading) {
    return (
    <Card className="p-5 border-border bg-card card-hover">
        <div className="flex items-center justify-between mb-3">
          <Skeleton className="w-10 h-10 rounded-xl" />
          <Skeleton className="h-8 w-16" />
        </div>
        <Skeleton className="h-4 w-24" />
      </Card>
    );
  }

  return (
    <Card className="p-5 border-border bg-card">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color || "bg-primary/10"}`}>
          {icon}
        </div>
        <span className="text-2xl font-bold text-foreground tabular-nums" style={{ fontVariantNumeric: "tabular-nums" }}>{value}</span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {change !== undefined && (
          <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${
            change > 0 ? "text-green-400" : change < 0 ? "text-red-400" : "text-muted-foreground"
          }`}>
            {change > 0 ? <TrendingUp className="w-3 h-3" /> : change < 0 ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
            {Math.abs(change)}%
          </span>
        )}
      </div>
    </Card>
  );
}
