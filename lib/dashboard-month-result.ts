import type {
  DashboardMonthResultData,
  DashboardMonthResultKey,
  DashboardMonthResultSegment,
} from "@/lib/interfaces/dashboard-month-result";
import type { DashboardTotals } from "@/lib/interfaces/dashboard";

const SEGMENTS: { key: DashboardMonthResultKey; label: string; colorClassName: string }[] = [
  { key: "fixed", label: "Gastos fixos", colorClassName: "bg-chart-5" },
  { key: "variable", label: "Gastos variáveis", colorClassName: "bg-chart-1" },
  { key: "investments", label: "Aportes líquidos", colorClassName: "bg-chart-3" },
  { key: "free", label: "Saldo livre", colorClassName: "bg-success" },
];

function percentOf(cents: number, baseCents: number) {
  return baseCents > 0 ? Math.round((cents / baseCents) * 100) : null;
}

/** Splits the month's income into fixed, variable, investments and what is left. It is not the account balance. */
export function buildDashboardMonthResult(totals: DashboardTotals): DashboardMonthResultData {
  const amounts: Record<DashboardMonthResultKey, number> = {
    fixed: totals.fixedExpenseCents,
    // Uncategorized spending is subtracted from the free balance, so it counts as variable here.
    variable: totals.variableExpenseCents + totals.uncategorizedExpenseCents,
    investments: totals.netInvestmentFlowCents,
    free: totals.netResultCents,
  };
  const barCents = (key: DashboardMonthResultKey) => Math.max(0, amounts[key]);
  const barTotal = SEGMENTS.reduce((sum, { key }) => sum + barCents(key), 0);
  // When the spending passes the income the bar still fills the track, split proportionally.
  const base = Math.max(totals.incomeCents, barTotal);
  const segments: DashboardMonthResultSegment[] = SEGMENTS.map(({ key, label, colorClassName }) => ({
    key,
    label,
    amountCents: amounts[key],
    percent: percentOf(amounts[key], totals.incomeCents),
    width: base > 0 ? (barCents(key) / base) * 100 : 0,
    colorClassName,
  }));
  return {
    incomeCents: totals.incomeCents,
    freeCents: totals.netResultCents,
    freePercent: percentOf(totals.netResultCents, totals.incomeCents),
    segments,
  };
}
