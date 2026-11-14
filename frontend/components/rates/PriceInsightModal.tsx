"use client";

import { useEffect, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { Loader2, TrendingUp, TrendingDown, Minus, X } from "lucide-react";

interface HistoricalPoint {
  date: string;
  price_per_kg: number;
}

interface InsightData {
  overview: string | null;
  change_percent: number;
  trend: string;
  low: number;
  high: number;
  avg: number;
}

const LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

const COLORS: Record<string, string> = {
  cardamom: "#22c55e",
  black_pepper: "#94a3b8",
  nutmeg: "#d97706",
  turmeric: "#eab308",
};

interface Props {
  commodity: string;
  open: boolean;
  onClose: () => void;
}

export function PriceInsightModal({ commodity, open, onClose }: Props) {
  const [history, setHistory] = useState<HistoricalPoint[]>([]);
  const [insight, setInsight] = useState<InsightData | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(true);
  const [aiError, setAiError] = useState(false);
  const requestKey = `${open}:${commodity}`;
  const [lastRequestKey, setLastRequestKey] = useState(requestKey);

  if (requestKey !== lastRequestKey) {
    setLastRequestKey(requestKey);
    if (open && commodity) {
      setLoading(true);
      setAiLoading(true);
      setAiError(false);
    }
  }

  useEffect(() => {
    if (!open || !commodity) return;

    fetch(`/api/rates/historical/${commodity}?days=30`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        setHistory(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));

    fetch("/api/rates/ai-insight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ commodity }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setInsight(data);
        setAiLoading(false);
      })
      .catch(() => { setAiLoading(false); setAiError(true); });
  }, [open, commodity]);

  if (!open) return null;

  const label = LABELS[commodity] || commodity;
  const color = COLORS[commodity] || "#22c55e";

  const formatDate = (d: string) => {
    const date = new Date(d);
    return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  };

  const chartData = history.map((p) => ({
    date: formatDate(p.date),
    price: p.price_per_kg,
  }));

  const TrendIcon = insight?.trend === "up" ? TrendingUp : insight?.trend === "down" ? TrendingDown : Minus;
  const trendColor = insight?.trend === "up" ? "text-brand-text" : insight?.trend === "down" ? "text-red-500" : "text-muted-foreground";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between z-10">
          <div>
            <h2 className="text-lg font-bold text-foreground">{label}</h2>
            <p className="text-xs text-muted-foreground">30-day price history</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-all">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading ? (
            <div className="h-[250px] flex items-center justify-center">
              <Loader2 size={24} className="animate-spin text-muted-foreground" />
            </div>
          ) : history.length === 0 ? (
            <div className="h-[250px] flex items-center justify-center text-sm text-muted-foreground">
              No historical data available
            </div>
          ) : (
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    domain={["dataMin - 50", "dataMax + 50"]}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    tickFormatter={(v: number) => `₹${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [`₹${Number(value ?? 0).toFixed(2)}`, "Price"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="price"
                    stroke={color}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {insight && (
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-xl bg-muted/30 p-3 text-center min-w-0">
                <div className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Low</div>
                <div className="text-xs sm:text-sm font-bold text-foreground tabular-nums">₹{insight.low.toFixed(0)}</div>
              </div>
              <div className="rounded-xl bg-muted/30 p-3 text-center min-w-0">
                <div className="text-[10px] uppercase font-bold text-muted-foreground mb-1">Avg</div>
                <div className="text-xs sm:text-sm font-bold text-foreground tabular-nums">₹{insight.avg.toFixed(0)}</div>
              </div>
              <div className="rounded-xl bg-muted/30 p-3 text-center min-w-0">
                <div className="text-[10px] uppercase font-bold text-muted-foreground mb-1">High</div>
                <div className="text-xs sm:text-sm font-bold text-foreground tabular-nums">₹{insight.high.toFixed(0)}</div>
              </div>
            </div>
          )}

          {insight && (
            <div className="flex items-center gap-2">
              {/* bg-current/10 is not a valid Tailwind v3 utility (currentColor
                  cannot take an alpha modifier) — use token backgrounds that
                  match the trend text instead. */}
              <div className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold ${
                insight.trend === "up" ? "text-brand-text bg-success/10"
                : insight.trend === "down" ? "text-red-500 bg-red-500/10"
                : "text-muted-foreground bg-muted/40"
              }`}>
                <TrendIcon size={14} className={trendColor} />
                {Math.abs(insight.change_percent)}% {insight.trend}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-muted/20 border border-border p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp size={14} className="text-primary" />
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">AI Market Overview</span>
            </div>
            {aiLoading ? (
              <div className="space-y-2">
                <div className="h-3 w-full bg-muted/30 rounded animate-pulse" />
                <div className="h-3 w-5/6 bg-muted/30 rounded animate-pulse" />
                <div className="h-3 w-4/6 bg-muted/30 rounded animate-pulse" />
              </div>
            ) : aiError || !insight?.overview ? (
              <p className="text-sm text-muted-foreground">
                {insight
                  ? `${LABELS[commodity] || commodity} is trending ${insight.trend} ${Math.abs(insight.change_percent)}% over 30 days. Range: ₹${insight.low.toFixed(0)} – ₹${insight.high.toFixed(0)}.`
                  : "Sign in to view AI-powered market insights."}
              </p>
            ) : (
              <p className="text-sm text-foreground leading-relaxed">{insight.overview}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
