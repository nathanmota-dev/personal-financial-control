import type { OpenBalanceForecast } from "@/lib/interfaces/balance-forecast";
import type { DashboardForecastPart, VariableSpendingEstimate } from "@/lib/interfaces/dashboard-forecast";

/** The parts of the forecast in the order they are added up. "Outros agendados" only shows when there is something in it. */
export function buildForecastParts(forecast: OpenBalanceForecast): DashboardForecastPart[] {
  const parts: DashboardForecastPart[] = [
    { key: "current", label: "Saldo hoje", amountCents: forecast.currentCents, sign: "", colorClassName: null },
    { key: "income", label: "A receber", amountCents: forecast.incomeCents, sign: "+", colorClassName: "bg-success" },
    { key: "bills", label: "Contas fixas", amountCents: forecast.billsCents, sign: "−", colorClassName: "bg-chart-5" },
    { key: "invoices", label: "Faturas", amountCents: forecast.invoicesCents, sign: "−", colorClassName: "bg-chart-1" },
  ];
  if (forecast.otherCents) {
    parts.push({ key: "other", label: "Outros agendados", amountCents: Math.abs(forecast.otherCents), sign: forecast.otherCents < 0 ? "−" : "+", colorClassName: "bg-chart-3" });
  }
  return parts;
}

/** The usual variable spending as a sentence of its own. `isSeparate` marks an amount that the forecast does not have. */
export function describeVariableEstimate(variable: VariableSpendingEstimate, isCurrentMonth: boolean, formatCurrency: (cents: number) => string) {
  const { monthlyAverageCents, spentCents, remainingCents } = variable;
  if (monthlyAverageCents === null) return { isSeparate: false, text: "Sem meses anteriores para estimar os gastos variáveis." };
  if (!isCurrentMonth) return { isSeparate: true, text: `Estimativa à parte: cerca de ${formatCurrency(monthlyAverageCents)} por mês em gastos variáveis.` };
  if (spentCents > monthlyAverageCents) return { isSeparate: false, text: `Os gastos variáveis já passaram da média dos últimos meses (${formatCurrency(monthlyAverageCents)}).` };
  return { isSeparate: true, text: `Estimativa à parte: cerca de ${formatCurrency(remainingCents)} em gastos variáveis até o fim do mês.` };
}
