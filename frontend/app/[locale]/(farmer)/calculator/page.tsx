"use client";
import { useState, useEffect, useMemo, useCallback, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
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
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ChevronDown, ChevronUp, TrendingUp, Target, AlertCircle, RefreshCw,
  Download, Trash2, BarChart3, Lightbulb, History, Leaf,
} from "lucide-react";

// ── Brand palette ───────────────────────────────────────────────────────────
// Every green on this page is a step of the single brand scale defined in
// tailwind.config.js / app/globals.css and anchored on the logo green.

const ASSESSMENT_COLORS: Record<Assessment, { bg: string; text: string; border: string; icon: string }> = {
  JACKPOT:    { bg: "bg-brand-500/15", text: "text-brand-text", border: "border-brand-500/40", icon: "★" },
  EXCELLENT:  { bg: "bg-brand-500/15", text: "text-brand-text", border: "border-brand-500/30", icon: "▲" },
  GOOD:       { bg: "bg-sky-500/15",   text: "text-sky-400",   border: "border-sky-500/30",   icon: "●" },
  AVERAGE:    { bg: "bg-amber-500/15", text: "text-amber-400", border: "border-amber-500/30", icon: "━" },
  BAD:        { bg: "bg-orange-500/15", text: "text-orange-400", border: "border-orange-500/30", icon: "▼" },
  WORST_DEAL: { bg: "bg-red-500/15",    text: "text-red-400",    border: "border-red-500/30",    icon: "✕" },
  INVALID:    { bg: "bg-muted/50",      text: "text-muted-foreground", border: "border-border",     icon: "?" },
};

const GAUGE_ZONES = [
  "var(--red-500, #ef4444)",
  "var(--orange-500, #f97316)",
  "var(--amber-400, #eab308)",
  "var(--sky-500, #3b82f6)",
  "var(--brand-500)",
  "var(--brand-300)",
];

const gaugeNeedleColor = (value: number) => {
  const clamped = Math.max(0, Math.min(100, value));
  if (clamped >= 80) return "var(--brand-500)";
  if (clamped >= 60) return "var(--sky-500, #3b82f6)";
  if (clamped >= 40) return "var(--amber-400, #eab308)";
  if (clamped >= 20) return "var(--orange-500, #f97316)";
  return "var(--red-500, #ef4444)";
};

// ── Shared primitives ───────────────────────────────────────────────────────

const FIELD_LABEL = "block text-xs font-semibold text-muted-foreground mb-1.5";
const SECTION_LABEL = "text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground";
const PANEL_TITLE = "text-base font-bold text-foreground";
const NUMBER_FONT = { fontFamily: "var(--font-mono)" } as const;

function PanelSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h3 className={SECTION_LABEL}>{title}</h3>
        {description ? <p className="text-xs leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function FieldShell({
  id,
  label,
  required,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={FIELD_LABEL}>
        {label}
        {required ? (
          <>
            <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
            <span className="sr-only"> (required)</span>
          </>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1 text-xs text-destructive">
          <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL_CLASS =
  "w-full rounded-lg border border-border bg-muted/20 px-3 py-2.5 text-sm text-foreground " +
  "placeholder:text-muted-foreground/60 transition-colors " +
  "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 " +
  "aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/30";

function NumberField({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
  required,
  hint,
  min = 0,
  max,
  compact,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
  hint?: string;
  min?: number;
  max?: number;
  compact?: boolean;
}) {
  return (
    <FieldShell id={id} label={label} required={required} error={error} hint={hint}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step="any"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`${CONTROL_CLASS} ${compact ? "py-2" : ""}`}
      />
    </FieldShell>
  );
}

function MetricCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "brand" | "danger" }) {
  const valueTone = tone === "brand" ? "text-brand-text" : tone === "danger" ? "text-red-400" : "text-foreground";
  return (
    <Card className="border-border bg-card">
      <CardContent className="p-4">
        <div className={SECTION_LABEL}>{label}</div>
        <div className={`mt-1.5 text-xl font-bold ${valueTone}`} style={NUMBER_FONT}>{value}</div>
      </CardContent>
    </Card>
  );
}

function AssessmentPill({ assessment, label }: { assessment: Assessment; label?: string }) {
  const c = ASSESSMENT_COLORS[assessment];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${c.bg} ${c.text} ${c.border}`}>
      <span aria-hidden="true">{c.icon}</span>
      {label ?? (assessment === "WORST_DEAL" ? "Worst Deal" : assessment)}
    </span>
  );
}

/**
 * The yield rating is only meaningful against the farmer's own expected range.
 * Without one the calculator reports INVALID, which reads as a failure rather
 * than as missing context, so it is relabelled rather than restyled.
 */
function assessmentLabel(assessment: Assessment, benchmarkProvided: boolean): string {
  if (assessment === "INVALID") return benchmarkProvided ? "Invalid" : "No benchmark";
  return assessment === "WORST_DEAL" ? "Worst Deal" : assessment;
}

// ── SVG Gauge ───────────────────────────────────────────────────────────────

function Gauge({
  value,
  label,
  sublabel,
  thresholds,
  size = 200,
}: {
  value: number;
  label: string;
  sublabel: string;
  thresholds: number[];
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

  const needleColor = gaugeNeedleColor(clamped);

  return (
    <svg viewBox={`0 0 ${size} ${size + 20}`} className="h-auto w-full max-w-[220px]" role="img" aria-label={`${sublabel}: ${label}`}>
      <path d={arcPath(startAngle, endAngle, r)} fill="none" stroke="var(--bg-elevated)" strokeWidth="14" strokeLinecap="round" />
      {thresholds.map((threshold, index) => {
        const prev = index === 0 ? 0 : thresholds[index - 1];
        const from = (prev / 100) * totalAngle + startAngle;
        const to = (threshold / 100) * totalAngle + startAngle;
        if (to <= from) return null;
        return (
          <path
            key={threshold}
            d={arcPath(from, to, r)}
            fill="none"
            style={{ stroke: GAUGE_ZONES[index] }}
            strokeWidth="14"
            strokeLinecap="butt"
            opacity={0.45}
          />
        );
      })}
      <line x1={cx} y1={cy} x2={nx} y2={ny} style={{ stroke: needleColor }} strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" style={{ fill: needleColor }} />
      <circle cx={cx} cy={cy} r="3" style={{ fill: "var(--bg-canvas)" }} />
      <text x={cx} y={cy + 32} textAnchor="middle" className="fill-foreground" fontSize="22" fontWeight="800" style={NUMBER_FONT}>
        {label}
      </text>
      <text x={cx} y={cy + 48} textAnchor="middle" className="fill-muted-foreground" fontSize="9" fontWeight="600" letterSpacing="0.1em">
        {sublabel}
      </text>
    </svg>
  );
}

const GAUGE_THRESHOLDS_YIELD = [30, 50, 65, 80, 92, 100];
const GAUGE_THRESHOLDS_MARGIN = [20, 40, 55, 70, 88, 100];

// ── Yield Spectrum ──────────────────────────────────────────────────────────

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
    { label: "WORST", end: 30, color: "var(--red-500, #ef4444)" },
    { label: "BAD", end: 45, color: "var(--orange-500, #f97316)" },
    { label: "AVG", end: 60, color: "var(--amber-400, #eab308)" },
    { label: "GOOD", end: 75, color: "var(--sky-500, #3b82f6)" },
    { label: "EXCL", end: 90, color: "var(--brand-500)" },
    { label: "JACKPOT", end: 100, color: "var(--brand-300)" },
  ];
  const clamped = Math.max(0, Math.min(100, yieldPercent));

  return (
    <div className="space-y-2">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-muted/30">
        {segments.map((segment, index) => {
          const prevEnd = index === 0 ? 0 : segments[index - 1].end;
          return (
            <div
              key={segment.label}
              className="absolute top-0 h-full opacity-35"
              style={{
                left: `${prevEnd}%`,
                width: `${segment.end - prevEnd}%`,
                backgroundColor: segment.color,
              }}
            />
          );
        })}
        <div
          className="absolute top-0 h-full w-1 rounded-full bg-foreground transition-[left] duration-500"
          style={{ left: `${clamped}%` }}
        />
      </div>
      <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
        {segments.map((segment) => (
          <span key={segment.label}>{segment.label}</span>
        ))}
      </div>
      {expectedMin !== null && expectedMax !== null ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            Expected {expectedMin}% – {expectedMax}%
          </span>
          <span className="font-semibold text-foreground">You: {yieldPercent.toFixed(1)}%</span>
        </div>
      ) : null}
    </div>
  );
}

// ── Bar Comparison ──────────────────────────────────────────────────────────

function BarComparison({ items }: { items: { label: string; value: number; color: string }[] }) {
  const max = Math.max(...items.map((item) => Math.abs(item.value)), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="font-semibold text-muted-foreground">{item.label}</span>
            <span className="font-bold text-foreground" style={NUMBER_FONT}>{formatINR(item.value)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted/30">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(2, (Math.abs(item.value) / max) * 100)}%`, backgroundColor: item.color }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Break-even Line ─────────────────────────────────────────────────────────

function BreakEvenLine({ breakEvenPrice, sellingPrice }: { breakEvenPrice: number; sellingPrice: number }) {
  const max = Math.max(breakEvenPrice, sellingPrice) * 1.15 || 1;
  const bePct = (breakEvenPrice / max) * 100;
  const spPct = (sellingPrice / max) * 100;
  const gap = sellingPrice - breakEvenPrice;
  const isBelow = gap < 0;

  return (
    <div className="space-y-3">
      <div className="relative h-3 overflow-visible rounded-full bg-muted/30">
        <div className="absolute top-0 h-full w-0.5 bg-amber-400" style={{ left: `${bePct}%` }} />
        <div className="absolute top-0 h-full w-0.5 bg-brand-400" style={{ left: `${spPct}%` }} />
        {isBelow ? (
          <div
            className="absolute top-0 h-full rounded-full bg-red-400/20"
            style={{ left: `${spPct}%`, width: `${Math.max(0, bePct - spPct)}%` }}
          />
        ) : (
          <div
            className="absolute top-0 h-full rounded-full bg-brand-400/20"
            style={{ left: `${bePct}%`, width: `${Math.max(0, spPct - bePct)}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[11px] font-bold">
        <span className="text-amber-400" style={NUMBER_FONT}>
          Break-even {formatINR(breakEvenPrice, 2)}/kg
        </span>
        <span className="text-brand-text" style={NUMBER_FONT}>
          Selling {formatINR(sellingPrice, 2)}/kg
        </span>
      </div>
      <p className={`text-center text-xs font-semibold ${isBelow ? "text-red-400" : "text-brand-text"}`}>
        {isBelow
          ? `${formatINR(Math.abs(gap), 2)}/kg below break-even`
          : `${formatINR(gap, 2)}/kg above break-even`}
      </p>
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────────────

export default function CalculatorPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "farmer") router.replace("/");
  }, [user, loading, router]);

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
  const [showErrors, setShowErrors] = useState(false);

  const [history, setHistory] = useState<any[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    [spice, rawWeight, processedWeight, rawCostPerKg, processingCost, sellingPricePerKg, expectedMinYield, expectedMaxYield, showAdvanced, advancedCosts],
  );

  const validationErrors: ValidationIssue[] = useMemo(() => {
    const hasAnyInput = rawWeight || processedWeight || sellingPricePerKg || rawCostPerKg;
    if (!hasAnyInput) return [];
    return validateProfitInput(input);
  }, [input, rawWeight, processedWeight, sellingPricePerKg, rawCostPerKg]);

  const hasErrors = validationErrors.length > 0;
  const hasData = Boolean(rawWeight && processedWeight && rawCostPerKg && sellingPricePerKg);

  const handleAnalyse = () => setShowErrors(true);

  const handleNewAnalysis = () => {
    setRawWeight("");
    setProcessedWeight("");
    setRawCostPerKg("");
    setProcessingCost("");
    setSellingPricePerKg("");
    setExpectedMinYield("");
    setExpectedMaxYield("");
    setAdvancedCosts({});
    setShowAdvanced(false);
    setShowErrors(false);
  };

  // Results are derived, never fetched: the panel stays in sync with the form
  // on every keystroke, with no loading state and no artificial delay.
  const result: AnalysisResult | null = useMemo(() => {
    if (!hasData || hasErrors) return null;
    try {
      return analyzeProfitability(input);
    } catch {
      return null;
    }
  }, [input, hasData, hasErrors]);

  const loadHistory = useCallback(async () => {
    try {
      const items = await api.get<any>("/profit/history?limit=20");
      setHistory(Array.isArray(items) ? items : []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const items = await api.get<any>("/profit/history?limit=20");
        if (!cancelled) setHistory(Array.isArray(items) ? items : []);
      } catch {
        // silent
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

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

  const setAdvancedCost = (key: keyof AdvancedCosts, value: string) => {
    setAdvancedCosts((prev) => ({ ...prev, [key]: value === "" ? undefined : parseFloat(value) || 0 }));
  };

  const fieldError = (field: string) =>
    showErrors ? validationErrors.find((issue) => issue.field === field)?.message : undefined;

  if (loading || !user || user.role !== "farmer") return null;

  const missing = [
    { label: "Raw weight", done: Boolean(rawWeight) },
    { label: "Processed weight", done: Boolean(processedWeight) },
    { label: "Raw material cost", done: Boolean(rawCostPerKg) },
    { label: "Selling price", done: Boolean(sellingPricePerKg) },
  ];
  const missingCount = missing.filter((item) => !item.done).length;

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <BarChart3 className="size-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Profit Analyzer</h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
              Understand the real economics of a raw-to-processed batch — yield, cost, break-even and
              profitability, recalculated as you type.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleNewAnalysis} disabled={!hasData && !showErrors}>
            <RefreshCw className="size-4" aria-hidden="true" />
            New analysis
          </Button>
        </div>
      </header>

      {/* ── Workspace ──────────────────────────────────────────────── */}
      <div className="mt-6 grid grid-cols-1 items-start gap-5 lg:mt-8 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-6 xl:gap-8">
        {/* ══ INPUT PANEL ══════════════════════════════════════════════ */}
        <section aria-labelledby="input-panel-title" className="space-y-5 rounded-xl border border-border bg-card/60 p-5 sm:p-6">
          <div className="space-y-1">
            <h2 id="input-panel-title" className={PANEL_TITLE}>Batch inputs</h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Enter the lot you are about to sell. Fields marked with an asterisk are required.
            </p>
          </div>

          <PanelSection title="Commodity">
            <FieldShell id="spice" label="Spice / crop">
              <select
                id="spice"
                value={spice}
                onChange={(event) => setSpice(event.target.value)}
                className={CONTROL_CLASS}
              >
                {SPICE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </FieldShell>
          </PanelSection>

          <PanelSection title="Quantity" description="Raw weight is what you buy, processed weight is what you can sell.">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                id="rawWeight"
                label="Raw weight (kg)"
                required
                compact
                value={rawWeight}
                onChange={setRawWeight}
                placeholder="e.g. 1000"
                error={fieldError("rawWeight")}
              />
              <NumberField
                id="processedWeight"
                label="Processed weight (kg)"
                required
                compact
                value={processedWeight}
                onChange={setProcessedWeight}
                placeholder="e.g. 150"
                error={fieldError("processedWeight")}
              />
            </div>
          </PanelSection>

          <PanelSection title="Pricing">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                id="rawCostPerKg"
                label="Raw cost (₹/kg)"
                required
                compact
                value={rawCostPerKg}
                onChange={setRawCostPerKg}
                placeholder="e.g. 180"
                error={fieldError("rawCostPerKg")}
              />
              <NumberField
                id="sellingPricePerKg"
                label="Selling price (₹/kg)"
                required
                compact
                value={sellingPricePerKg}
                onChange={setSellingPricePerKg}
                placeholder="e.g. 1900"
                error={fieldError("sellingPricePerKg")}
              />
            </div>
            <NumberField
              id="processingCost"
              label="Processing cost (₹ total)"
              compact
              value={processingCost}
              onChange={setProcessingCost}
              placeholder="e.g. 25000"
              error={fieldError("processingCost")}
            />
          </PanelSection>

          <PanelSection
            title="Expected yield"
            description="Optional. Your estimate of the yield you expect for this spice — required to unlock the yield rating."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                id="expectedMinYield"
                label="Minimum yield (%)"
                compact
                max={100}
                value={expectedMinYield}
                onChange={setExpectedMinYield}
                placeholder="Min %"
                error={fieldError("expectedMinYield") || fieldError("expectedYield")}
              />
              <NumberField
                id="expectedMaxYield"
                label="Maximum yield (%)"
                compact
                max={100}
                value={expectedMaxYield}
                onChange={setExpectedMaxYield}
                placeholder="Max %"
                error={fieldError("expectedMaxYield") || fieldError("expectedYield")}
              />
            </div>
          </PanelSection>

          <PanelSection title="Advanced costs">
            <button
              type="button"
              onClick={() => setShowAdvanced((open) => !open)}
              aria-expanded={showAdvanced}
              aria-controls="advanced-costs"
              className="flex items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {showAdvanced ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
              {showAdvanced ? "Hide cost breakdown" : "Show cost breakdown"}
            </button>
            {showAdvanced ? (
              <div id="advanced-costs" className="grid gap-4 border-l-2 border-border/60 pl-4 sm:grid-cols-2">
                {ADVANCED_COST_KEYS.map(({ key, label }) => (
                  <NumberField
                    key={key}
                    id={`advanced-${key}`}
                    label={`${label} (₹)`}
                    compact
                    value={advancedCosts[key]?.toString() ?? ""}
                    onChange={(value) => setAdvancedCost(key, value)}
                    placeholder="0"
                  />
                ))}
              </div>
            ) : null}
          </PanelSection>

          <div className="space-y-3 border-t border-border pt-5">
            <Button onClick={handleAnalyse} className="w-full" size="lg">
              <BarChart3 className="size-4" aria-hidden="true" />
              Analyse batch
            </Button>

            {showErrors && hasErrors ? (
              <ul className="space-y-1.5" aria-live="polite">
                {validationErrors.map((issue, index) => (
                  <li key={`${issue.field}-${index}`} className="flex items-start gap-1.5 text-xs text-destructive">
                    <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                    {issue.message}
                  </li>
                ))}
              </ul>
            ) : null}

            {history.length > 0 ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((open) => !open)}
                  aria-expanded={historyOpen}
                  aria-controls="analysis-history"
                  className="flex items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  <History className="size-4" aria-hidden="true" />
                  {historyOpen ? "Hide" : "Show"} saved analyses ({history.length})
                </button>
                {historyOpen ? (
                  <ul id="analysis-history" className="max-h-72 space-y-2 overflow-y-auto">
                    {history.map((item) => (
                      <li
                        key={item.id}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 p-3 transition-colors hover:bg-muted/40"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-foreground">{spiceLabel(item.spice)}</div>
                          <div className="text-[11px] text-muted-foreground" style={NUMBER_FONT}>
                            {formatRatio(item.ratio_x)} · {formatYieldPercent(item.yield_percent)} · {formatINR(item.profit)}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <AssessmentPill assessment={item.overall_assessment} />
                          <button
                            type="button"
                            onClick={() => handleDeleteHistory(item.id)}
                            disabled={deletingId === item.id}
                            aria-label={`Delete saved analysis for ${spiceLabel(item.spice)}`}
                            className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/15 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                          >
                            {deletingId === item.id ? (
                              <RefreshCw className="size-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="size-3" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        {/* ══ RESULT PANEL ═════════════════════════════════════════════ */}
        <section aria-labelledby="result-panel-title" aria-live="polite" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 id="result-panel-title" className={PANEL_TITLE}>Analysis</h2>
              <p className="text-xs text-muted-foreground">
                {result ? "Live — updates with every change above." : "Complete the required fields to see results."}
              </p>
            </div>
            {result ? (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleExport}>
                  <Download className="size-4" aria-hidden="true" />
                  Export
                </Button>
                <Button size="sm" onClick={handleSave} loading={saving}>
                  <TrendingUp className="size-4" aria-hidden="true" />
                  Save
                </Button>
              </div>
            ) : null}
          </div>

          {!result ? (
            <Card className="border-dashed border-border bg-card/40">
              <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Leaf className="size-6" aria-hidden="true" />
                </span>
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-foreground">
                    {missingCount === 0 ? "Fix the highlighted fields to see the analysis" : `${missingCount} field${missingCount === 1 ? "" : "s"} left to analyse`}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Results appear here as soon as the required inputs are valid — no extra step, no waiting.
                  </p>
                </div>
                <ul className="flex flex-wrap justify-center gap-2">
                  {missing.map((item) => (
                    <li
                      key={item.label}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        item.done
                          ? "border-brand-500/40 bg-brand-500/10 text-brand-text"
                          : "border-border bg-muted/20 text-muted-foreground"
                      }`}
                    >
                      {item.done ? "✓ " : ""}{item.label}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Level 1 — primary conclusion */}
              <Card className={`overflow-hidden border bg-card ${ASSESSMENT_COLORS[result.overallAssessment].border}`}>
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-4 sm:flex-1">
                      <span
                        className={`flex size-14 shrink-0 items-center justify-center rounded-full text-2xl ${ASSESSMENT_COLORS[result.overallAssessment].bg} ${ASSESSMENT_COLORS[result.overallAssessment].text}`}
                        aria-hidden="true"
                      >
                        {ASSESSMENT_COLORS[result.overallAssessment].icon}
                      </span>
                      <div className="min-w-0">
                        <div className={SECTION_LABEL}>Overall opportunity</div>
                        <div className={`mt-1 text-2xl font-bold ${ASSESSMENT_COLORS[result.overallAssessment].text}`}>
                          {assessmentLabel(result.overallAssessment, true)}
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{result.takeaway.headline}</p>
                      </div>
                    </div>
                    <div className="shrink-0 border-t border-border pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
                      <div className={SECTION_LABEL}>Estimated profit</div>
                      <div className={`mt-1 text-3xl font-bold ${result.profit >= 0 ? "text-brand-text" : "text-red-400"}`} style={NUMBER_FONT}>
                        {formatINR(result.profit)}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5 sm:justify-end">
                        <AssessmentPill
                          assessment={result.yieldAssessment}
                          label={assessmentLabel(result.yieldAssessment, result.benchmarkProvided)}
                        />
                        <AssessmentPill assessment={result.financialAssessment} />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Level 2 — key metrics */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                <MetricCard label="Conversion ratio" value={formatRatio(result.ratioX)} />
                <MetricCard label="Yield" value={formatYieldPercent(result.yieldPercent)} tone="brand" />
                <MetricCard label="Revenue" value={formatINR(result.revenue)} tone="brand" />
                <MetricCard
                  label="Profit / kg"
                  value={formatINR(result.profitPerProcessedKg, 2)}
                  tone={result.profitPerProcessedKg >= 0 ? "brand" : "danger"}
                />
                <MetricCard label="Total cost" value={formatINR(result.totalCost)} />
                <MetricCard label="Effective cost / kg" value={formatINR(result.effectiveCostPerProcessedKg, 2)} />
                <MetricCard label="Margin" value={`${result.profitMargin.toFixed(1)}%`} tone={result.profitMargin >= 0 ? "brand" : "danger"} />
                <MetricCard label="Break-even" value={`${formatINR(result.breakEvenPrice, 2)}/kg`} />
              </div>

              {/* Level 2 — performance gauges */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card className="border-border bg-card">
                  <CardContent className="flex flex-col items-center p-5">
                    <div className={SECTION_LABEL}>Yield performance</div>
                    <div className="my-3 w-full">
                      <Gauge
                        value={result.yieldPercent}
                        label={`${result.yieldPercent.toFixed(1)}%`}
                        sublabel="YIELD"
                        thresholds={GAUGE_THRESHOLDS_YIELD}
                      />
                    </div>
                    <p className="text-center text-xs text-muted-foreground">
                      {formatRatio(result.ratioX)} conversion
                    </p>
                    <p className="mt-1 text-center text-[11px] text-muted-foreground">
                      {result.benchmarkProvided
                        ? `Expected ${result.expectedMinYield}%–${result.expectedMaxYield}%`
                        : "Add an expected range for a yield rating"}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardContent className="flex flex-col items-center p-5">
                    <div className={SECTION_LABEL}>Profitability</div>
                    <div className="my-3 w-full">
                      <Gauge
                        value={Math.max(0, Math.min(100, result.profitMargin * 2.5))}
                        label={formatINR(result.profit)}
                        sublabel="PROFIT"
                        thresholds={GAUGE_THRESHOLDS_MARGIN}
                      />
                    </div>
                    <p className="text-center text-xs text-muted-foreground">{result.profitMargin.toFixed(1)}% margin</p>
                    <p className={`mt-1 text-center text-xs font-semibold ${result.breakEvenGapPerKg >= 0 ? "text-brand-text" : "text-red-400"}`}>
                      {result.breakEvenGapPerKg >= 0 ? "+" : ""}{formatINR(result.breakEvenGapPerKg, 2)}/kg vs break-even
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Level 3 — analysis summary */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="flex items-center gap-2">
                      <Target className="size-4 text-brand-text" aria-hidden="true" />
                      <h3 className={SECTION_LABEL}>What this means</h3>
                    </div>
                    <div className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
                      <p>{result.takeaway.yieldLine}</p>
                      <p>{result.takeaway.financeLine}</p>
                      <p className="text-foreground">{result.takeaway.watchLine}</p>
                      <p className="text-brand-text">{result.takeaway.opportunityLine}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="size-4 text-amber-400" aria-hidden="true" />
                      <h3 className={SECTION_LABEL}>Biggest opportunity</h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-foreground">{result.opportunity.text}</p>
                    {result.opportunity.gain > 0 ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Estimated effect: about{" "}
                        <span className="font-bold text-foreground">{formatINR(result.opportunity.gain)}</span> on profit
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </div>

              {/* Level 4 — supporting detail */}
              <Card className="border-border bg-card">
                <CardContent className="p-5">
                  <h3 className={SECTION_LABEL}>Cost &amp; revenue breakdown</h3>
                  <div className="mt-4">
                    <BarComparison
                      items={[
                        ...result.costBreakdown.map((cost) => ({ label: cost.label, value: cost.amount, color: "var(--orange-500, #f97316)" })),
                        { label: "Revenue", value: result.revenue, color: "var(--brand-500)" },
                        { label: "Profit", value: result.profit, color: result.profit >= 0 ? "var(--brand-300)" : "var(--red-500, #ef4444)" },
                      ]}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className={`border bg-card ${result.breakEvenGapPerKg < 0 ? "border-destructive/40" : "border-border"}`}>
                <CardContent className="p-5">
                  <h3 className={SECTION_LABEL}>Break-even analysis</h3>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] text-muted-foreground">Break-even price</div>
                      <div className="mt-0.5 text-lg font-bold text-amber-400" style={NUMBER_FONT}>
                        {formatINR(result.breakEvenPrice, 2)}/kg
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Selling price</div>
                      <div className="mt-0.5 text-lg font-bold text-brand-text" style={NUMBER_FONT}>
                        {formatINR(input.sellingPricePerKg, 2)}/kg
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Margin above break-even</div>
                      <div className={`mt-0.5 text-lg font-bold ${result.breakEvenGapPerKg >= 0 ? "text-brand-text" : "text-red-400"}`} style={NUMBER_FONT}>
                        {result.breakEvenGapPerKg >= 0 ? "+" : ""}{formatINR(result.breakEvenGapPerKg, 2)}/kg
                      </div>
                    </div>
                  </div>
                  <div className="mt-5">
                    <BreakEvenLine breakEvenPrice={result.breakEvenPrice} sellingPrice={input.sellingPricePerKg} />
                  </div>
                  {result.breakEvenGapPerKg < 0 ? (
                    <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                      <p className="text-xs leading-relaxed text-destructive">
                        Selling price is below break-even. This batch is currently unprofitable at the values entered.
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {result.benchmarkProvided ? (
                <Card className="border-border bg-card">
                  <CardContent className="p-5">
                    <h3 className={SECTION_LABEL}>Yield spectrum</h3>
                    <div className="mt-4">
                      <YieldSpectrum
                        yieldPercent={result.yieldPercent}
                        expectedMin={result.expectedMinYield}
                        expectedMax={result.expectedMaxYield}
                      />
                    </div>
                    {result.deviationFromBenchmark !== null ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Position:{" "}
                        <span className={`font-semibold ${ASSESSMENT_COLORS[result.yieldAssessment].text}`}>
                          {result.deviationFromBenchmark >= 0 ? "+" : ""}{result.deviationFromBenchmark.toFixed(1)}% from midpoint
                        </span>
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}

              <Card className="border-border bg-card">
                <CardContent className="p-5">
                  <h3 className={SECTION_LABEL}>Sensitivity analysis</h3>
                  <div className="mt-4 -mx-1 overflow-x-auto px-1">
                    <table className="w-full min-w-[420px] text-xs">
                      <caption className="sr-only">Profit under varying yield and selling price scenarios</caption>
                      <thead>
                        <tr className="border-b border-border">
                          <th scope="col" className="py-2 pr-3 text-left font-semibold text-muted-foreground">Scenario</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold text-muted-foreground">Yield</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold text-muted-foreground">Price</th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold text-muted-foreground">Revenue</th>
                          <th scope="col" className="py-2 pl-3 text-right font-semibold text-muted-foreground">Profit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.scenarios.map((scenario, index) => (
                          <tr
                            key={scenario.label}
                            className={`border-b border-border/50 ${index === 0 ? "bg-brand-500/5 font-semibold" : "hover:bg-muted/20"}`}
                          >
                            <th scope="row" className="py-2.5 pr-3 text-left font-medium text-foreground">{scenario.label}</th>
                            <td className="px-3 py-2.5 text-right text-muted-foreground" style={NUMBER_FONT}>{scenario.yieldPercent.toFixed(1)}%</td>
                            <td className="px-3 py-2.5 text-right text-muted-foreground" style={NUMBER_FONT}>{formatINR(scenario.sellingPricePerKg, 2)}</td>
                            <td className="px-3 py-2.5 text-right text-muted-foreground" style={NUMBER_FONT}>{formatINR(scenario.revenue)}</td>
                            <td className={`py-2.5 pl-3 text-right font-bold ${scenario.profit >= 0 ? "text-brand-text" : "text-red-400"}`} style={NUMBER_FONT}>
                              {formatINR(scenario.profit)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
