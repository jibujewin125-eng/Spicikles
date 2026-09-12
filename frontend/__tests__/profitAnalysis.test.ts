import { describe, it, expect } from "vitest";
import {
  analyzeProfitability,
  classifyYield,
  classifyFinancial,
  validateProfitInput,
  sumAdvancedCosts,
  formatINR,
  formatRatio,
  type ProfitAnalysisInput,
} from "@/lib/profitAnalysis";

const base: ProfitAnalysisInput = {
  spice: "black_pepper",
  rawWeight: 1000,
  processedWeight: 150,
  rawCostPerKg: 180,
  processingCost: 25000,
  sellingPricePerKg: 1900,
  expectedMinYield: 10,
  expectedMaxYield: 15,
};

describe("profitAnalysis engine", () => {
  it("normal batch: 1000 → 150 gives 1:6.67 and 15% yield", () => {
    const r = analyzeProfitability(base);
    expect(r.ratioX).toBeCloseTo(6.6667, 3);
    expect(r.yieldPercent).toBeCloseTo(15, 5);
    expect(r.yieldLossPercent).toBeCloseTo(85, 5);
    expect(r.rawMaterialCost).toBe(180000);
    expect(r.totalCost).toBe(205000);
    expect(r.revenue).toBe(285000);
    expect(r.profit).toBe(80000);
    expect(r.profitMargin).toBeCloseTo(28.07, 1);
    expect(r.effectiveCostPerProcessedKg).toBeCloseTo(1366.67, 1);
    expect(r.breakEvenPrice).toBeCloseTo(1366.67, 1);
    expect(r.profitPerProcessedKg).toBeCloseTo(533.33, 1);
  });

  it("excellent yield: 1000 → 170 classifies EXCELLENT", () => {
    const r = analyzeProfitability({ ...base, processedWeight: 170 });
    expect(r.yieldPercent).toBeCloseTo(17, 5);
    expect(r.yieldAssessment).toBe("EXCELLENT");
  });

  it("jackpot yield: 1000 → 190 classifies JACKPOT", () => {
    const r = analyzeProfitability({ ...base, processedWeight: 190 });
    expect(r.yieldPercent).toBeCloseTo(19, 5);
    expect(r.yieldAssessment).toBe("JACKPOT");
  });

  it("low yield: 1000 → 60 classifies BAD (exactly 60% of min)", () => {
    const r = analyzeProfitability({ ...base, processedWeight: 60 });
    expect(r.yieldPercent).toBeCloseTo(6, 5);
    expect(r.yieldAssessment).toBe("BAD");
  });

  it("very low yield: 1000 → 50 classifies WORST_DEAL", () => {
    const r = analyzeProfitability({ ...base, processedWeight: 50 });
    expect(r.yieldAssessment).toBe("WORST_DEAL");
    expect(r.overallAssessment).toBe("WORST_DEAL");
  });

  it("below-average yield: 1000 → 90 classifies AVERAGE", () => {
    const r = analyzeProfitability({ ...base, processedWeight: 90 });
    expect(r.yieldAssessment).toBe("AVERAGE");
  });

  it("exact benchmark minimum yields GOOD", () => {
    expect(classifyYield(10, 10, 15)).toBe("GOOD");
  });

  it("exact benchmark maximum yields GOOD", () => {
    expect(classifyYield(15, 10, 15)).toBe("GOOD");
  });

  it("jackpot threshold (max × 1.20) yields JACKPOT", () => {
    expect(classifyYield(18, 10, 15)).toBe("JACKPOT");
    expect(classifyYield(17.99, 10, 15)).toBe("EXCELLENT");
  });

  it("excellent threshold (max × 1.10) boundary", () => {
    expect(classifyYield(16.5, 10, 15)).toBe("EXCELLENT");
    expect(classifyYield(16.49, 10, 15)).toBe("GOOD");
  });

  it("no benchmark → yield INVALID but finance still computed", () => {
    const r = analyzeProfitability({
      ...base,
      expectedMinYield: null,
      expectedMaxYield: null,
    });
    expect(r.benchmarkProvided).toBe(false);
    expect(r.yieldAssessment).toBe("INVALID");
    expect(r.profit).toBe(80000);
    // strong finance without yield confirmation caps at EXCELLENT
    expect(r.overallAssessment).toBe("EXCELLENT");
  });

  it("jackpot overall needs strong yield + strong finance + comfort margin", () => {
    const r = analyzeProfitability({
      spice: "black_pepper",
      rawWeight: 1000,
      processedWeight: 200,
      rawCostPerKg: 100,
      processingCost: 10000,
      sellingPricePerKg: 1000,
      expectedMinYield: 10,
      expectedMaxYield: 15,
    });
    expect(r.yieldAssessment).toBe("JACKPOT");
    expect(r.financialAssessment).toBe("JACKPOT");
    expect(r.overallAssessment).toBe("JACKPOT");
    expect(r.profit).toBe(90000);
  });

  it("rejects raw = 0", () => {
    expect(validateProfitInput({ ...base, rawWeight: 0 }).length).toBeGreaterThan(0);
  });

  it("rejects processed = 0", () => {
    expect(validateProfitInput({ ...base, processedWeight: 0 }).length).toBeGreaterThan(0);
  });

  it("rejects processed > raw", () => {
    const issues = validateProfitInput({ ...base, processedWeight: 1200 });
    expect(issues.some((i) => i.field === "processedWeight")).toBe(true);
  });

  it("rejects negative values", () => {
    expect(validateProfitInput({ ...base, rawCostPerKg: -5 }).length).toBeGreaterThan(0);
    expect(validateProfitInput({ ...base, processingCost: -1 }).length).toBeGreaterThan(0);
    expect(validateProfitInput({ ...base, sellingPricePerKg: -1 }).length).toBeGreaterThan(0);
  });

  it("rejects NaN and Infinity", () => {
    expect(validateProfitInput({ ...base, rawWeight: NaN }).length).toBeGreaterThan(0);
    expect(validateProfitInput({ ...base, sellingPricePerKg: Infinity }).length).toBeGreaterThan(0);
  });

  it("rejects half-entered benchmark range", () => {
    const issues = validateProfitInput({ ...base, expectedMaxYield: null });
    expect(issues.some((i) => i.field === "expectedYield")).toBe(true);
  });

  it("rejects inverted benchmark range", () => {
    const issues = validateProfitInput({
      ...base,
      expectedMinYield: 20,
      expectedMaxYield: 15,
    });
    expect(issues.length).toBeGreaterThan(0);
  });

  it("engine throws on invalid input", () => {
    expect(() => analyzeProfitability({ ...base, rawWeight: 0 })).toThrow();
  });

  it("profitable batch is positive", () => {
    const r = analyzeProfitability(base);
    expect(r.profit).toBeGreaterThan(0);
    expect(r.financialAssessment).toBe("EXCELLENT");
  });

  it("selling price below break-even → WORST_DEAL with warning numbers", () => {
    const r = analyzeProfitability({ ...base, sellingPricePerKg: 1000 });
    expect(r.profit).toBeLessThan(0);
    expect(r.financialAssessment).toBe("WORST_DEAL");
    expect(r.overallAssessment).toBe("WORST_DEAL");
    expect(r.breakEvenGapPerKg).toBeLessThan(0);
  });

  it("selling price exactly at break-even → BAD (no profit)", () => {
    const breakEven = 205000 / 150; // totalCost / processedWeight
    const r = analyzeProfitability({ ...base, sellingPricePerKg: breakEven });
    expect(r.profit).toBeCloseTo(0, 5);
    expect(r.financialAssessment).toBe("BAD");
  });

  it("classifyFinancial: loss is WORST_DEAL", () => {
    expect(classifyFinancial(-100, -10, 5, 10)).toBe("WORST_DEAL");
  });

  it("advanced costs replace the lump sum", () => {
    const r = analyzeProfitability({
      ...base,
      processingCost: 999999,
      advancedCosts: { labour: 10000, drying: 8000, energy: 4000, transport: 2000, packaging: 1000 },
    });
    expect(r.processingCost).toBe(25000);
    expect(r.costBreakdown.map((c) => c.label)).toContain("Labour");
    expect(r.totalCost).toBe(205000);
  });

  it("sumAdvancedCosts treats missing entries as 0", () => {
    expect(sumAdvancedCosts(undefined)).toBe(0);
    expect(sumAdvancedCosts({ labour: 100 })).toBe(100);
  });

  it("scenarios are deterministic and include current as first row", () => {
    const a = analyzeProfitability(base);
    const b = analyzeProfitability(base);
    expect(a.scenarios).toEqual(b.scenarios);
    expect(a.scenarios[0].label).toBe("Current");
    expect(a.scenarios[0].profit).toBe(a.profit);
    expect(a.scenarios.length).toBe(6);
  });

  it("opportunity picks the strongest lever with a real number", () => {
    const r = analyzeProfitability(base);
    expect(["yield", "price", "cost"]).toContain(r.opportunity.lever);
    expect(Number.isFinite(r.opportunity.gain)).toBe(true);
    expect(r.takeaway.opportunityLine.length).toBeGreaterThan(0);
  });

  it("takeaway separates calculated facts from interpretation", () => {
    const r = analyzeProfitability(base);
    expect(r.takeaway.headline.length).toBeGreaterThan(0);
    expect(r.takeaway.yieldLine).toContain("15.00%");
    expect(r.takeaway.financeLine.length).toBeGreaterThan(0);
  });

  it("formats numbers consistently", () => {
    expect(formatINR(70000)).toBe("₹70,000");
    expect(formatRatio(6.6667)).toBe("1 : 6.67");
  });
});
