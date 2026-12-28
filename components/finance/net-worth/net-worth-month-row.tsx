"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { formatMonthLabel } from "@/lib/finance-ui";
import type { NetWorthMonthRowProps } from "@/lib/interfaces/net-worth";
import { netWorthChange } from "@/lib/net-worth";
import { cn } from "@/lib/utils";

export function NetWorthMonthRow({ point, previous }: NetWorthMonthRowProps) {
  const { formatCurrency, formatCurrencyText } = useFinancialFormatter();
  const change = netWorthChange(point, previous);
  const parts = [
    { label: "Contas", value: formatCurrency(point.accountsCents) },
    { label: "Investimentos", value: point.investmentsCents === null ? "Sem dados de investimento" : formatCurrency(point.investmentsCents) },
    { label: "Faturas", value: `− ${formatCurrencyText(point.invoicesCents)}` },
  ];
  return (
    <li aria-label={formatMonthLabel(point.month)} className="grid gap-x-4 gap-y-3 py-3.5 text-[13px] @2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,3fr)_minmax(0,1.2fr)] @2xl:items-center">
      <p className="font-semibold text-content-strong">{formatMonthLabel(point.month)}</p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 @sm:grid-cols-3">
        {parts.map((part) => (
          <div key={part.label} className="flex items-baseline justify-between gap-3 @sm:block">
            <dt className="text-xs text-content">{part.label}</dt>
            <dd className="tabular-nums text-content-strong">{part.value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-baseline justify-between gap-3 @2xl:block @2xl:text-right">
        <p className="text-xs text-content @2xl:sr-only">Patrimônio líquido</p>
        <div className="text-right">
          <p className={cn("font-semibold tabular-nums text-content-strong", point.totalCents !== null && point.totalCents < 0 && "text-destructive")}>{point.totalCents === null ? "Sem total" : formatCurrency(point.totalCents)}</p>
          {change === null ? null : <p className={cn("text-xs tabular-nums", change < 0 ? "text-destructive" : "text-success")}>{`${change > 0 ? "+" : ""}${formatCurrencyText(change)}`}</p>}
        </div>
      </div>
    </li>
  );
}
