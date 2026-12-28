"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { describeVariableEstimate } from "@/lib/dashboard-forecast";
import type { DashboardForecastNotesProps } from "@/lib/interfaces/dashboard-forecast";
import { cn } from "@/lib/utils";
import { formatReadingDate } from "@/lib/utils/bank-reading";

/** Where the starting balance comes from, and what the forecast leaves out on purpose. */
export function DashboardForecastNotes({ month, forecast, variable }: DashboardForecastNotesProps) {
  const { formatCurrencyText } = useFinancialFormatter();
  const { source, excludedInvestmentCents } = forecast;
  const estimate = describeVariableEstimate(variable, month === forecast.today.slice(0, 7), formatCurrencyText);
  return (
    <ul className="mt-5 space-y-1.5 border-t border-border pt-4 text-xs leading-5 text-content">
      <li>
        {source.collectedAt
          ? `Parte do saldo do banco de ${formatReadingDate(source.collectedAt)}, mais o que foi lançado depois.`
          : "Parte do saldo calculado pelos lançamentos do app."}
        {source.collectedAt && source.bankAccountCount < source.accountCount ? <span> As contas sem leitura do banco usam o saldo do app.</span> : null}
      </li>
      <li>A reserva e os investimentos ficam de fora.</li>
      {excludedInvestmentCents > 0 ? <li>{`Aportes programados não descontados: ${formatCurrencyText(excludedInvestmentCents)}.`}</li> : null}
      <li>
        <span className={cn(estimate.isSeparate && "font-semibold text-content-strong")}>{estimate.text}</span>
        {estimate.isSeparate ? <span> Não está descontada do saldo previsto. O que for no cartão só sai na fatura.</span> : null}
      </li>
    </ul>
  );
}
