'use client';
import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";
import { safeDateFormat } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

interface Expression {
  id: string;
  trader_name?: string;
  store_name?: string;
  farmer_name?: string;
  farmer_email?: string;
  commodity: string;
  bid_price_per_kg: number;
  yield_qty_kg: number;
  status: string;
  created_at: string;
}

interface ExpressionHistoryProps {
  expressions: Expression[];
  role: string;
}

const commodityLabels: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

const statusColors: Record<string, string> = {
  pending: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  contacted: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  transacted: "bg-brand-500/10 text-brand-text border-brand-500/20",
  declined: "bg-destructive/10 text-destructive border-destructive/20",
};

export function ExpressionHistory({ expressions, role }: ExpressionHistoryProps) {
  if (expressions.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
            {role === "farmer" ? "Traders I Expressed Interest In" : "Farmers Who Expressed Interest"}
          </h2>
          <div className="text-center py-8">
            <Clock className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No expressions yet</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
          {role === "farmer" ? "Traders I Expressed Interest In" : "Farmers Who Expressed Interest"}
        </h2>
        <div className="space-y-3">
          {expressions.map((expr, index) => (
            <div
              key={expr.id}
              className="group p-3 rounded-xl bg-muted/30 border border-border/50 transition-all duration-200 ease-out hover:bg-muted/50 hover:border-border/80"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-sm font-medium text-foreground min-w-0 truncate">
                  {role === "farmer"
                    ? expr.store_name || expr.trader_name || "Unknown Trader"
                    : expr.farmer_name || expr.farmer_email || "Unknown Farmer"}
                </div>
                <Badge
                  variant="outline"
                  className={`shrink-0 text-[10px] capitalize border ${statusColors[expr.status] || ""}`}
                >
                  {expr.status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span className="min-w-0">{commodityLabels[expr.commodity] || expr.commodity} · {expr.yield_qty_kg} kg · ₹{expr.bid_price_per_kg.toLocaleString()}/kg</span>
                <span className="shrink-0">{safeDateFormat(expr.created_at, "en-IN", { month: "short", day: "numeric" })}</span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
