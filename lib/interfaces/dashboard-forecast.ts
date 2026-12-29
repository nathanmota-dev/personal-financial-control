import type { DashboardForecastSummary } from "@/lib/interfaces/dashboard";
import type { BalanceForecast, OpenBalanceForecast } from "@/lib/interfaces/balance-forecast";
import type { BankDataStatus } from "@/lib/interfaces/bank-data-status";
import type { OverdueBillsData } from "@/lib/interfaces/overdue-bills";

export type DashboardForecastData = {
  forecast: BalanceForecast;
  overdue: OverdueBillsData;
  bankStatus: BankDataStatus | null;
};

/** Variable spending of a usual month, from the closed months before it. An estimate, never part of the balance. */
export type VariableSpendingEstimate = {
  /** Null without a closed month with entries. */
  monthlyAverageCents: number | null;
  monthCount: number;
  /** Already spent in the month shown. */
  spentCents: number;
  /** What is left of the average, never negative. */
  remainingCents: number;
};

export type DashboardForecastProps = DashboardForecastSummary & { variable: VariableSpendingEstimate };
export type DashboardForecastPartsProps = { forecast: OpenBalanceForecast };
export type DashboardForecastNotesProps = { month: string; forecast: OpenBalanceForecast; variable: VariableSpendingEstimate };
export type DashboardForecastPart = { key: string; label: string; amountCents: number; sign: "" | "+" | "−" | "="; colorClassName: string | null };
