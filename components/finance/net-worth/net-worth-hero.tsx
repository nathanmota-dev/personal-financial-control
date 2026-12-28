"use client";

import { ArrowUpDown, CreditCard, Landmark, Wallet } from "lucide-react";

import { DashboardCardIllustration } from "@/components/finance/dashboard-card-illustration";
import { DashboardCardsMoney } from "@/components/finance/dashboard-cards-money";
import { StatGrid } from "@/components/finance/ds/stat-grid";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { formatDateLabel, formatMonthLabel } from "@/lib/finance-ui";
import type { NetWorthHeroProps } from "@/lib/interfaces/net-worth";
import { netWorthChange } from "@/lib/net-worth";
import { cn } from "@/lib/utils";

export function NetWorthHero({ points }: NetWorthHeroProps) {
  const { formatCurrency, formatCurrencyText } = useFinancialFormatter();
  const current = points[points.length - 1];
  const previous = points[points.length - 2];
  const change = netWorthChange(current, previous);
  const isPartial = current.totalCents === null;
  const amountCents = current.totalCents ?? current.accountsCents - current.invoicesCents;
  const stats = [
    { label: "Contas", value: formatCurrency(current.accountsCents), hint: "Corrente, poupança e dinheiro", icon: Wallet, className: current.accountsCents < 0 ? "text-destructive" : undefined },
    { label: "Investimentos", value: current.investmentsCents === null ? "Sem dados" : formatCurrency(current.investmentsCents), hint: "Com a reserva incluída", icon: Landmark },
    { label: "Faturas em aberto", value: `− ${formatCurrencyText(current.invoicesCents)}`, hint: "Ainda não pagas", icon: CreditCard },
    { label: "No mês", value: change === null ? "Sem comparação" : formatCurrency(change), hint: previous ? `Desde o fim de ${formatMonthLabel(previous.month)}` : "Primeiro mês com dados", icon: ArrowUpDown, className: change === null ? undefined : change < 0 ? "text-destructive" : "text-success" },
  ];
  return (
    <section aria-label="Patrimônio líquido" className="@container relative min-w-0 rounded-[20px] border border-border bg-card p-[23px] min-[100.0625rem]:p-5">
      <DashboardCardIllustration src="/images/net-worth-coins.webp" className="top-4 right-6 size-[72px] @md:size-[96px]" />
      <h2 className="pr-24 text-sm font-semibold text-content-strong">{isPartial ? "Contas menos faturas" : "Patrimônio líquido"}</h2>
      <DashboardCardsMoney cents={amountCents} className={cn("mt-4 block pr-20 text-[36px] leading-[42px] font-bold @md:text-[48px] @md:leading-[52px]", amountCents < 0 ? "text-destructive" : "text-content-strong")} />
      <p className="mt-2 pr-24 text-xs text-content">{isPartial ? "Os investimentos ainda não têm um valor registrado, por isso ficam de fora." : `Valor em ${formatDateLabel(current.endDate)}`}</p>
      <StatGrid stats={stats} />
    </section>
  );
}
