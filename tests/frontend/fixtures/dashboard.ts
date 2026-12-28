import fixtures from "./finance.json";
import { buildDashboardChartSummary, buildDashboardComparisons } from "@/lib/dashboard-comparisons";
import { selectDashboardTopExpenses } from "@/lib/dashboard-aggregation";
import type { OpenBalanceForecast } from "@/lib/interfaces/balance-forecast";
import type { DashboardForecastData } from "@/lib/interfaces/dashboard-forecast";
import type { DashboardData, DashboardExpense } from "@/lib/interfaces/dashboard";

const dashboard = { ...fixtures.dashboard, hasMovements: true };
const evolution = fixtures.evolution.map((item) => ({ ...item, hasMovements: true }));
const previous = evolution[0];
const comparisons = buildDashboardComparisons(dashboard, previous);
export const dashboardFixture: DashboardData = {
  dashboard: dashboard as DashboardData["dashboard"], previous, evolution, comparisons,
  chartSummary: buildDashboardChartSummary(evolution, comparisons.netResultCents),
  categorySpending: fixtures.spending,
  expenses: selectDashboardTopExpenses(fixtures.expenses.map((expense) => ({ ...expense, competenceMonth: "2026-07" })) as DashboardExpense[]),
  investmentOverview: fixtures.overview as DashboardData["investmentOverview"],
  cards: [],
  bills: { today: "2026-07-11", daysLeft: 20, paidCount: 0, totalCount: 0, bills: [] },
  variableEstimate: { monthlyAverageCents: null, monthCount: 0, spentCents: 0, remainingCents: 0 },
  housing: { totalCents: 0, incomeCents: 0, sharePercent: null, items: [] },
};

export const openForecastFixture: OpenBalanceForecast = {
  state: "open", today: "2026-07-16", endDate: "2026-07-31", currentCents: 500_000, incomeCents: 120_000, billsCents: 80_000,
  invoicesCents: 150_000, otherCents: 0, finalCents: 390_000, excludedInvestmentCents: 0,
  source: { accountCount: 1, bankAccountCount: 0, collectedAt: null },
};
export const dashboardForecastFixture: DashboardForecastData = { forecast: openForecastFixture, overdue: { bills: [], invoices: [] }, bankStatus: null };
