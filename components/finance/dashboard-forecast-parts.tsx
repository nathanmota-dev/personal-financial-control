"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { buildForecastParts } from "@/lib/dashboard-forecast";
import type { DashboardForecastPartsProps } from "@/lib/interfaces/dashboard-forecast";
import { cn } from "@/lib/utils";

export function DashboardForecastParts({ forecast }: DashboardForecastPartsProps) {
  const { formatCurrency } = useFinancialFormatter();
  const parts = buildForecastParts(forecast);
  return (
    <dl className={cn("mt-6 grid grid-cols-2 gap-x-6 gap-y-4", parts.length > 4 ? "@xl:grid-cols-5" : "@xl:grid-cols-4")}>
      {parts.map((part) => (
        <div key={part.key} className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-content">
            {part.colorClassName ? <span aria-hidden className={cn("size-2 shrink-0 rounded-full", part.colorClassName)} /> : null}
            {part.label}
          </dt>
          <dd className="mt-1 text-[15px] font-semibold tabular-nums text-content-strong">
            {part.sign ? `${part.sign} ` : null}
            {formatCurrency(part.amountCents)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
