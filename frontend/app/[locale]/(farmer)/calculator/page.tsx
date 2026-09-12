"use client";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { api } from "@/lib/api";
import {
  analyzeProfitability,
  validateProfitInput,
  formatINR,
  formatYieldPercent,
  formatRatio,
  spiceLabel,
  SPICE_OPTIONS,
  ADVANCED_COST_KEYS,
  type ProfitAnalysisInput,
  type AnalysisResult,
  type AdvancedCosts,
  type Assessment,
  type ValidationIssue,
} from "@/lib/profitAnalysis";
import {
  Card, CardContent, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Calculator, ChevronDown, ChevronUp, TrendingUp, TrendingDown,
  Target, DollarSign, AlertCircle, RefreshCw, Download, Trash2,
  ArrowRight, ArrowDown, Scale, BarChart3, Lightbulb, History, X,
} from "lucide-react";

// ── Assessment visual helpers ──────────────────────────────────────────────

const ASSESSMENT_COLORS: Record<Assessment, { bg: string; text: string; border: string; icon: string }> = {
  JACKPOT:    { bg: "bg-emerald-500/15", text: "text-emerald-400", border: "border-emerald-500/30", icon: "★" },
  EXCELLENT:  { bg: "bg-green-500/15",  text: "text-green-400",  border: "border-green-500/30",  icon: "▲" },
  GOOD:       { bg: "bg-blue-500/15",   text: "text-blue-400",   border: "border-blue-500/30",   icon: "●" },
  AVERAGE:    { bg: "bg-yellow-500/15", text: "text-yellow-400", border: "border-yellow-500/30", icon: "━" },
  BAD:        { bg: "bg-orange-500/15", text: "text-orange-400", border: "border-orange-500/30", icon: "▼" },
  WORST_DEAL: { bg: "bg-red-500/15",    text: "text-red-400",    border: "border-red-500/30",    icon: "✕" },
  INVALID:    { bg: "bg-muted/50",      text: "text-muted-foreground", border: "border-border",    icon: "?" },
};

function AssessmentPill({ assessment }: { assessment: Assessment }) {
  const c = ASSESSMENT_COLORS[assessment];
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${c.bg} ${c.text} ${c.border} border`}>
      <span>{c.icon}</span>
      {assessment === "WORST_DEAL" ? "Worst Deal" : assessment}
    </span>
  );
}

// ── SVG Gauge Component ────────────────────────────────────────────────────

function Gauge({
  value,
  label,
  sublabel,
  zones,
  size = 200,
}: {
  value: number;
  label: string;
  sublabel: string;
  zones: { threshold: number; color: string }[];
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2 + 10;
  const r = size / 2 - 20;
  const startAngle = -210;
  const endAngle = 30;
  const totalAngle = endAngle - startAngle;

  const clamped = Math.max(0, Math.min(100, value));
  const needleAngle = startAngle + (clamped / 100) * totalAngle;
  const needleRad = (needleAngle * Math.PI) / 180;
  const nx = cx + (r - 8) * Math.cos(needleRad);
  const ny = cy + (r - 8) * Math.sin(needleRad);

  const arcPath = (startDeg: number, endDeg: number, radius: number) => {
    const s = (startDeg * Math.PI) / 180;
    const e = (endDeg * Math.PI) / 180;
    const x1 = cx + radius * Math.cos(s);
    const y1 = cy + radius * Math.sin(s);
    const x2 = cx + radius * Math.cos(e);
    const y2 = cy + radius * Math.sin(e);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2}`;
  };

  // Build zone arcs
  const zoneArcs: { path: string; color: string }[] = [];
  let prev = 0;
  for (const z of zones) {
    const start = (prev / 100) * totalAngle + startAngle;
    const end = (z.threshold / 100) * totalAngle + startAngle;
    if (end > start) {
      zoneArcs.push({ path: arcPath(start, end, r), color: z.color });
    }
    prev = z.threshold;
  }

  const assessmentColor =
    clamped >= 80 ? "#22c55e" :
    clamped >= 60 ? "#3b82f6" :
    clamped >= 40 ? "#eab308" :
    clamped >= 20 ? "#f97316" : "#ef4444";

  return (
    <svg viewBox={`0 0 ${size} ${size + 20}`} className="w-full max-w-[220px]">
      {/* Background arc */}
      <path
        d={arcPath(startAngle, endAngle, r)}
        fill="none"
        stroke="var(--bg-elevated)"
        strokeWidth="14"
        strokeLinecap="round"
      />
      {/* Zone arcs */}
      {zoneArcs.map((z, i) => (
        <path key={i} d={z.path} fill="none" stroke={z.color} strokeWidth="14" strokeLinecap="butt" opacity={0.4} />
      ))}
      {/* Needle */}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={assessmentColor} strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" fill={assessmentColor} />
      <circle cx={cx} cy={cy} r="3" fill="var(--bg-canvas)" />
      {/* Center text */}
      <text x={cx} y={cy + 32} textAnchor="middle" className="fill-foreground" fontSize="22" fontWeight="800" fontFamily="var(--font-mono)">
        {label}
      </text>
      <text x={cx} y={cy + 48} textAnchor="middle" className="fill-muted-foreground" fontSize="9" fontWeight="600" letterSpacing="0.1em">
        {sublabel}
      </text>
    </svg>
  );
}

// ── Spectrum Component ──────────────────────────────────────────────────────

function YieldSpectrum({
  yieldPercent,
  expectedMin,
  expectedMax,
}: {
  yieldPercent: number;
  expectedMin: number | null;
  expectedMax: number | null;
}) {
  const segments = [
    { label: "WORST", end: 30, color: "#ef4444" },
    { label: "BAD", end: 45, color: "#f97316" },
    { label: "AVG", end: 60, color: "#eab308" },
    { label: "GOOD", end: 75, color: "#3b82f6" },
    { label: "EXCL", end: 90, color: "#22c55e" },
    { label: "JACKPOT", end: 100, color: "#10b981" },
  ];
  const clamped = Math.max(0, Math.min(100, yieldPercent));

  return (
    <div className="space-y-2">
      <div className="relative h-3 rounded-full overflow-hidden bg-muted/30">
        {segments.map((s, i) => {
          const prevEnd = i === 0 ? 0 : segments[i - 1].end;
          const width = s.end - prevEnd;
          return (
            <div
              key={s.label}
              className="absolute top-0 h-full opacity-30"
              style={{ left: `${prevEnd}%`, width: `${width}%`, backgroundColor: s.color }}
            />
          );
        })}
        {/* Marker */}
        <div
          className="absolute top-0 h-full w-1 rounded-full bg-white shadow-lg shadow-white/50 transition-all duration-700"
          style={{ left: `${clamped}%` }}
        />
      </div>
      <div className="flex justify-between text-[9px] font-bold text-muted-foreground uppercase tracking-wider">
        {segments.map((s) => (
          <span key={s.label}>{s.label}</span>
        ))}
      </div>
      {expectedMin !== null && expectedMax !== null && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Expected: {expectedMin}% – {expectedMax}%</span>
          <span className="text-foreground font-semibold">You: {yieldPercent.toFixed(1)}%</span>
        </div>
      )}
    </div>
  );
}

// ── Bar Chart Component ────────────────────────────────────────────────────

function BarComparison({
  items,
}: {
  items: { label: string; value: number; color: string }[];
}) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const width = Math.max(2, (Math.abs(item.value) / max) * 100);
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground font-semibold">{item.label}</span>
              <span className="text-foreground font-bold font-[var(--font-mono)]">{formatINR(item.value)}</span>
            </div>
            <div className="h-3 rounded-full bg-muted/30 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${width}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Break-even Line ────────────────────────────────────────────────────────

function BreakEvenLine({
  breakEvenPrice,
  sellingPrice,
}: {
  breakEvenPrice: number;
  sellingPrice: number;
}) {
  const max = Math.max(breakEvenPrice, sellingPrice) * 1.15 || 1;
  const bePct = (breakEvenPrice / max) * 100;
  const spPct = (sellingPrice / max) * 100;
  const gap = sellingPrice - breakEvenPrice;
  const isBelow = gap < 0;

  return (
    <div className="space-y-3">
      <div className="relative h-4 rounded-full bg-muted/30 overflow-visible">
        {/* Break-even marker */}
        <div
          className="absolute top-0 h-full w-0.5 bg-yellow-400"
          style={{ left: `${bePct}%` }}
        />
        {/* Selling price marker */}
        <div
          className="absolute top-0 h-full w-0.5 bg-emerald-400"
          style={{ left: `${spPct}%` }}
        />
        {/* Fill between */}
        {!isBelow && (
          <div
            className="absolute top-0 h-full bg-emerald-400/20 rounded-full"
            style={{ left: `${bePct}%`, width: `${Math.max(0, spPct - bePct)}%` }}
          />
        )}
        {isBelow && (
          <div
            className="absolute top-0 h-full bg-red-400/20 rounded-full"
            style={{ left: `${spPct}%`, width: `${Math.max(0, bePct - spPct)}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] font-bold">
        <span className="text-yellow-400" style={{ marginLeft: `${bePct}%` }}>
          {formatINR(breakEvenPrice, 2)}/kg
        </span>
        <span className="text-emerald-400" style={{ marginLeft: `${spPct}%` }}>
          {formatINR(sellingPrice, 2)}/kg
        </span>
      </div>
      <div className={`text-xs font-semibold text-center ${isBelow ? "text-red-400" : "text-emerald-400"}`}>
        {isBelow
          ? `⚠ ${formatINR(Math.abs(gap), 2)}/kg below break-even`
          : `+${formatINR(gap, 2)}/kg above break-even`}
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────

export default function CalculatorPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const locale = useLocale();

  // Auth guard
  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "farmer") router.replace("/");
  }, [user, loading, router]);

  // Input state
  const [spice, setSpice] = useState("cardamom");
  const [rawWeight, setRawWeight] = useState("");
  const [processedWeight, setProcessedWeight] = useState("");
  const [rawCostPerKg, setRawCostPerKg] = useState("");
  const [processingCost, setProcessingCost] = useState("");
  const [sellingPricePerKg, setSellingPricePerKg] = useState("");
  const [expectedMinYield, setExpectedMinYield] = useState("");
  const [expectedMaxYield, setExpectedMaxYield] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advancedCosts, setAdvancedCosts] = useState<AdvancedCosts>({});
  const [analyzed, setAnalyzed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  // History state
  const [history, setHistory] = useState<any[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Validation
  const input: ProfitAnalysisInput = useMemo(
    () => ({
      spice,
      rawWeight: parseFloat(rawWeight) || 0,
      processedWeight: parseFloat(processedWeight) || 0,
      rawCostPerKg: parseFloat(rawCostPerKg) || 0,
      processingCost: parseFloat(processingCost) || 0,
      sellingPricePerKg: parseFloat(sellingPricePerKg) || 0,
      expectedMinYield: expectedMinYield ? parseFloat(expectedMinYield) : null,
      expectedMaxYield: expectedMaxYield ? parseFloat(expectedMaxYield) : null,
      advancedCosts: showAdvanced ? advancedCosts : undefined,
    }),
    [spice, rawWeight, processedWeight, rawCostPerKg, processingCost, sellingPricePerKg, expectedMinYield, expectedMaxYield, showAdvanced, advancedCosts]
  );

  const validationErrors: ValidationIssue[] = useMemo(() => {
    const hasAnyInput = rawWeight || processedWeight || sellingPricePerKg || rawCostPerKg;
    if (!hasAnyInput) return [];
    return validateProfitInput(input);
  }, [input, rawWeight, processedWeight, sellingPricePerKg, rawCostPerKg]);

  const hasErrors = validationErrors.length > 0;
  const hasData = rawWeight && processedWeight && rawCostPerKg && sellingPricePerKg;

  // Handle Analyse button
  const handleAnalyse = () => {
    setShowErrors(true);
    if (!hasData || validationErrors.length > 0) return;
    setAnalyzed(true);
  };

  // Handle New Analysis
  const handleNewAnalysis = () => {
    setAnalyzed(false);
    setShowErrors(false);
  };

  // Run analysis only when valid & analysed
  const result: AnalysisResult | null = useMemo(() => {
    if (!analyzed || !hasData || hasErrors) return null;
    try {
      return analyzeProfitability(input);
    } catch {
      return null;
    }
  }, [input, analyzed, hasData, hasErrors]);

  // Load history
  const loadHistory = useCallback(async () => {
    try {
      const items = await api.get<any>("/profit/history?limit=20");
      setHistory(Array.isArray(items) ? items : []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // Save analysis
  const handleSave = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const body = {
        spice,
        raw_weight_kg: parseFloat(rawWeight),
        processed_weight_kg: parseFloat(processedWeight),
        raw_cost_per_kg: parseFloat(rawCostPerKg),
        processing_cost: parseFloat(processingCost),
        selling_price_per_kg: parseFloat(sellingPricePerKg),
        expected_min_yield: expectedMinYield ? parseFloat(expectedMinYield) : null,
        expected_max_yield: expectedMaxYield ? parseFloat(expectedMaxYield) : null,
      };
      await api.post("/profit/analyse", body);
      await loadHistory();
    } catch (e: any) {
      console.error("Save failed:", e);
    }
    setSaving(false);
  };

  // Delete history item
  const handleDeleteHistory = async (id: string) => {
    setDeletingId(id);
    try {
      await api.delete(`/profit/analyses/${id}`);
      setHistory((prev) => prev.filter((h) => h.id !== id));
    } catch (e: any) {
      console.error("Delete failed:", e);
    }
    setDeletingId(null);
  };

  // Export as JSON
  const handleExport = () => {
    if (!result) return;
    const data = {
      spice,
      inputs: {
        rawWeight: parseFloat(rawWeight),
        processedWeight: parseFloat(processedWeight),
        rawCostPerKg: parseFloat(rawCostPerKg),
        processingCost: parseFloat(processingCost),
        sellingPricePerKg: parseFloat(sellingPricePerKg),
        expectedMinYield: expectedMinYield ? parseFloat(expectedMinYield) : null,
        expectedMaxYield: expectedMaxYield ? parseFloat(expectedMaxYield) : null,
      },
      results: {
        ratioX: result.ratioX,
        yieldPercent: result.yieldPercent,
        totalCost: result.totalCost,
        revenue: result.revenue,
        profit: result.profit,
        profitMargin: result.profitMargin,
        breakEvenPrice: result.breakEvenPrice,
        effectiveCostPerKg: result.effectiveCostPerProcessedKg,
        yieldAssessment: result.yieldAssessment,
        financialAssessment: result.financialAssessment,
        overallAssessment: result.overallAssessment,
      },
      takeaway: result.takeaway,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `profit-analysis-${spice}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Advanced cost setter
  const setAdvancedCost = (key: keyof AdvancedCosts, value: string) => {
    setAdvancedCosts((prev) => ({ ...prev, [key]: value === "" ? undefined : parseFloat(value) || 0 }));
  };

  // Error for a specific field (only after Analyse click)
  const fieldError = (field: string) =>
    showErrors ? validationErrors.find((e) => e.field === field)?.message : undefined;

  if (loading || !user || user.role !== "farmer") return null;

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in pb-24 lg:pb-8">

      {/* ── HEADER ──────────────────────────────────────────────────── */}
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-700 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-900/30">
          <BarChart3 className="w-7 h-7 text-white" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-2" style={{ fontFamily: "var(--font-display)" }}>
          Profit Analyser
        </h1>
        <p className="text-muted-foreground max-w-xl mx-auto text-sm">
          Understand the real economics of your raw-to-processed batch — yield, cost, break-even, and profitability in one view.
        </p>
      </div>

      <div className="max-w-lg mx-auto space-y-6">

        {/* ── INPUT PANEL ──────────────────────────────────────────── */}
        <div className="space-y-4">
          <Card className="border-border bg-card">
            <CardContent className="p-5 space-y-4">
              {/* Spice */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Spice / Crop</label>
                <select
                  value={spice}
                  onChange={(e) => setSpice(e.target.value)}
                  className="w-full px-3 py-2.5 bg-muted/30 border border-border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
                >
                  {SPICE_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>

              {/* Raw weight */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Raw weight (kg)<span className="text-red-400 ml-0.5">*</span></label>
                <input
                  type="number" min="0" step="any"
                  value={rawWeight}
                  onChange={(e) => setRawWeight(e.target.value)}
                  placeholder="e.g. 1000"
                  className={`w-full px-3 py-2.5 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("rawWeight") ? "border-emerald-500/50" : "border-border"}`}
                />
                {fieldError("rawWeight") && <p className="text-xs text-emerald-400 mt-1">{fieldError("rawWeight")}</p>}
              </div>

              {/* Processed weight */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Processed / dried weight (kg)<span className="text-red-400 ml-0.5">*</span></label>
                <input
                  type="number" min="0" step="any"
                  value={processedWeight}
                  onChange={(e) => setProcessedWeight(e.target.value)}
                  placeholder="e.g. 150"
                  className={`w-full px-3 py-2.5 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("processedWeight") ? "border-emerald-500/50" : "border-border"}`}
                />
                {fieldError("processedWeight") && <p className="text-xs text-emerald-400 mt-1">{fieldError("processedWeight")}</p>}
              </div>

              {/* Raw cost per kg */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Raw material cost (₹/kg)<span className="text-red-400 ml-0.5">*</span></label>
                <input
                  type="number" min="0" step="any"
                  value={rawCostPerKg}
                  onChange={(e) => setRawCostPerKg(e.target.value)}
                  placeholder="e.g. 180"
                  className={`w-full px-3 py-2.5 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("rawCostPerKg") ? "border-emerald-500/50" : "border-border"}`}
                />
                {fieldError("rawCostPerKg") && <p className="text-xs text-emerald-400 mt-1">{fieldError("rawCostPerKg")}</p>}
              </div>

              {/* Selling price per kg */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Selling price (₹/kg)<span className="text-red-400 ml-0.5">*</span></label>
                <input
                  type="number" min="0" step="any"
                  value={sellingPricePerKg}
                  onChange={(e) => setSellingPricePerKg(e.target.value)}
                  placeholder="e.g. 1900"
                  className={`w-full px-3 py-2.5 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("sellingPricePerKg") ? "border-emerald-500/50" : "border-border"}`}
                />
                {fieldError("sellingPricePerKg") && <p className="text-xs text-emerald-400 mt-1">{fieldError("sellingPricePerKg")}</p>}
              </div>

              {/* Processing cost (lump) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Processing cost (₹ total)</label>
                <input
                  type="number" min="0" step="any"
                  value={processingCost}
                  onChange={(e) => setProcessingCost(e.target.value)}
                  placeholder="e.g. 25000"
                  className={`w-full px-3 py-2.5 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("processingCost") ? "border-emerald-500/50" : "border-border"}`}
                />
                {fieldError("processingCost") && <p className="text-xs text-emerald-400 mt-1">{fieldError("processingCost")}</p>}
              </div>

              {/* Expected yield range */}
              <div className="border-t border-border pt-4">
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">
                  Expected yield range (optional)
                </label>
                <p className="text-[11px] text-muted-foreground mb-2">Your estimate of what yield % you expect for this spice. Required to unlock yield rating.</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="number" min="0" max="100" step="any"
                      value={expectedMinYield}
                      onChange={(e) => setExpectedMinYield(e.target.value)}
                      placeholder="Min %"
                      className={`w-full px-3 py-2 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("expectedMinYield") || fieldError("expectedYield") ? "border-emerald-500/50" : "border-border"}`}
                    />
                  </div>
                  <div>
                    <input
                      type="number" min="0" max="100" step="any"
                      value={expectedMaxYield}
                      onChange={(e) => setExpectedMaxYield(e.target.value)}
                      placeholder="Max %"
                      className={`w-full px-3 py-2.5 bg-muted/30 border rounded-xl text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none ${fieldError("expectedMaxYield") || fieldError("expectedYield") ? "border-emerald-500/50" : "border-border"}`}
                    />
                  </div>
                </div>
                {(fieldError("expectedMinYield") || fieldError("expectedMaxYield") || fieldError("expectedYield")) && (
                  <p className="text-xs text-emerald-400 mt-1">{fieldError("expectedMinYield") || fieldError("expectedMaxYield") || fieldError("expectedYield")}</p>
                )}
              </div>

              {/* Advanced costs toggle */}
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                Advanced cost breakdown
              </button>

              {showAdvanced && (
                <div className="space-y-2 pl-2 border-l-2 border-border/50">
                  {ADVANCED_COST_KEYS.map(({ key, label }) => (
                    <div key={key}>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-0.5">{label} (₹)</label>
                      <input
                        type="number" min="0" step="any"
                        value={advancedCosts[key] ?? ""}
                        onChange={(e) => setAdvancedCost(key, e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-sm text-foreground focus:ring-2 focus:ring-emerald-500/30 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Analyse button — always visible */}
          {!analyzed && (
            <button
              onClick={handleAnalyse}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-all shadow-lg shadow-emerald-900/20"
            >
              <BarChart3 className="w-4 h-4" />
              Analyse Batch
            </button>
          )}

          {/* Actions — only after analysis */}
          {analyzed && result && (
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-all disabled:opacity-50"
              >
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {saving ? "Saving..." : "Save to History"}
              </button>
              <button
                onClick={handleExport}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-muted/50 hover:bg-muted text-foreground text-sm font-semibold rounded-xl transition-all border border-border"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
            </div>
          )}

          {/* History toggle */}
          {history.length > 0 && (
            <button
              onClick={() => setHistoryOpen(!historyOpen)}
              className="flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors w-full"
            >
              <History size={14} />
              {historyOpen ? "Hide" : "Show"} History ({history.length})
            </button>
          )}

          {/* History panel */}
          {historyOpen && (
            <Card className="border-border bg-card">
              <CardContent className="p-4 space-y-2 max-h-80 overflow-y-auto">
                {history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/20 hover:bg-muted/40 transition-colors group">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">{spiceLabel(h.spice)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatRatio(h.ratio_x)} · {formatYieldPercent(h.yield_percent)} · {formatINR(h.profit)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <AssessmentPill assessment={h.overall_assessment} />
                      <button
                        onClick={() => handleDeleteHistory(h.id)}
                        disabled={deletingId === h.id}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-red-500/20 text-muted-foreground hover:text-red-400"
                      >
                        {deletingId === h.id ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* ── RESULTS PANEL ────────────────────────────────────────── */}
        {analyzed && (
          <>
            {/* New Analysis button */}
            <button
              onClick={handleNewAnalysis}
              className="flex items-center gap-2 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              New Analysis
            </button>

            {/* Validation errors */}
            {hasErrors && (
              <Card className="border-emerald-500/30 bg-emerald-500/5">
                <CardContent className="p-4">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    <div className="space-y-1">
                      {validationErrors.map((e, i) => (
                        <p key={i} className="text-xs text-emerald-400">{e.message}</p>
                      ))}
                    </div>
                  </div>
              </CardContent>
            </Card>
          )}

          {/* ── HERO RESULT ──────────────────────────────────────────── */}
          {result && (
            <>
              <Card className={`border ${ASSESSMENT_COLORS[result.overallAssessment].border} bg-card overflow-hidden`}>
                <CardContent className="p-6">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className={`w-16 h-16 rounded-full flex items-center justify-center shrink-0 ${ASSESSMENT_COLORS[result.overallAssessment].bg}`}>
                      <span className={`text-2xl ${ASSESSMENT_COLORS[result.overallAssessment].text}`}>
                        {ASSESSMENT_COLORS[result.overallAssessment].icon}
                      </span>
                    </div>
                    <div className="text-center sm:text-left flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">Overall Opportunity</div>
                      <h2 className={`text-3xl font-black mb-1 ${ASSESSMENT_COLORS[result.overallAssessment].text}`}>
                        {result.overallAssessment === "WORST_DEAL" ? "Worst Deal" : result.overallAssessment}
                      </h2>
                      <p className="text-muted-foreground text-sm">{result.takeaway.headline}</p>
                    </div>
                    <div className="text-center sm:text-right shrink-0">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-1">Estimated Profit</div>
                      <div className={`text-3xl font-black ${result.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {formatINR(result.profit)}
                      </div>
                      <div className="flex items-center gap-2 mt-1 justify-center sm:justify-end">
                        <AssessmentPill assessment={result.yieldAssessment} />
                        <AssessmentPill assessment={result.financialAssessment} />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* ── GAUGES ────────────────────────────────────────────── */}
              <div className="grid sm:grid-cols-2 gap-4">
                <Card className="border-border bg-card">
                  <CardContent className="p-5 flex flex-col items-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Yield Performance</div>
                    <Gauge
                      value={result.yieldPercent}
                      label={`${result.yieldPercent.toFixed(1)}%`}
                      sublabel="YIELD"
                      zones={[
                        { threshold: 30, color: "#ef4444" },
                        { threshold: 50, color: "#f97316" },
                        { threshold: 65, color: "#eab308" },
                        { threshold: 80, color: "#3b82f6" },
                        { threshold: 92, color: "#22c55e" },
                        { threshold: 100, color: "#10b981" },
                      ]}
                    />
                    <div className="text-center mt-1">
                      <div className="text-xs text-muted-foreground">
                        {formatRatio(result.ratioX)} conversion
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1">
                        {result.benchmarkProvided
                          ? `Expected: ${result.expectedMinYield}%–${result.expectedMaxYield}%`
                          : "Add expected range for yield rating"}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardContent className="p-5 flex flex-col items-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Profitability</div>
                    <Gauge
                      value={Math.max(0, Math.min(100, result.profitMargin * 2.5))}
                      label={formatINR(result.profit)}
                      sublabel="PROFIT"
                      zones={[
                        { threshold: 20, color: "#ef4444" },
                        { threshold: 40, color: "#f97316" },
                        { threshold: 55, color: "#eab308" },
                        { threshold: 70, color: "#3b82f6" },
                        { threshold: 88, color: "#22c55e" },
                        { threshold: 100, color: "#10b981" },
                      ]}
                    />
                    <div className="text-center mt-1">
                      <div className="text-xs text-muted-foreground">
                        {result.profitMargin.toFixed(1)}% margin
                      </div>
                      <div className={`text-xs font-semibold mt-1 ${result.breakEvenGapPerKg >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {result.breakEvenGapPerKg >= 0 ? "+" : ""}{formatINR(result.breakEvenGapPerKg, 2)}/kg vs break-even
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* ── CONVERSION RATIO + YIELD CARDS ────────────────────── */}
              <div className="grid sm:grid-cols-2 gap-4">
                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Conversion Ratio</div>
                    <div className="text-4xl font-black text-foreground mb-2" style={{ fontFamily: "var(--font-mono)" }}>
                      {formatRatio(result.ratioX)}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      You needed approximately <span className="text-foreground font-semibold">{result.ratioX.toFixed(1)} kg</span> of raw material to produce <span className="text-foreground font-semibold">1 kg</span> of processed spice.
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Yield</div>
                    <div className="text-4xl font-black text-foreground mb-2" style={{ fontFamily: "var(--font-mono)" }}>
                      {formatYieldPercent(result.yieldPercent)}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      From every <span className="text-foreground font-semibold">100 kg</span> of raw material, approximately <span className="text-foreground font-semibold">{result.yieldPercent.toFixed(1)} kg</span> became processed output.
                    </p>
                    {result.benchmarkProvided && (
                      <div className="mt-3 pt-3 border-t border-border">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-muted-foreground">Expected range</span>
                          <span className="text-foreground font-semibold">{result.expectedMinYield}%–{result.expectedMaxYield}%</span>
                        </div>
                        <div className="flex justify-between text-[11px] mt-1">
                          <span className="text-muted-foreground">Position</span>
                          <span className={`font-semibold ${ASSESSMENT_COLORS[result.yieldAssessment].text}`}>
                            {result.deviationFromBenchmark !== null && result.deviationFromBenchmark >= 0 ? "+" : ""}{result.deviationFromBenchmark?.toFixed(1)}% from midpoint
                          </span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* ── KPI GRID ──────────────────────────────────────────── */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Total Cost", value: formatINR(result.totalCost), color: "text-foreground" },
                  { label: "Revenue", value: formatINR(result.revenue), color: "text-emerald-400" },
                  { label: "Effective Cost/kg", value: formatINR(result.effectiveCostPerProcessedKg, 2), color: "text-foreground" },
                  { label: "Profit/kg", value: formatINR(result.profitPerProcessedKg, 2), color: result.profitPerProcessedKg >= 0 ? "text-emerald-400" : "text-red-400" },
                ].map((kpi) => (
                  <Card key={kpi.label} className="border-border bg-card">
                    <CardContent className="p-4">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{kpi.label}</div>
                      <div className={`text-lg font-black ${kpi.color}`} style={{ fontFamily: "var(--font-mono)" }}>
                        {kpi.value}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* ── YIELD SPECTRUM ────────────────────────────────────── */}
              {result.benchmarkProvided && (
                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Yield Spectrum</div>
                    <YieldSpectrum
                      yieldPercent={result.yieldPercent}
                      expectedMin={result.expectedMinYield}
                      expectedMax={result.expectedMaxYield}
                    />
                  </CardContent>
                </Card>
              )}

              {/* ── COST WATERFALL ────────────────────────────────────── */}
              <Card className="border-border bg-card">
                <CardContent className="p-5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-4">Cost & Revenue Breakdown</div>
                  <BarComparison
                    items={[
                      ...result.costBreakdown.map((c) => ({ label: c.label, value: c.amount, color: "#f97316" })),
                      { label: "Revenue", value: result.revenue, color: "#22c55e" },
                      { label: "Profit", value: result.profit, color: result.profit >= 0 ? "#3b82f6" : "#ef4444" },
                    ]}
                  />
                </CardContent>
              </Card>

              {/* ── BREAK-EVEN ────────────────────────────────────────── */}
              <Card className={`border ${result.breakEvenGapPerKg < 0 ? "border-emerald-500/30" : "border-border"} bg-card`}>
                <CardContent className="p-5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-4">Break-even Analysis</div>
                  <div className="grid sm:grid-cols-3 gap-4 mb-4">
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-0.5">Break-even Price</div>
                      <div className="text-xl font-black text-yellow-400" style={{ fontFamily: "var(--font-mono)" }}>
                        {formatINR(result.breakEvenPrice, 2)}/kg
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-0.5">Current Selling Price</div>
                      <div className="text-xl font-black text-emerald-400" style={{ fontFamily: "var(--font-mono)" }}>
                        {formatINR(input.sellingPricePerKg, 2)}/kg
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-0.5">Margin Above Break-even</div>
                      <div className={`text-xl font-black ${result.breakEvenGapPerKg >= 0 ? "text-emerald-400" : "text-red-400"}`} style={{ fontFamily: "var(--font-mono)" }}>
                        {result.breakEvenGapPerKg >= 0 ? "+" : ""}{formatINR(result.breakEvenGapPerKg, 2)}/kg
                      </div>
                    </div>
                  </div>
                  <BreakEvenLine
                    breakEvenPrice={result.breakEvenPrice}
                    sellingPrice={input.sellingPricePerKg}
                  />
                  {result.breakEvenGapPerKg < 0 && (
                    <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <p className="text-xs text-emerald-400">
                          Current selling price is below break-even. This batch currently appears unprofitable based on the entered values.
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* ── SCENARIOS ──────────────────────────────────────────── */}
              <Card className="border-border bg-card">
                <CardContent className="p-5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-4">Sensitivity Analysis</div>
                  <div className="overflow-x-auto -mx-5 px-5">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2 pr-3 text-muted-foreground font-semibold">Scenario</th>
                          <th className="text-right py-2 px-3 text-muted-foreground font-semibold">Yield</th>
                          <th className="text-right py-2 px-3 text-muted-foreground font-semibold">Price</th>
                          <th className="text-right py-2 px-3 text-muted-foreground font-semibold">Revenue</th>
                          <th className="text-right py-2 pl-3 text-muted-foreground font-semibold">Profit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.scenarios.map((s, i) => (
                          <tr
                            key={s.label}
                            className={`border-b border-border/50 ${i === 0 ? "bg-emerald-500/5 font-semibold" : "hover:bg-muted/20"}`}
                          >
                            <td className="py-2.5 pr-3 text-foreground">{s.label}</td>
                            <td className="py-2.5 px-3 text-right text-muted-foreground" style={{ fontFamily: "var(--font-mono)" }}>
                              {s.yieldPercent.toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-3 text-right text-muted-foreground" style={{ fontFamily: "var(--font-mono)" }}>
                              {formatINR(s.sellingPricePerKg, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-muted-foreground" style={{ fontFamily: "var(--font-mono)" }}>
                              {formatINR(s.revenue)}
                            </td>
                            <td className={`py-2.5 pl-3 text-right font-bold ${s.profit >= 0 ? "text-emerald-400" : "text-red-400"}`} style={{ fontFamily: "var(--font-mono)" }}>
                              {formatINR(s.profit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* ── OPPORTUNITY + TAKEAWAY ────────────────────────────── */}
              <div className="grid sm:grid-cols-2 gap-4">
                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Lightbulb className="w-4 h-4 text-amber-400" />
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Biggest Opportunity</div>
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">{result.opportunity.text}</p>
                    {result.opportunity.gain > 0 && (
                      <div className="mt-2 text-xs text-muted-foreground">
                        Estimated effect: about <span className="text-foreground font-bold">{formatINR(result.opportunity.gain)}</span> on profit
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Target className="w-4 h-4 text-emerald-400" />
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">What This Means</div>
                    </div>
                    <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                      <p>{result.takeaway.yieldLine}</p>
                      <p>{result.takeaway.financeLine}</p>
                      <p className="text-foreground">{result.takeaway.watchLine}</p>
                      <p className="text-emerald-400">{result.takeaway.opportunityLine}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </>
        )}
      </div>
    </div>
  );
}
