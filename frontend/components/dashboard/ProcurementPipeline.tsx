'use client';
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface PipelineStage {
  label: string;
  count: number;
  color: string;
}

interface ProcurementPipelineProps {
  stats?: { total_bids: number; total_expressions: number; conversion_rate: number } | null;
  loading?: boolean;
}

export function ProcurementPipeline({ stats, loading }: ProcurementPipelineProps) {
  if (loading || !stats) {
    return (
      <Card className="p-5 border-border bg-card">
        <Skeleton className="h-5 w-40 mb-4" />
        <div className="flex items-end gap-2 h-24">
          {[1, 2, 3].map(i => (
            <Skeleton key={i} className="flex-1 h-full rounded-t-md" />
          ))}
        </div>
      </Card>
    );
  }

  const pipelineStages: PipelineStage[] = [
    { label: "Bids", count: stats.total_bids, color: "bg-blue-500" },
    { label: "Expressions", count: stats.total_expressions, color: "bg-amber-500" },
    { label: "Conversion", count: stats.conversion_rate, color: "bg-green-500" },
  ];

  const maxCount = Math.max(...pipelineStages.map(s => s.count), 1);

  return (
    <Card className="p-5 border-border bg-card">
      <h3 className="text-sm font-bold text-foreground mb-4">Pipeline Overview</h3>
      <div className="flex items-end gap-2 h-28 mb-3">
        {pipelineStages.map((stage, i) => {
          const height = (stage.count / maxCount) * 100;
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <span className="text-xs font-bold text-foreground tabular-nums">{stage.count}</span>
              <div
                className={`w-full rounded-t-md ${stage.color} transition-all duration-500`}
                style={{ height: `${Math.max(height, 8)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-2">
        {pipelineStages.map((stage, i) => (
          <div key={i} className="flex-1 flex items-center gap-1">
            <div className={`w-2 h-2 rounded-full ${stage.color}`} />
            <span className="text-xs text-muted-foreground">{stage.label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
