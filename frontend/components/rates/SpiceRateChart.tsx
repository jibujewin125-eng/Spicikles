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

// How much history the chart asks for. The rate history is collected once a
// day per commodity, so a fresh deployment starts with very little of it.
const WINDOW_DAYS = 30;

const LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

/* Legend labels shortened so the four series fit the chart width on phones.
   Clicks still map back to the full LABELS value. */
const SHORT_LABELS: Record<string, string> = {
  "Cardamom": "Cardamom",
  "Black Pepper": "Pepper",
  "Nutmeg": "Nutmeg",
  "Turmeric": "Turmeric",
};

const COLORS: Record<string, string> = {
  cardamom: "var(--cardamom)",
  black_pepper: "#e2e8f0",
  nutmeg: "#d97706",
  turmeric: "#eab308",
};

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload) return null;
  return (
    <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-3 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
      <p className="text-xs text-[hsl(var(--muted-foreground))] mb-2">{label}</p>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-[hsl(var(--muted-foreground))]">{p.name}:</span>
          <span className="text-[hsl(var(--foreground))] font-semibold">
            {typeof p.value === "number" ? `₹${p.value.toFixed(2)}` : "—"}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function SpiceRateChart() {
  const [data, setData] = useState<any[]>([]);
  const [recordedDays, setRecordedDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [insightCommodity, setInsightCommodity] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/rates/chart?days=${WINDOW_DAYS}`, { credentials: "include" })
      .then((res) => res.json())
      .then((json) => {
        const series: Record<string, { date: string; price_per_kg: number }[]> = json.series || {};
        // Key by ISO date (not the display label) so sorting stays correct
        // across year boundaries, then derive the label for display.
        const dateMap: Record<string, any> = {};
        COMMODITIES.forEach((c) => {
          (series[c] || []).forEach((point) => {
            const iso = point.date.slice(0, 10);
            if (!dateMap[iso]) dateMap[iso] = { date: iso, label: formatDate(point.date) };
            dateMap[iso][c] = point.price_per_kg;
          });
        });
        const chartData = Object.values(dateMap).sort(
          (a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        );
        setData(chartData);
        setRecordedDays(chartData.length);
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

  // A series with fewer than two points draws no line segments in recharts, so
  // it disappears entirely — several commodities share one chart, and one of
  // them can render as nothing. Markers are shown for exactly those series.
  const pointsPerSeries: Record<string, number> = {};
  COMMODITIES.forEach((c) => {
    pointsPerSeries[c] = data.reduce((count, row) => (row[c] != null ? count + 1 : count), 0);
  });

  // A few days in any window carry no price at all — auctions do not run every
  // day. Only say something when the window is genuinely thin, otherwise the
  // badge would advertise a gap that is simply the market being shut.
  const partialCoverage = recordedDays < WINDOW_DAYS * 0.6;

  return (
    <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-xl p-6 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)]">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-lg font-bold text-[hsl(var(--foreground))]">Spice Price Trends</h3>
        <Badge variant="default" dot>
          {partialCoverage ? `${recordedDays} of ${WINDOW_DAYS} days` : `Last ${WINDOW_DAYS} days`}
        </Badge>
      </div>
      <p className="text-xs text-[hsl(var(--muted-foreground))] mb-6">
        {partialCoverage
          ? `Historical prices per kg — ${recordedDays} of the last ${WINDOW_DAYS} days recorded`
          : "Historical prices per kg across all commodities"}
      </p>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          {/* On a narrow plot 30 daily labels crowd illegibly: show the ends
              first and let recharts thin the middle. */}
          <XAxis
            dataKey="label"
            interval="preserveStartEnd"
            minTickGap={24}
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={(v: number) => (v >= 10000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
            domain={[(dataMin: number) => Math.floor(dataMin * 0.95), (dataMax: number) => Math.ceil(dataMax * 1.05)]}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 12, color: "hsl(var(--muted-foreground))", cursor: "pointer" }}
            iconType="circle"
            iconSize={8}
            formatter={(value) => SHORT_LABELS[value] ?? value}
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
              dot={pointsPerSeries[c] < 2 ? { r: 4, fill: COLORS[c] } : false}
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
