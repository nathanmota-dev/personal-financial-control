import type { DashboardTotals } from "@/lib/interfaces/dashboard";

export type DashboardMonthResultKey = "fixed" | "variable" | "investments" | "free";

export type DashboardMonthResultSegment = {
  key: DashboardMonthResultKey;
  label: string;
  /** Signed amount shown in the legend. */
  amountCents: number;
  /** Share of the income, in percent (null without income). */
  percent: number | null;
  /** Width of the bar segment, 0–100. */
  width: number;
  /** Tailwind background class of the bar segment and legend dot. */
  colorClassName: string;
};

export type DashboardMonthResultData = {
  incomeCents: number;
  freeCents: number;
  /** Free balance as a percent of the income (null without income). */
  freePercent: number | null;
  segments: DashboardMonthResultSegment[];
};

export type DashboardMonthResultProps = { totals: DashboardTotals };

export type DashboardMonthResultBarProps = { segments: DashboardMonthResultSegment[] };

export type DashboardMonthResultLegendProps = {
  incomeCents: number;
  segments: DashboardMonthResultSegment[];
};
