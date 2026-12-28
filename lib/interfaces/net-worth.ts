import type { BalanceSource } from "@/lib/interfaces/account-balance";
import type { InvestmentHistoryPeriod } from "@/lib/interfaces/investment-history";

export type NetWorthPoint = {
  month: string;
  /** Last day counted: the end of the month, or today in the current one. */
  endDate: string;
  /** Checking, savings and cash. */
  accountsCents: number;
  /** Null when there is no record of the investments in that month. */
  investmentsCents: number | null;
  /** Card invoices not paid on that day. */
  invoicesCents: number;
  /** Null when the investments are unknown, so a partial sum never passes for the whole. */
  totalCents: number | null;
};

export type NetWorthHistory = {
  /** Oldest month first, up to the current one. Empty without accounts, investments and invoices. */
  points: NetWorthPoint[];
  source: BalanceSource;
};

export type NetWorthBill = {
  accountId: string;
  invoiceMonth: string;
  dueDate: string;
  totalCents: number;
  /** Part of the statement that came from the invoice before it. */
  priorBalanceCents: number;
  /** When the bill was paid, for one marked paid without a recorded payment. */
  settledOn: string | null;
  payments: { date: string; amountCents: number }[];
};

export type NetWorthCardEntry = { accountId: string; invoiceMonth: string; date: string; amountCents: number };

export type NetWorthCards = { dueDays: ReadonlyMap<string, number>; bills: NetWorthBill[]; entries: NetWorthCardEntry[] };

export type NetWorthInvestments = {
  /** Value of the positions by month; a month before the first record is absent. */
  positions: ReadonlyMap<string, number>;
  hasPositions: boolean;
  /** Reserve kept by a manual checkpoint, outside the positions. Null at a date before the checkpoint. */
  reserveAt: ((date: string) => number | null) | null;
  /** Balance of the investment accounts, the only source when nothing else is recorded. */
  accountsAt: ((date: string) => number) | null;
  firstContributionDate: string | null;
};

export type NetWorthViewProps = { history: NetWorthHistory | null; loadError?: string };
export type NetWorthHeroProps = { points: NetWorthPoint[] };
export type NetWorthMethodProps = { source: BalanceSource };
export type NetWorthChartProps = { points: NetWorthPoint[]; period: InvestmentHistoryPeriod; onPeriodChange: (period: InvestmentHistoryPeriod) => void };
export type NetWorthChartPlotProps = { points: NetWorthPoint[] };
export type NetWorthMonthsProps = { points: NetWorthPoint[] };
export type NetWorthMonthRowProps = { point: NetWorthPoint; previous: NetWorthPoint | undefined };
