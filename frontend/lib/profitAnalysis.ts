/**
 * Profit Analyser — deterministic analysis engine.
 *
 * Pure functions only: no network calls, no React, no LLM.
 * The SAME formulas and thresholds are mirrored server-side in
 * `backend/app/services/profit_analysis.py`. Keep them in sync.
 *
 * Core math (fixed by product spec):
 *   ratioX       = rawWeight / processedWeight        → displayed as "1 : X"
 *   yieldPercent = (processedWeight / rawWeight) * 100
 */

export type Assessment =
  | "JACKPOT"
  | "EXCELLENT"
  | "GOOD"
  | "AVERAGE"
  | "BAD"
  | "WORST_DEAL"
  | "INVALID";

export const ASSESSMENT_LABELS: Record<Assessment, string> = {
  JACKPOT: "Jackpot",
  EXCELLENT: "Excellent",
  GOOD: "Good",
  AVERAGE: "Average",
  BAD: "Bad",
  WORST_DEAL: "Worst deal",
  INVALID: "Not rated",
};

export interface AdvancedCosts {
  labour?: number;
  drying?: number;
  energy?: number;
  transport?: number;
  packaging?: number;
  other?: number;
}

export const ADVANCED_COST_KEYS: { key: keyof AdvancedCosts; label: string }[] = [
  { key: "labour", label: "Labour" },
  { key: "drying", label: "Drying" },
  { key: "energy", label: "Energy / fuel" },
  { key: "transport", label: "Transport" },
  { key: "packaging", label: "Packaging" },
  { key: "other", label: "Other" },
];

export interface ProfitAnalysisInput {
  spice: string;
  rawWeight: number;
  processedWeight: number;
  /** Cost of raw material, per kg of RAW weight. */
  rawCostPerKg: number;
  /**
   * Total processing cost (lump sum). When advanced costs are provided,
   * the UI sums them into this value before calling the engine.
   */
  processingCost: number;
  advancedCosts?: AdvancedCosts;
  sellingPricePerKg: number;
  /** Farmer-entered expected yield range. Null/undefined = no benchmark. */
  expectedMinYield?: number | null;
  expectedMaxYield?: number | null;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

/**
 * Centralized scoring thresholds. The ONLY place financial cut-offs live.
 * Margins are percentages; multiples are relative to break-even price.
 */
export const FINANCIAL_THRESHOLDS = {
  /** margin % for EXCEPTIONAL profitability */
  exceptionalMargin: 35,
  /** margin % for STRONG profitability */
  strongMargin: 20,
  /** margin % for HEALTHY profitability */
  healthyMargin: 10,
  /** price within this multiple of break-even counts as "close to break-even" */
  nearBreakEvenMultiple: 1.05,
  /** price at/above this multiple of break-even counts as "comfortably above" */
  comfortMultiple: 1.15,
} as const;

export const SPICE_OPTIONS = [
  { value: "cardamom", label: "Cardamom" },
  { value: "black_pepper", label: "Black Pepper" },
  { value: "turmeric", label: "Turmeric" },
  { value: "ginger", label: "Ginger" },
  { value: "nutmeg", label: "Nutmeg" },
  { value: "coriander", label: "Coriander" },
  { value: "other", label: "Other" },
] as const;

export function spiceLabel(value: string): string {
  return SPICE_OPTIONS.find((s) => s.value === value)?.label ?? value;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Validate raw input BEFORE it reaches the engine. Returns all issues found. */
export function validateProfitInput(input: ProfitAnalysisInput): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isFiniteNumber(input.rawWeight) || input.rawWeight <= 0) {
    issues.push({ field: "rawWeight", message: "Raw weight must be greater than zero." });
  }
  if (!isFiniteNumber(input.processedWeight) || input.processedWeight <= 0) {
    issues.push({ field: "processedWeight", message: "Processed weight must be greater than zero." });
  }
  if (
    isFiniteNumber(input.rawWeight) &&
    isFiniteNumber(input.processedWeight) &&
    input.rawWeight > 0 &&
    input.processedWeight > 0 &&
    input.processedWeight > input.rawWeight
  ) {
    issues.push({
      field: "processedWeight",
      message: "Processed weight cannot exceed raw weight.",
    });
  }
  if (!isFiniteNumber(input.rawCostPerKg) || input.rawCostPerKg < 0) {
    issues.push({ field: "rawCostPerKg", message: "Raw material cost cannot be negative." });
  }
  if (!isFiniteNumber(input.processingCost) || input.processingCost < 0) {
    issues.push({ field: "processingCost", message: "Processing cost cannot be negative." });
  }
  if (!isFiniteNumber(input.sellingPricePerKg) || input.sellingPricePerKg < 0) {
    issues.push({ field: "sellingPricePerKg", message: "Selling price cannot be negative." });
  }
  if (input.advancedCosts) {
    for (const { key, label } of ADVANCED_COST_KEYS) {
      const v = input.advancedCosts[key];
      if (v !== undefined && (!isFiniteNumber(v) || v < 0)) {
        issues.push({ field: `advancedCosts.${key}`, message: `${label} cost cannot be negative.` });
      }
    }
  }

  const min = input.expectedMinYield;
  const max = input.expectedMaxYield;
  const hasMin = min !== undefined && min !== null;
  const hasMax = max !== undefined && max !== null;
  if (hasMin || hasMax) {
    if (!hasMin || !hasMax) {
      issues.push({
        field: "expectedYield",
        message: "Enter both minimum and maximum expected yield, or leave both empty.",
      });
    } else if (!isFiniteNumber(min) || min <= 0 || min > 100) {
      issues.push({
        field: "expectedMinYield",
        message: "Minimum expected yield must be between 0 and 100.",
      });
    } else if (!isFiniteNumber(max) || max <= 0 || max > 100) {
      issues.push({
        field: "expectedMaxYield",
        message: "Maximum expected yield must be between 0 and 100.",
      });
    } else if (min > max) {
      issues.push({
        field: "expectedYield",
        message: "Minimum expected yield cannot exceed the maximum.",
      });
    }
  }

  if (!input.spice || typeof input.spice !== "string") {
    issues.push({ field: "spice", message: "Select a spice." });
  }

  return issues;
}

/** Sum of the advanced cost breakdown (treats missing entries as 0). */
export function sumAdvancedCosts(costs?: AdvancedCosts): number {
  if (!costs) return 0;
  return ADVANCED_COST_KEYS.reduce((sum, { key }) => sum + (costs[key] ?? 0), 0);
}

// ---------------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------------

export interface CostLine {
  label: string;
  amount: number;
}

export interface ScenarioResult {
  label: string;
  yieldPercent: number;
  sellingPricePerKg: number;
  processingCost: number;
  revenue: number;
  profit: number;
  profitMargin: number;
}

export interface ImprovementOpportunity {
  /** Which lever moves profit most: 'yield' | 'price' | 'cost'. */
  lever: "yield" | "price" | "cost";
  /** Profit gain (₹) from the winning lever. */
  gain: number;
  text: string;
}

export interface Takeaway {
  headline: string;
  yieldLine: string;
  financeLine: string;
  watchLine: string;
  opportunityLine: string;
}

export interface AnalysisResult {
  // yield engine
  ratioX: number;
  yieldPercent: number;
  yieldLossPercent: number;
  // cost engine
  rawMaterialCost: number;
  processingCost: number;
  totalCost: number;
  costBreakdown: CostLine[];
  // revenue engine
  revenue: number;
  profit: number;
  profitMargin: number;
  effectiveCostPerProcessedKg: number;
  profitPerProcessedKg: number;
  breakEvenPrice: number;
  breakEvenGapPerKg: number;
  // benchmark
  benchmarkProvided: boolean;
  expectedMinYield: number | null;
  expectedMaxYield: number | null;
  expectedMidpoint: number | null;
  deviationFromBenchmark: number | null;
  // assessments
  yieldAssessment: Assessment;
  financialAssessment: Assessment;
  overallAssessment: Assessment;
  // scenarios + guidance
  scenarios: ScenarioResult[];
  opportunity: ImprovementOpportunity;
  takeaway: Takeaway;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

/**
 * Yield classification — EXACT spec thresholds. Do not adjust without
 * updating the mirrored Python engine and both test suites.
 */
export function classifyYield(
  yieldPercent: number,
  expectedMin: number | null,
  expectedMax: number | null,
): Assessment {
  if (expectedMin === null || expectedMax === null) return "INVALID";
  if (yieldPercent >= expectedMax * 1.2) return "JACKPOT";
  if (yieldPercent >= expectedMax * 1.1) return "EXCELLENT";
  if (yieldPercent >= expectedMin) return "GOOD";
  if (yieldPercent >= expectedMin * 0.85) return "AVERAGE";
  if (yieldPercent >= expectedMin * 0.6) return "BAD";
  return "WORST_DEAL";
}

/**
 * Financial classification — independent of yield. Based on profit margin
 * and distance of the selling price from break-even.
 */
export function classifyFinancial(
  profit: number,
  profitMargin: number,
  sellingPricePerKg: number,
  breakEvenPrice: number,
): Assessment {
  const t = FINANCIAL_THRESHOLDS;
  if (profit < 0 || (breakEvenPrice > 0 && sellingPricePerKg < breakEvenPrice)) {
    return "WORST_DEAL";
  }
  if (profitMargin >= t.exceptionalMargin) return "JACKPOT";
  if (profitMargin >= t.strongMargin) return "EXCELLENT";
  if (profitMargin >= t.healthyMargin) return "GOOD";
  if (profit > 0) {
    // Positive but thin: BAD when hugging break-even, else AVERAGE.
    if (breakEvenPrice > 0 && sellingPricePerKg < breakEvenPrice * t.nearBreakEvenMultiple) {
      return "BAD";
    }
    return "AVERAGE";
  }
  // profit == 0 → sitting exactly on break-even.
  return "BAD";
}

/**
 * Overall opportunity — combines the two independent axes.
 * Documented rules (spec §13):
 *  - WORST_DEAL: negative profit, price below break-even, or extremely poor yield
 *  - JACKPOT: unusually strong yield band + profitable + healthy margin + price comfortably above break-even
 *  - EXCELLENT: strong yield and strong profitability
 *  - GOOD: healthy yield and positive profit
 *  - AVERAGE: modest profit or weak yield
 *  - BAD: thin margin near break-even, or weak yield
 * Without a benchmark, the overall rating follows the financial axis only
 * (capped at EXCELLENT — JACKPOT requires yield confirmation).
 */
export function combineOverall(
  yieldAssessment: Assessment,
  financialAssessment: Assessment,
  profitMargin: number,
  sellingPricePerKg: number,
  breakEvenPrice: number,
): Assessment {
  const t = FINANCIAL_THRESHOLDS;
  const financiallyRuined =
    financialAssessment === "WORST_DEAL" || yieldAssessment === "WORST_DEAL";
  if (financiallyRuined) return "WORST_DEAL";

  // No benchmark: the overall rating follows the financial axis only,
  // capped at EXCELLENT — JACKPOT requires yield confirmation.
  if (yieldAssessment === "INVALID") {
    return financialAssessment === "JACKPOT" ? "EXCELLENT" : financialAssessment;
  }

  const strongYield = yieldAssessment === "JACKPOT" || yieldAssessment === "EXCELLENT";
  const goodYield = strongYield || yieldAssessment === "GOOD";
  const strongFinance =
    financialAssessment === "JACKPOT" || financialAssessment === "EXCELLENT";
  const goodFinance = strongFinance || financialAssessment === "GOOD";
  const anyProfit = financialAssessment !== "BAD";

  const comfortablyAbove =
    breakEvenPrice <= 0 || sellingPricePerKg >= breakEvenPrice * t.comfortMultiple;

  if (
    strongYield &&
    strongFinance &&
    profitMargin >= t.strongMargin &&
    comfortablyAbove
  ) {
    return "JACKPOT";
  }
  if (
    (strongYield && goodFinance) ||
    (yieldAssessment !== "AVERAGE" && yieldAssessment !== "BAD" && strongFinance)
  ) {
    return "EXCELLENT";
  }
  if (goodYield && anyProfit && financialAssessment !== "AVERAGE") return "GOOD";
  if (financialAssessment === "AVERAGE" || yieldAssessment === "AVERAGE") return "AVERAGE";
  return "BAD";
}

// ---------------------------------------------------------------------------
// Main engine
// ---------------------------------------------------------------------------

export function analyzeProfitability(input: ProfitAnalysisInput): AnalysisResult {
  const issues = validateProfitInput(input);
  if (issues.length > 0) {
    throw new Error(`Invalid analysis input: ${issues.map((i) => i.message).join(" ")}`);
  }

  const { rawWeight, processedWeight, rawCostPerKg, sellingPricePerKg } = input;
  const advancedTotal = sumAdvancedCosts(input.advancedCosts);
  // Advanced breakdown replaces the lump sum when it adds up to anything.
  const processingCost = advancedTotal > 0 ? advancedTotal : input.processingCost;

  // Yield engine
  const ratioX = rawWeight / processedWeight;
  const yieldPercent = (processedWeight / rawWeight) * 100;
  const yieldLossPercent = 100 - yieldPercent;

  // Cost engine
  const rawMaterialCost = rawWeight * rawCostPerKg;
  const totalCost = rawMaterialCost + processingCost;

  // Revenue engine
  const revenue = processedWeight * sellingPricePerKg;
  const profit = revenue - totalCost;
  const profitMargin = revenue !== 0 ? (profit / revenue) * 100 : 0;

  // Per-kg economics
  const effectiveCostPerProcessedKg = totalCost / processedWeight;
  const profitPerProcessedKg = sellingPricePerKg - effectiveCostPerProcessedKg;
  const breakEvenPrice = totalCost / processedWeight;
  const breakEvenGapPerKg = sellingPricePerKg - breakEvenPrice;

  // Benchmark
  const hasBenchmark =
    input.expectedMinYield !== undefined &&
    input.expectedMinYield !== null &&
    input.expectedMaxYield !== undefined &&
    input.expectedMaxYield !== null;
  const expectedMinYield = hasBenchmark ? (input.expectedMinYield as number) : null;
  const expectedMaxYield = hasBenchmark ? (input.expectedMaxYield as number) : null;
  const expectedMidpoint =
    hasBenchmark && expectedMinYield !== null && expectedMaxYield !== null
      ? (expectedMinYield + expectedMaxYield) / 2
      : null;
  const deviationFromBenchmark =
    expectedMidpoint !== null ? yieldPercent - expectedMidpoint : null;

  // Assessments
  const yieldAssessment = classifyYield(yieldPercent, expectedMinYield, expectedMaxYield);
  const financialAssessment = classifyFinancial(
    profit,
    profitMargin,
    sellingPricePerKg,
    breakEvenPrice,
  );
  const overallAssessment = combineOverall(
    yieldAssessment,
    financialAssessment,
    profitMargin,
    sellingPricePerKg,
    breakEvenPrice,
  );

  // Cost breakdown lines (for the waterfall)
  const costBreakdown: CostLine[] = [{ label: "Raw material", amount: rawMaterialCost }];
  if (input.advancedCosts && advancedTotal > 0) {
    for (const { key, label } of ADVANCED_COST_KEYS) {
      const amount = input.advancedCosts[key] ?? 0;
      if (amount > 0) costBreakdown.push({ label, amount });
    }
  } else {
    costBreakdown.push({ label: "Processing", amount: processingCost });
  }

  // Scenario engine (±10% levers, deterministic)
  const scenarios = buildScenarios({
    rawWeight,
    processedWeight,
    rawMaterialCost,
    processingCost,
    sellingPricePerKg,
  });

  // Improvement opportunity (+1pp yield vs +5% price vs −5% processing cost)
  const opportunity = buildOpportunity({
    rawWeight,
    processedWeight,
    rawMaterialCost,
    processingCost,
    sellingPricePerKg,
    profit,
  });

  const takeaway = buildTakeaway({
    spice: input.spice,
    yieldPercent,
    yieldAssessment,
    financialAssessment,
    overallAssessment,
    hasBenchmark,
    expectedMinYield,
    expectedMaxYield,
    profit,
    profitMargin,
    breakEvenPrice,
    sellingPricePerKg,
    breakEvenGapPerKg,
    processingCost,
    totalCost,
    opportunity,
  });

  return {
    ratioX,
    yieldPercent,
    yieldLossPercent,
    rawMaterialCost,
    processingCost,
    totalCost,
    costBreakdown,
    revenue,
    profit,
    profitMargin,
    effectiveCostPerProcessedKg,
    profitPerProcessedKg,
    breakEvenPrice,
    breakEvenGapPerKg,
    benchmarkProvided: hasBenchmark,
    expectedMinYield,
    expectedMaxYield,
    expectedMidpoint,
    deviationFromBenchmark,
    yieldAssessment,
    financialAssessment,
    overallAssessment,
    scenarios,
    opportunity,
    takeaway,
  };
}

// ---------------------------------------------------------------------------
// Scenarios + opportunity (deterministic)
// ---------------------------------------------------------------------------

interface ScenarioBase {
  rawWeight: number;
  processedWeight: number;
  rawMaterialCost: number;
  processingCost: number;
  sellingPricePerKg: number;
}

function profitFor(
  base: ScenarioBase,
  overrides: Partial<Pick<ScenarioBase, "processedWeight" | "processingCost" | "sellingPricePerKg">>,
): { revenue: number; profit: number; profitMargin: number } {
  const processedWeight = overrides.processedWeight ?? base.processedWeight;
  const processingCost = overrides.processingCost ?? base.processingCost;
  const sellingPricePerKg = overrides.sellingPricePerKg ?? base.sellingPricePerKg;
  const revenue = processedWeight * sellingPricePerKg;
  const profit = revenue - (base.rawMaterialCost + processingCost);
  return { revenue, profit, profitMargin: revenue !== 0 ? (profit / revenue) * 100 : 0 };
}

function buildScenarios(base: ScenarioBase): ScenarioResult[] {
  const currentYield = (base.processedWeight / base.rawWeight) * 100;
  const defs: {
    label: string;
    yieldPercent: number;
    sellingPricePerKg: number;
    processingCost: number;
  }[] = [
    {
      label: "Current",
      yieldPercent: currentYield,
      sellingPricePerKg: base.sellingPricePerKg,
      processingCost: base.processingCost,
    },
    {
      // +10% processed output, capped at raw weight
      label: "Better yield (+10%)",
      yieldPercent: (Math.min(base.processedWeight * 1.1, base.rawWeight) / base.rawWeight) * 100,
      sellingPricePerKg: base.sellingPricePerKg,
      processingCost: base.processingCost,
    },
    {
      label: "Lower yield (−10%)",
      yieldPercent: ((base.processedWeight * 0.9) / base.rawWeight) * 100,
      sellingPricePerKg: base.sellingPricePerKg,
      processingCost: base.processingCost,
    },
    {
      label: "Higher price (+10%)",
      yieldPercent: currentYield,
      sellingPricePerKg: base.sellingPricePerKg * 1.1,
      processingCost: base.processingCost,
    },
    {
      label: "Lower price (−10%)",
      yieldPercent: currentYield,
      sellingPricePerKg: base.sellingPricePerKg * 0.9,
      processingCost: base.processingCost,
    },
    {
      label: "Higher processing cost (+10%)",
      yieldPercent: currentYield,
      sellingPricePerKg: base.sellingPricePerKg,
      processingCost: base.processingCost * 1.1,
    },
  ];

  return defs.map((d) => {
    const processedWeight = (d.yieldPercent / 100) * base.rawWeight;
    const p = profitFor(base, {
      processedWeight,
      sellingPricePerKg: d.sellingPricePerKg,
      processingCost: d.processingCost,
    });
    return {
      label: d.label,
      yieldPercent: d.yieldPercent,
      sellingPricePerKg: d.sellingPricePerKg,
      processingCost: d.processingCost,
      revenue: p.revenue,
      profit: p.profit,
      profitMargin: p.profitMargin,
    };
  });
}

function buildOpportunity(
  base: ScenarioBase & { profit: number },
): ImprovementOpportunity {
  const currentYield = (base.processedWeight / base.rawWeight) * 100;
  // +1 percentage point of yield (capped at 100%)
  const plusOneProcessed = Math.min(((currentYield + 1) / 100) * base.rawWeight, base.rawWeight);
  const yieldGain = profitFor(base, { processedWeight: plusOneProcessed }).profit - base.profit;
  const priceGain =
    profitFor(base, { sellingPricePerKg: base.sellingPricePerKg * 1.05 }).profit - base.profit;
  const costGain =
    profitFor(base, { processingCost: base.processingCost * 0.95 }).profit - base.profit;

  const candidates = [
    { lever: "yield" as const, gain: yieldGain },
    { lever: "price" as const, gain: priceGain },
    { lever: "cost" as const, gain: costGain },
  ].sort((a, b) => b.gain - a.gain);
  const winner = candidates[0];

  const text =
    winner.lever === "yield"
      ? "Improving processing yield has the strongest potential impact on this batch."
      : winner.lever === "price"
        ? "Securing a better selling price has the strongest potential impact on this batch."
        : "Reducing processing cost has the strongest potential impact on this batch.";

  return { lever: winner.lever, gain: winner.gain, text };
}

// ---------------------------------------------------------------------------
// Farmer takeaway (rule-based, cautious language — never a guarantee)
// ---------------------------------------------------------------------------

function buildTakeaway(args: {
  spice: string;
  yieldPercent: number;
  yieldAssessment: Assessment;
  financialAssessment: Assessment;
  overallAssessment: Assessment;
  hasBenchmark: boolean;
  expectedMinYield: number | null;
  expectedMaxYield: number | null;
  profit: number;
  profitMargin: number;
  breakEvenPrice: number;
  sellingPricePerKg: number;
  breakEvenGapPerKg: number;
  processingCost: number;
  totalCost: number;
  opportunity: ImprovementOpportunity;
}): Takeaway {
  const {
    yieldPercent,
    yieldAssessment,
    financialAssessment,
    overallAssessment,
    hasBenchmark,
    expectedMinYield,
    expectedMaxYield,
    profit,
    breakEvenGapPerKg,
    processingCost,
    totalCost,
    opportunity,
  } = args;

  const headlines: Record<Assessment, string> = {
    JACKPOT: "An exceptional batch — strong yield and strong economics.",
    EXCELLENT: "A strong batch based on the entered values.",
    GOOD: "A healthy batch based on the entered values.",
    AVERAGE: "A modest batch — worth reviewing before repeating.",
    BAD: "A weak batch — review costs and pricing before repeating.",
    WORST_DEAL: "This batch looks unprofitable based on the entered values.",
    INVALID: "Profitability calculated — yield rating needs an expected range.",
  };

  let yieldLine: string;
  if (!hasBenchmark) {
    yieldLine = `Your yield is ${yieldPercent.toFixed(2)}%. Add your expected yield range to see how it compares.`;
  } else if (yieldAssessment === "JACKPOT" || yieldAssessment === "EXCELLENT") {
    yieldLine = `Your yield of ${yieldPercent.toFixed(2)}% is above the expected ${expectedMinYield}–${expectedMaxYield}% range.`;
  } else if (yieldAssessment === "GOOD") {
    yieldLine = `Your yield of ${yieldPercent.toFixed(2)}% is within the expected ${expectedMinYield}–${expectedMaxYield}% range.`;
  } else if (yieldAssessment === "AVERAGE") {
    yieldLine = `Your yield of ${yieldPercent.toFixed(2)}% is slightly below the expected ${expectedMinYield}–${expectedMaxYield}% range.`;
  } else {
    yieldLine = `Your yield of ${yieldPercent.toFixed(2)}% is well below the expected ${expectedMinYield}–${expectedMaxYield}% range.`;
  }

  let financeLine: string;
  if (profit < 0 || financialAssessment === "WORST_DEAL") {
    financeLine = `At the current selling price the batch does not cover its costs (${formatINR(breakEvenGapPerKg, 2)}/kg below break-even).`;
  } else if (financialAssessment === "BAD") {
    financeLine = `The selling price is only just above break-even (+${formatINR(breakEvenGapPerKg, 2)}/kg), leaving almost no margin.`;
  } else {
    financeLine = `Your selling price is ${formatINR(breakEvenGapPerKg, 2)}/kg above break-even, leaving an estimated profit of ${formatINR(profit)}.`;
  }

  const processingShare = totalCost > 0 ? (processingCost / totalCost) * 100 : 0;
  const watchLine =
    processingShare >= 30
      ? `Processing cost is responsible for ${processingShare.toFixed(0)}% of the total batch cost — the largest lever after yield.`
      : `Processing cost is ${processingShare.toFixed(0)}% of the total batch cost; raw material dominates this batch.`;

  const opportunityLine =
    opportunity.gain > 0
      ? `${opportunity.text} Estimated effect: about ${formatINR(opportunity.gain)} on profit.`
      : "At these values, none of the modelled changes improve profit — revisit the input prices.";

  return {
    headline: headlines[overallAssessment],
    yieldLine,
    financeLine,
    watchLine,
    opportunityLine,
  };
}

// ---------------------------------------------------------------------------
// Formatting (locale-aware, consistent decimals)
// ---------------------------------------------------------------------------

const inr0 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹70,000 or ₹1,366.67 when decimals=true. Handles negatives. */
export function formatINR(value: number, decimals: 0 | 2 = 0): string {
  if (!Number.isFinite(value)) return "—";
  return decimals === 2 ? inr2.format(value) : inr0.format(value);
}

/** 15.00% */
export function formatYieldPercent(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(2)}%`;
}

/** "1 : 6.67" */
export function formatRatio(ratioX: number): string {
  if (!Number.isFinite(ratioX)) return "—";
  return `1 : ${ratioX.toFixed(2)}`;
}
