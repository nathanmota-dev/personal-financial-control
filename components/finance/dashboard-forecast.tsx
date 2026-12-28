"use client";

import Image from "next/image";

import { DashboardCardsMoney } from "@/components/finance/dashboard-cards-money";
import { DashboardForecastNotes } from "@/components/finance/dashboard-forecast-notes";
import { DashboardForecastParts } from "@/components/finance/dashboard-forecast-parts";
import { FinanceEmptyState } from "@/components/finance/empty-state";
import { formatDateLabel, formatMonthLabel } from "@/lib/finance-ui";
import type { EmptyBalanceForecast } from "@/lib/interfaces/balance-forecast";
import type { DashboardForecastProps } from "@/lib/interfaces/dashboard-forecast";
import { cn } from "@/lib/utils";

const EMPTY_STATES: Record<EmptyBalanceForecast["state"], { title: string; description: string }> = {
  no_accounts: { title: "Nenhuma conta para somar", description: "Cadastre uma conta corrente ou dinheiro para ver o saldo previsto." },
  no_history: { title: "Sem lançamentos até este mês", description: "O app não tem lançamentos até o fim deste mês, por isso não mostra um saldo." },
  too_far: { title: "Mês distante demais", description: "A previsão vai até um ano à frente. Escolha um mês mais próximo." },
};

export function DashboardForecast({ month, forecast, variable }: DashboardForecastProps) {
  const isClosed = forecast.state === "closed";
  const title = isClosed ? `Saldo no fim de ${formatMonthLabel(month)}` : "Saldo previsto";
  const amountCents = forecast.state === "open" ? forecast.finalCents : forecast.state === "closed" ? forecast.balanceCents : null;
  return (
    <section aria-label={title} className="@container min-w-0 rounded-[20px] border border-border bg-card p-[23px] min-[100.0625rem]:p-5">
      <h2 className="text-sm font-semibold text-content-strong">{title}</h2>
      {amountCents === null || forecast.state === "no_accounts" || forecast.state === "no_history" || forecast.state === "too_far" ? (
        <div className="mt-4">
          <FinanceEmptyState {...EMPTY_STATES[forecast.state as EmptyBalanceForecast["state"]]} />
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <DashboardCardsMoney cents={amountCents} className={cn("block text-[36px] leading-[42px] font-bold @md:text-[48px] @md:leading-[52px]", amountCents < 0 ? "text-destructive" : "text-content-strong")} />
              <span aria-hidden className="hidden h-10 w-px bg-border @xl:block" />
              <p className="text-xs leading-5 text-content">
                {isClosed ? "saldo das contas pelo que foi lançado até o último dia do mês" : `quanto deve sobrar em ${formatDateLabel(forecast.endDate)}`}
              </p>
            </div>
            <div aria-hidden className="relative -mt-12 -mr-2 size-24 shrink-0">
              <div className="absolute inset-x-2 -bottom-1 h-4 rounded-[50%] bg-black/50 blur-[7px]" />
              <Image src="/images/balance-wallet.webp" width={450} height={450} alt="" unoptimized className="relative size-full -rotate-[24deg] skew-x-[-8deg] object-contain" />
            </div>
          </div>
          {forecast.state === "open" ? (
            <>
              <DashboardForecastParts forecast={forecast} />
              <DashboardForecastNotes month={month} forecast={forecast} variable={variable} />
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
