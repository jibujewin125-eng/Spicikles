'use client';

import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PriceInsightModal } from "@/components/rates/PriceInsightModal";

const COMMODITIES = ["cardamom", "black_pepper", "nutmeg", "turmeric"];

const LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

const COLORS: Record<string, string> = {
  cardamom: "var(--cardamom)",
  black_pepper: "#e2e8f0",
  nutmeg: "#d97706",
  turmeric: "#eab308",
};

export default function SpiceRateChart() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [insightCommodity, setInsightCommodity] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/rates/chart", { credentials: "include" })
      .then((res) => res.json())
      .then((json) => {
        const series: Record<string, { date: string; price_per_kg: number }[]> = json.series || {};
        const dateMap: Record<string, any> = {};
        COMMODITIES.forEach((c) => {
          (series[c] || []).forEach((point) => {
            const key = formatDate(point.date);
            if (!dateMap[key]) dateMap[key] = { date: key };
            dateMap[key][c] = point.price_per_kg;
          });
        });
        const chartData = Object.values(dateMap).sort(
          (a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        );
        setData(chartData);
      })
      .catch((err) => console.error("[SpiceRateChart] Failed to load chart data:", err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-6 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
        <div className="h-6 w-[40%] bg-muted/30 animate-pulse rounded mb-1" />
        <div className="h-4 w-[25%] bg-muted/30 animate-pulse rounded mb-6" />
        <div className="h-[300px] w-full bg-muted/30 animate-pulse rounded" />
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-6 text-center text-[hsl(var(--muted-foreground))] shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
        <p className="text-sm">No historical data available yet.</p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload) return null;
    return (
      <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-3 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-2">{label}</p>
        {payload.map((p: any, i: number) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="text-[hsl(var(--muted-foreground))]">{p.name}:</span>
            <span className="text-[hsl(var(--foreground))] font-semibold">₹{p.value?.toFixed(2)}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-6 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-lg font-bold text-[hsl(var(--foreground))]">Spice Price Trends</h3>
        <Badge variant="default" dot>14 Days</Badge>
      </div>
      <p className="text-xs text-[hsl(var(--muted-foreground))] mb-6">Historical prices per kg across all commodities</p>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => `₹${v}`}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 12, color: "hsl(var(--muted-foreground))", cursor: "pointer" }}
            iconType="circle"
            iconSize={8}
            onClick={(e: any) => {
              const key = COMMODITIES.find((c) => LABELS[c] === e.value);
              if (key) setInsightCommodity(key);
            }}
          />
          {COMMODITIES.map((c) => (
            <Line
              key={c}
              type="monotone"
              dataKey={c}
              name={LABELS[c]}
              stroke={COLORS[c]}
              strokeWidth={2}
              dot={false}
              connectNulls
              activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <PriceInsightModal
        commodity={insightCommodity || ""}
        open={!!insightCommodity}
        onClose={() => setInsightCommodity(null)}
      />
    </div>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
