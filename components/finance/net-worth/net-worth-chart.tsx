"use client";

import { DashboardCardIllustration } from "@/components/finance/dashboard-card-illustration";
import { InvestmentHistoryEmpty } from "@/components/finance/investment-history-empty";
import { InvestmentHistoryPeriodControl } from "@/components/finance/investment-history-period-control";
import type { NetWorthChartProps } from "@/lib/interfaces/net-worth";

import { NetWorthChartPlot } from "./net-worth-chart-plot";

export function NetWorthChart({ points, period, onPeriodChange }: NetWorthChartProps) {
  const known = points.filter((point) => point.totalCents !== null).length;
  return (
    <section aria-label="Patrimônio mês a mês" className="relative min-w-0 rounded-[20px] border border-border bg-card px-[22px] pt-5 pb-6">
      <DashboardCardIllustration src="/images/evolution-chart.webp" />
      <div className="flex flex-col gap-4 pr-16 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold leading-[25px] text-content-strong">Patrimônio mês a mês</h2>
          <p className="mt-1 text-xs text-content-muted">Valor no fim de cada mês. A linha começa quando há registro dos investimentos.</p>
        </div>
        <InvestmentHistoryPeriodControl value={period} onChange={onPeriodChange} />
      </div>
      {known < 2
        ? <InvestmentHistoryEmpty title="Histórico em formação" description="O gráfico aparece a partir do segundo mês com contas e investimentos registrados." />
        : <NetWorthChartPlot points={points} />}
    </section>
  );
}
