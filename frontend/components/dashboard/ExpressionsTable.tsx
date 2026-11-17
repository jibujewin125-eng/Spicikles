'use client';
import { usePathname } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CloseDealButton } from "@/components/dashboard/CloseDealButton";
import { safeDateFormat } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { Eye, Users, MessageSquare } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface Expression {
  id: string;
  farmer_id: string;
  farmer_name?: string;
  trader_bid_id: string;
  /** The bid's public reference — the only reference a listing exposes. */
  bid_public_id?: string;
  commodity?: string;
  yield_qty_kg: number;
  price_per_kg?: number;
  status: string;
  created_at: string;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  pending: { label: "New", className: "bg-primary/10 text-primary" },
  viewed: { label: "Viewed", className: "bg-muted/50 text-muted-foreground" },
  contacted: { label: "Contacted", className: "bg-blue-500/10 text-blue-400" },
  accepted: { label: "Accepted", className: "bg-green-500/10 text-green-400" },
  rejected: { label: "Rejected", className: "bg-red-500/10 text-red-400" },
  declined: { label: "Declined", className: "bg-red-500/10 text-red-400" },
  transacted: { label: "Completed", className: "bg-brand-500/10 text-brand-text" },
};

export function ExpressionsTable({ loading }: { loading?: boolean }) {
  const router = useNavigationRouter();
  const pathname = usePathname();
  const locale = pathname.split("/")[1] || "en";
  const [expressions, setExpressions] = useState<Expression[]>([]);
  const [fetching, setFetching] = useState(true);

  const loadExpressions = useCallback(async () => {
    setFetching(true);
    try {
      const res = await fetch("/api/traders/bids/incoming", { credentials: "include" });
      const data: any = await res.json();
      const list = Array.isArray(data) ? data : data?.value || [];
      setExpressions(list);
    } catch (err) {
      console.error("[ExpressionsTable] Failed to load expressions:", err);
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    // The load is started on the next tick: the effect body itself must
    // not set state synchronously (react-hooks/set-state-in-effect).
    const t = window.setTimeout(() => {
      void loadExpressions();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadExpressions]);

  if (loading || fetching) {
    return (
      <Card className="p-5 border-border bg-card">
        <Skeleton className="h-5 w-40 mb-4" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-full" />
              <div className="flex-1">
                <Skeleton className="h-3.5 w-3/4 mb-1.5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (expressions.length === 0) {
    return (
      <Card className="p-5 border-border bg-card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            Farmer Expressions
          </h3>
        </div>
        <div className="text-center py-8 text-muted-foreground text-sm">
          No expressions yet. Create a bid to start receiving farmer interest.
        </div>
      </Card>
    );
  }

  return (
    <Card className="border-border bg-card overflow-hidden">
      <div className="p-5 pb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <Users className="w-4 h-4 text-primary" />
          Farmer Expressions
        </h3>
        <Badge variant="outline" className="text-xs border-primary/30 text-primary">
          {expressions.length} Total
        </Badge>
      </div>
      <div className="overflow-x-auto">
        {/* 4-column table: Quantity lives inside the farmer cell (it renders
            below the name), so it gets no separate — duplicated — column. */}
        <table className="w-full text-left border-collapse min-w-[520px]">
          <thead>
            <tr className="bg-muted/30 border-y border-border text-muted-foreground text-xs uppercase tracking-wider">
              <th className="px-3 sm:px-5 py-3 font-semibold">Farmer</th>
              <th className="px-3 sm:px-5 py-3 font-semibold">Status</th>
              <th className="px-3 sm:px-5 py-3 font-semibold">Date</th>
              <th className="px-3 sm:px-5 py-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {expressions.map((expr) => {
              const cfg = statusConfig[expr.status] || statusConfig.pending;
              return (
                <tr key={expr.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-3 sm:px-5 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                        {(expr.farmer_name || "F").charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground truncate">{expr.farmer_name || "Farmer"}</div>
                        <div className="text-xs text-muted-foreground">
                          {expr.yield_qty_kg ? `${expr.yield_qty_kg.toLocaleString()} kg` : "—"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 sm:px-5 py-3">
                    <StatusPill className={`font-bold ${cfg.className}`}>
                      {cfg.label}
                    </StatusPill>
                  </td>
                  <td className="px-3 sm:px-5 py-3 text-xs text-muted-foreground">
                    {safeDateFormat(expr.created_at)}
                  </td>
                  <td className="px-3 sm:px-5 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs px-3"
                        onClick={() => router.push(`/${locale}/messages/inbox/${expr.id}`)}
                      >
                        <MessageSquare className="w-3.5 h-3.5 mr-1" /> Chat
                      </Button>
                      {expr.bid_public_id &&
                        expr.status !== "transacted" &&
                        expr.status !== "declined" && (
                          <CloseDealButton
                            bidPublicId={expr.bid_public_id}
                            expressionId={expr.id}
                            farmerName={expr.farmer_name || "this farmer"}
                            onClosed={() => {
                              void loadExpressions();
                            }}
                          />
                        )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
