import type { DashboardMonth, DashboardTotals } from "@/lib/interfaces/dashboard";
import type { VariableSpendingEstimate } from "@/lib/interfaces/dashboard-forecast";

const ESTIMATE_MONTHS = 3;

/** Uncategorized spending counts as variable, as in the month result. */
function variableCents(totals: DashboardTotals) {
  return totals.variableExpenseCents + totals.uncategorizedExpenseCents;
}

/** Average of the last closed months with entries. `evolution` ends in the month shown; only months before `today` are closed. */
export function estimateVariableSpending(evolution: DashboardMonth[], today: string): VariableSpendingEstimate {
  const current = evolution.at(-1);
  const closed = evolution
    .filter((item) => item !== current && item.hasMovements && item.competenceMonth < today.slice(0, 7))
    .slice(-ESTIMATE_MONTHS);
  const spentCents = current ? variableCents(current.totals) : 0;
  if (!closed.length) return { monthlyAverageCents: null, monthCount: 0, spentCents, remainingCents: 0 };
  const monthlyAverageCents = Math.max(0, Math.round(closed.reduce((total, item) => total + variableCents(item.totals), 0) / closed.length));
  return { monthlyAverageCents, monthCount: closed.length, spentCents, remainingCents: Math.max(0, monthlyAverageCents - spentCents) };
}
