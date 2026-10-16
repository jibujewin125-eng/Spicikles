'use client';
import { Badge } from "@/components/ui/badge";
import { BadgeCheck, Clock } from "lucide-react";
import { safeDateFormat } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

interface Transaction {
  id: string;
  commodity: string;
  qty_kg?: number;
  price_per_kg: number;
  total_revenue?: number;
  bid_price_per_kg?: number;
  trader_name?: string;
  sale_date?: string;
  active_until?: string;
  expression_count?: number;
  created_at: string;
}

interface TransactionHistoryProps {
  transactions: Transaction[];
  role: string;
}

const commodityLabels: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

export function TransactionHistory({ transactions, role }: TransactionHistoryProps) {
  if (transactions.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
            {role === "farmer" ? "Transaction History" : "My Bids"}
          </h2>
          <div className="text-center py-8">
            <Clock className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No records yet</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
          {role === "farmer" ? "Transaction History" : "My Bids"}
        </h2>
        <div className="space-y-3">
          {transactions.map((txn, index) => (
            <div
              key={txn.id}
              className="group flex items-center justify-between p-3 rounded-xl bg-muted/30 border border-border/50 transition-all duration-200 ease-out hover:bg-muted/50 hover:border-border/80"
              style={{
                animationDelay: `${index * 50}ms`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-105">
                  <BadgeCheck className="w-5 h-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">
                    {commodityLabels[txn.commodity] || txn.commodity}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {role === "farmer"
                      ? `${txn.qty_kg} kg at ₹${txn.price_per_kg.toLocaleString()}/kg`
                      : `₹${(txn.bid_price_per_kg ?? 0).toLocaleString()}/kg`}
                    {role === "farmer" && txn.trader_name && ` · ${txn.trader_name}`}
                    {role === "trader" && txn.expression_count !== undefined && ` · ${txn.expression_count} expressions`}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 ml-3">
                {role === "farmer" && txn.total_revenue !== undefined && (
                  <div className="text-sm font-semibold text-foreground">
                    ₹{txn.total_revenue.toLocaleString()}
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  {role === "farmer"
                    ? txn.sale_date
                    : safeDateFormat(txn.active_until, "en-IN", { month: "short", day: "numeric" })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
