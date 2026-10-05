'use client';
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Package, ArrowRight, Plus } from "lucide-react";

interface ProcurementPipelineProps {
  stats?: { total_bids: number; total_expressions: number; conversion_rate: number; total_volume_kg: number; active_bids: number; accepted_count: number } | null;
  loading?: boolean;
}

export function ProcurementPipeline({ stats, loading }: ProcurementPipelineProps) {
  const locale = useLocale();
  if (loading) {
    return (
      <Card className="p-5 border-border bg-card">
        <Skeleton className="h-5 w-40 mb-6" />
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-full rounded-md" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (!stats || (stats.total_bids === 0 && stats.total_expressions === 0 && stats.total_volume_kg === 0)) {
    return (
      <Card className="p-8 border-border bg-card">
        <div className="flex flex-col items-center text-center gap-3 py-4">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <Package className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground mb-1">No procurement activity yet</h3>
            <p className="text-xs text-muted-foreground max-w-sm">
              Create your first bid to start receiving expressions from farmers.
            </p>
          </div>
          <Link
            href={`/${locale}/bids`}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:opacity-80 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" /> Create a bid
          </Link>
        </div>
      </Card>
    );
  }

  const accepted = stats.accepted_count ?? Math.round((stats.total_expressions * stats.conversion_rate) / 100);
  const maxWidth = Math.max(stats.total_bids, stats.total_expressions, accepted, 1);
  const expressionsPerBid = stats.total_bids > 0 ? (stats.total_expressions / stats.total_bids).toFixed(1) : "0";
  const volumeT = ((stats.total_volume_kg ?? 0) / 1000).toFixed(1);

  const stages = [
    { label: "Bids", value: stats.total_bids, width: (stats.total_bids / maxWidth) * 100, gradient: "from-blue-500 to-blue-400" },
    { label: "Expressions", value: stats.total_expressions, width: (stats.total_expressions / maxWidth) * 100, gradient: "from-amber-500 to-amber-400" },
    { label: "Accepted", value: accepted, width: (accepted / maxWidth) * 100, gradient: "from-green-500 to-green-400" },
  ];

  return (
    <Card className="p-5 border-border bg-card">
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-sm font-bold text-foreground">Pipeline Overview</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{volumeT}t volume</span>
      </div>

      <div className="space-y-3">
        {stages.map((stage, i) => (
          <div key={i} className="flex items-center gap-3 stagger-fade-in" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="w-20 text-xs font-bold text-foreground tabular-nums">{stage.label}</span>
            <div className="flex-1 h-6 bg-muted/40 rounded-md overflow-hidden group relative">
              <div
                className={`h-full bg-gradient-to-r ${stage.gradient} rounded-md transition-all duration-700 ${stage.value === 0 ? "opacity-0" : ""}`}
                style={{ width: `${Math.max(stage.width, stage.value > 0 ? 6 : 0)}%` }}
              />
              <div className="absolute inset-0 flex items-center px-2.5 pointer-events-none">
                <span className="text-[11px] font-bold text-foreground tabular-nums drop-shadow-sm">{stage.value}</span>
              </div>
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors rounded-md" />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-5 pt-4 border-t border-border">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ArrowRight className="w-3.5 h-3.5 text-amber-500" />
          <span><span className="font-bold text-foreground tabular-nums">{expressionsPerBid}×</span> expressions per bid</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ArrowRight className="w-3.5 h-3.5 text-green-500" />
          <span><span className="font-bold text-foreground tabular-nums">{stats.conversion_rate}%</span> acceptance</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground ml-auto">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          <span><span className="font-bold text-foreground tabular-nums">{stats.active_bids}</span> active bids</span>
        </div>
      </div>
    </Card>
  );
}
