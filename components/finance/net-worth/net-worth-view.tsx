"use client";

import { useState } from "react";

import { FinanceEmptyState } from "@/components/finance/empty-state";
import { ErrorPanel } from "@/components/finance/error-panel";
import { PageHeader } from "@/components/finance/page-header";
import type { InvestmentHistoryPeriod } from "@/lib/interfaces/investment-history";
import type { NetWorthViewProps } from "@/lib/interfaces/net-worth";
import { sliceNetWorth } from "@/lib/net-worth";

import { NetWorthChart } from "./net-worth-chart";
import { NetWorthHero } from "./net-worth-hero";
import { NetWorthMethod } from "./net-worth-method";
import { NetWorthMonths } from "./net-worth-months";

export function NetWorthView({ history, loadError }: NetWorthViewProps) {
  const [period, setPeriod] = useState<InvestmentHistoryPeriod>("12m");
  const points = history?.points ?? [];
  const visible = sliceNetWorth(points, period);
  return (
    <div className="space-y-6 min-[100.0625rem]:space-y-5">
      <PageHeader title="Patrimônio líquido" description="Tudo o que você tem, menos o que deve no cartão, mês a mês." />
      {loadError || !history ? (
        <ErrorPanel title="Patrimônio indisponível" message={loadError ?? "Não foi possível carregar o patrimônio agora."} />
      ) : points.length ? (
        <>
          <div className="grid gap-6 min-[100.0625rem]:gap-5 xl:grid-cols-[minmax(0,704fr)_minmax(0,390fr)]">
            <NetWorthHero points={points} />
            <NetWorthMethod source={history.source} />
          </div>
          <NetWorthChart points={visible} period={period} onPeriodChange={setPeriod} />
          <NetWorthMonths points={visible} />
        </>
      ) : (
        <section aria-label="Patrimônio líquido" className="rounded-[20px] border border-border bg-card p-[23px]">
          <FinanceEmptyState title="Nada para somar ainda" description="Cadastre uma conta em Configurações para acompanhar o patrimônio." />
        </section>
      )}
    </div>
  );
}
