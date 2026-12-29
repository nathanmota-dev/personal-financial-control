"use client";

import { DashboardMonthResultBar } from "@/components/finance/dashboard-month-result-bar";
import { DashboardMonthResultLegend } from "@/components/finance/dashboard-month-result-legend";
import { buildDashboardMonthResult } from "@/lib/dashboard-month-result";
import type { DashboardMonthResultProps } from "@/lib/interfaces/dashboard-month-result";

export function DashboardMonthResult({ totals }: DashboardMonthResultProps) {
  const data = buildDashboardMonthResult(totals);
  return (
    <section aria-label="Resultado do mês">
      <DashboardMonthResultBar segments={data.segments} />
      <DashboardMonthResultLegend incomeCents={data.incomeCents} segments={data.segments} />
    </section>
  );
}
