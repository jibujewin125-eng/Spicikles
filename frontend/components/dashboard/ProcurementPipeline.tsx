'use client';
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface PipelineStage {
  label: string;
  count: number;
  color: string;
}

const stages: PipelineStage[] = [
  { label: "Bid Created", count: 8, color: "bg-blue-500" },
  { label: "Expression", count: 5, color: "bg-amber-500" },
  { label: "Negotiation", count: 3, color: "bg-purple-500" },
  { label: "Deal Closed", count: 2, color: "bg-primary" },
  { label: "Delivered", count: 1, color: "bg-green-500" },
];

export function ProcurementPipeline({ loading }: { loading?: boolean }) {
  if (loading) {
    return (
    <Card className="p-5 border-border bg-card card-hover">
        <Skeleton className="h-5 w-40 mb-4" />
        <div className="flex items-end gap-2 h-24">
          {[1, 2, 3, 4, 5].map(i => (
            <Skeleton key={i} className="flex-1 h-full rounded-t-md" />
          ))}
        </div>
      </Card>
    );
  }

  const maxCount = Math.max(...stages.map(s => s.count));

  return (
    <Card className="p-5 border-border bg-card">
      <h3 className="text-sm font-bold text-foreground mb-4">Procurement Pipeline</h3>
      <div className="flex items-end gap-2 h-28 mb-3">
        {stages.map((stage, i) => {
          const height = maxCount > 0 ? (stage.count / maxCount) * 100 : 0;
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
        {stages.map((stage, i) => (
          <div key={i} className="flex-1 flex items-center gap-1">
            <div className={`w-2 h-2 rounded-full ${stage.color}`} />
            <span className="text-[11px] leading-tight text-muted-foreground truncate">{stage.label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
