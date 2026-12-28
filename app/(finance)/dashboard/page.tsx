import { requirePageSession } from "@/lib/auth/server";

import { BankDataStatusNotice } from "@/components/finance/bank-data-status-notice";
import { DashboardActions } from "@/components/finance/dashboard-actions";
import { DashboardCharts } from "@/components/finance/dashboard-charts";
import { DashboardMonthResult } from "@/components/finance/dashboard-month-result";
import { OverdueBillsNotice } from "@/components/finance/overdue-bills-notice";
import { isValidMonth } from "@/lib/finance-ui";
import type { DashboardPageProps } from "@/lib/interfaces/dashboard";
import { getDashboardData } from "@/lib/server/dashboard";
import { getDashboardForecast } from "@/lib/server/dashboard-forecast";
import { getFinanceDefaultMonth } from "@/lib/server/runtime";
import { DashboardDetails } from "@/components/finance/dashboard-details";

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  await requirePageSession();
  const params = await searchParams;
  const monthParam =
    typeof params.month === "string" ? params.month : undefined;
  const month = isValidMonth(monthParam)
    ? monthParam
    : getFinanceDefaultMonth();
  const [resolved, ahead] = await Promise.all([getDashboardData(month), getDashboardForecast(month)]);

  return (
    <div className="dashboard-page space-y-6 min-[100.0625rem]:space-y-5">
      <header className="flex min-h-[104px] flex-wrap items-start justify-between gap-4 pt-[17px] min-[100.0625rem]:min-h-[76px] min-[100.0625rem]:pt-0">
        <div>
          <h1 className="text-[35px] leading-[44px] font-semibold tracking-[-1px]">
            Visão mensal
          </h1>
          <p className="mt-2 text-xs text-content">
            Acompanhe o saldo previsto, as contas a pagar e o resultado do mês.
          </p>
        </div>
        <div className="pt-[5px]">
          <DashboardActions month={month} />
        </div>
      </header>

      {ahead.bankStatus ? <BankDataStatusNotice status={ahead.bankStatus} /> : null}
      <OverdueBillsNotice data={ahead.overdue} />

      <DashboardDetails
        forecast={ahead.forecast}
        variableEstimate={resolved.variableEstimate}
        cards={resolved.cards}
        bills={resolved.bills}
        housing={resolved.housing}
        month={month}
        investmentOverview={resolved.investmentOverview}
      />

      <DashboardMonthResult totals={resolved.dashboard.totals} />

      <DashboardCharts
        evolution={resolved.evolution.map((item) => ({
          month: new Date(`${item.competenceMonth}-01T12:00:00`)
            .toLocaleDateString("pt-BR", { month: "short" })
            .replace(".", ""),
          income: item.totals.incomeCents / 100,
          expenses:
            (item.totals.fixedExpenseCents +
              item.totals.variableExpenseCents +
              item.totals.uncategorizedExpenseCents) /
            100,
          investments: item.totals.netInvestmentFlowCents / 100,
          net: item.totals.netResultCents / 100,
        }))}
        summary={resolved.chartSummary}
        categorySpending={resolved.categorySpending}
      />
    </div>
  );
}
