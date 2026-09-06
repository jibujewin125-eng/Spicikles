'use client';
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/emptystate";

export default function TransactionCalendar() {
  const t = useTranslations();
  const [dash, setDash] = useState<any>(null);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);

  useEffect(() => {
    fetch("/api/calendar/dashboard", { credentials: "include" }).then(r => r.json()).then(setDash).catch((err) => console.error("[TransactionCalendar] Failed to load dashboard:", err));
  }, []);

  const transactions = dash?.commodity_breakdown ?? [];

  const dotColor = (commodity: string) => {
    switch (commodity) {
      case "CARDAMOM": return "var(--cardamom)";
      case "PEPPER": return "var(--turmeric)";
      case "NUTMEG": return "var(--nutmeg)";
      default: return "var(--danger)";
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2">
        <Card className="p-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-foreground">Select Date</h3>
              <Badge variant="outline" className="text-xs">
                {transactions.length} transactions
              </Badge>
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl text-foreground focus:ring-2 focus:ring-primary/30 focus:outline-none"
            />
            {transactions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {transactions.slice(0, 12).map((tx: any, i: number) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-muted/30 text-muted-foreground"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: dotColor(tx.commodity) }} />
                    {tx.commodity}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-foreground">Breakdown</h3>
          <Badge variant="default">
            {transactions.length} items
          </Badge>
        </div>
        {transactions.length > 0 ? (
          <div className="space-y-2">
            {transactions.map((tx: any, i: number) => (
              <div key={i} className="flex items-center justify-between py-2.5 px-3 rounded-[var(--radius-lg)] hover:bg-[var(--bg-hover)] transition-colors">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: dotColor(tx.commodity) }} />
                  <span className="text-sm text-[var(--text-primary)] font-medium">{tx.commodity}</span>
                </div>
                <span className="text-sm text-[var(--text-secondary)]">₹{(tx.total || 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No transactions"
            description={t("calendar.noData")}
          />
        )}
      </Card>
    </div>
  );
}
