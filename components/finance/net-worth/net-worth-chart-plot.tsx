"use client";

import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { InvestmentChartTooltipContent } from "@/components/finance/investment-chart-tooltip-content";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip } from "@/components/ui/chart";
import type { NetWorthChartPlotProps } from "@/lib/interfaces/net-worth";
import { INVESTMENT_CHART_MARGIN, investmentMonthAxisProps, investmentValueAxisProps } from "@/lib/utils/components/investment-chart";
import { formatAxisCurrency } from "@/lib/utils/components/investment-growth-chart";

const CONFIG = {
  total: { label: "Patrimônio líquido", color: "var(--chart-1)" },
  investments: { label: "Investimentos", color: "var(--chart-4)" },
  accounts: { label: "Contas", color: "var(--chart-2)" },
};

const reais = (cents: number | null) => cents === null ? null : cents / 100;

export function NetWorthChartPlot({ points }: NetWorthChartPlotProps) {
  const { formatCurrency, hidden } = useFinancialFormatter();
  const data = points.map((point) => ({ month: point.month, total: reais(point.totalCents), investments: reais(point.investmentsCents), accounts: reais(point.accountsCents) }));
  return (
    <ChartContainer className="mt-5 h-[320px] w-full rounded-xl bg-[var(--chart-surface)] min-[100.0625rem]:h-[280px]" config={CONFIG}>
      <ComposedChart data={data} margin={INVESTMENT_CHART_MARGIN}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis {...investmentMonthAxisProps} minTickGap={26} />
        <YAxis {...investmentValueAxisProps} hide={hidden} width={72} tickFormatter={(value) => formatAxisCurrency(Number(value))} />
        <ChartTooltip content={<InvestmentChartTooltipContent renderValue={(value) => formatCurrency(Math.round(value * 100))} />} />
        <ChartLegend content={<ChartLegendContent className="text-[11px] text-content" />} />
        <Area type="linear" dataKey="total" name="Patrimônio líquido" fill="var(--color-total)" fillOpacity={0.18} stroke="var(--color-total)" strokeWidth={3} connectNulls={false} isAnimationActive={false} />
        <Line type="linear" dataKey="investments" name="Investimentos" stroke="var(--color-investments)" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
        <Line type="linear" dataKey="accounts" name="Contas" stroke="var(--color-accounts)" strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ChartContainer>
  );
}
