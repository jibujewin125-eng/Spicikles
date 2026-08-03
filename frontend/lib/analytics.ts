import { api } from "./api";

export interface OverviewStat {
  label: string;
  value: string;
  change: string;
  up: boolean;
}

export interface CommodityRevenue {
  name: string;
  revenue: string;
  share: number;
  color: string;
}

export interface MarketTrend {
  commodity: string;
  price: string;
  change: string;
  up: boolean;
}

export interface MonthlyRevenue {
  month: string;
  value: number;
}

export interface AnalyticsOverview {
  total_revenue: number;
  total_revenue_formatted: string;
  change_percent: number;
  stats: OverviewStat[];
  commodity_breakdown: CommodityRevenue[];
  market_trends: MarketTrend[];
  monthly_revenue: MonthlyRevenue[];
  earnings_spark: number[];
  price_trend: number[];
}

export interface SalesSummary {
  this_month: string;
  last_month: string;
  best_month: string;
}

export interface AnalyticsApi {
  getOverview: () => Promise<AnalyticsOverview>;
  getSales: () => Promise<SalesSummary>;
}

export const analyticsApi: AnalyticsApi = {
  getOverview: () => api.get<AnalyticsOverview>("/analytics/overview"),
  getSales: () => api.get<SalesSummary>("/analytics/sales"),
};

export function monthOverMonthChange(monthly: MonthlyRevenue[]): number | null {
  if (monthly.length < 2) return null;
  const sorted = [...monthly].sort((a, b) => {
    const ma = parseInt(a.month.replace(/\D+/g, ""), 10) || 0;
    const mb = parseInt(b.month.replace(/\D+/g, ""), 10) || 0;
    return ma - mb;
  });
  const prev = sorted[sorted.length - 2].value;
  const last = sorted[sorted.length - 1].value;
  if (!prev) return null;
  return ((last - prev) / prev) * 100;
}
