"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import type { DashboardMonthResultLegendProps } from "@/lib/interfaces/dashboard-month-result";
import { cn } from "@/lib/utils";

export function DashboardMonthResultLegend({ incomeCents, segments }: DashboardMonthResultLegendProps) {
  const { formatCurrency, protect } = useFinancialFormatter();
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-2 gap-y-4 @md:grid-cols-3 @xl:grid-cols-[minmax(0,0.8fr)_repeat(4,minmax(0,1fr))] @3xl:gap-x-6">
      <div>
        <dt className="text-xs text-content">Receitas</dt>
        <dd className="mt-1 text-[13px] @min-[40rem]:text-sm @3xl:text-[15px] font-semibold text-content-strong">{formatCurrency(incomeCents)}</dd>
      </div>
      {segments.map((segment) => (
        <div key={segment.key}>
          <dt className="flex items-center gap-1.5 text-xs text-content">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", segment.colorClassName)} />
            {segment.key === "free" ? `= ${segment.label}` : segment.label}
          </dt>
          <dd className="mt-1 text-[13px] @min-[40rem]:text-sm @3xl:text-[15px] font-semibold text-content-strong">
            <span className="inline-block">
              {segment.key === "free" ? null : segment.amountCents < 0 ? "+\u00a0" : "−\u00a0"}
              {formatCurrency(segment.key === "free" ? segment.amountCents : Math.abs(segment.amountCents))}
            </span>
            {segment.percent !== null && <span className="ml-1 inline-block text-[11px] font-normal text-content-subtle">{protect(`${segment.percent}%`)}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
