"use client";

import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import Image from "next/image";

import { DashboardMonthResultBar } from "@/components/finance/dashboard-month-result-bar";
import { DashboardMonthResultLegend } from "@/components/finance/dashboard-month-result-legend";
import { DashboardCardsMoney } from "@/components/finance/dashboard-cards-money";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { buildDashboardMonthResult } from "@/lib/dashboard-month-result";
import type { DashboardMonthResultProps } from "@/lib/interfaces/dashboard-month-result";
import { cn } from "@/lib/utils";

export function DashboardMonthResult({ totals }: DashboardMonthResultProps) {
  const { protect } = useFinancialFormatter();
  const data = buildDashboardMonthResult(totals);
  const negative = data.freeCents < 0;
  const TrendIcon = negative ? ArrowDownRight : ArrowUpRight;
  // The coins sit over the middle of the green segment, which ends the bar.
  const freeWidth = data.segments.find((segment) => segment.key === "free")?.width ?? 0;
  return (
    <section aria-label="Resultado do mês" className="@container min-w-0 rounded-[20px] border border-border bg-card p-[23px] min-[100.0625rem]:p-5">
      <h2 className="text-sm font-semibold text-content-strong">Resultado do mês</h2>
      <div className="relative mt-4 flex items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <DashboardCardsMoney cents={data.freeCents} className={cn("block text-[36px] leading-[42px] font-bold", negative ? "text-destructive" : "text-content-strong")} />
          <span aria-hidden className="hidden h-10 w-px bg-border sm:block" />
          <div>
            {data.freePercent !== null && (
              <p className={cn("flex items-center gap-1.5 text-xs font-semibold", negative ? "text-destructive" : "text-success")}>
                <TrendIcon className="size-3.5" aria-hidden />
                {protect(`${data.freePercent}% da receita do mês`)}
              </p>
            )}
            <p className="text-xs text-content">receitas menos gastos e investimentos do mês, não o saldo da conta</p>
          </div>
        </div>
        <div aria-hidden className="absolute -top-11 hidden size-20 translate-x-1/2 @lg:block" style={{ right: `max(2.5rem, ${freeWidth / 2}%)` }}>
          <div className="absolute inset-x-1 -bottom-1 h-4 rounded-[50%] bg-black/50 blur-[7px]" />
          <Image src="/images/month-result-coins.webp" width={450} height={450} alt="" unoptimized className="relative h-full w-full object-contain" />
        </div>
      </div>
      <DashboardMonthResultBar segments={data.segments} />
      <DashboardMonthResultLegend incomeCents={data.incomeCents} segments={data.segments} />
    </section>
  );
}
