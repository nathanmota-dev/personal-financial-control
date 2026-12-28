import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getFinanceDatabase, type AppDb } from "@/lib/db";
import { accounts } from "@/lib/db/schema";
import { isValidMonth } from "@/lib/finance-ui";
import type { SpendingCapacity } from "@/lib/interfaces/spending-capacity";
import { getBalanceForecast } from "@/lib/server/balance-forecast";
import { getBudgetOverview } from "@/lib/server/budgets";
import { getProjectedBalance, projectionDefaults } from "@/lib/server/projected-balance";
import { listOpenInvoices } from "@/lib/server/projected-balance/card-invoices";
import { getFinanceToday } from "@/lib/server/runtime";

export const spendingCapacityInputSchema = z.object({
  competenceMonth: z.string().refine(isValidMonth, "Use YYYY-MM.").optional(),
  minimumReserveCents: z.number().int().min(0).optional(),
});

export type SpendingCapacityInput = z.infer<typeof spendingCapacityInputSchema>;

/**
 * Composes the projected balance, the forecast of the dashboard, the budget and the card invoices of the month. It adds no rule of its own:
 * every number comes from the function the matching page uses, so the answer matches what the screens show.
 */
export async function getSpendingCapacity(input: SpendingCapacityInput = {}, database?: AppDb): Promise<SpendingCapacity> {
  const db = database ?? await getFinanceDatabase();
  const today = getFinanceToday();
  const month = input.competenceMonth ?? today.slice(0, 7);
  const cards = await db.query.accounts.findMany({ where: and(eq(accounts.type, "credit"), eq(accounts.isArchived, false)) });
  const [projection, forecast, budget, invoices] = await Promise.all([
    getProjectedBalance({ ...projectionDefaults, period: "next_income", startDate: today, today, minimumReserveCents: input.minimumReserveCents ?? 0 }, db),
    getBalanceForecast(month, today, db),
    getBudgetOverview(month, db),
    listOpenInvoices(db, month, cards),
  ]);
  const { summary } = projection;
  const limited = budget.rows.filter((row) => row.limit);
  const items = invoices.map((invoice) => ({
    accountName: String(invoice.metadata?.accountName ?? ""), invoiceMonth: month, openAmountCents: invoice.amountCents,
    dueDate: invoice.date, isEstimate: invoice.metadata?.entryCount !== undefined,
  }));
  return {
    today, month,
    projection: {
      status: summary.status, endDate: summary.endDate, balanceNowCents: summary.currentBalanceCents,
      minimumProjectedBalanceCents: summary.minimumProjectedBalanceCents,
      minimumProjectedBalanceDate: summary.minimumProjectedBalanceDate,
      finalProjectedBalanceCents: summary.finalProjectedBalanceCents,
      availablePerDayCents: summary.availablePerDayCents, nextIncomeDate: summary.nextIncomeDate,
      firstNegativeDate: summary.firstNegativeDate, alerts: summary.alerts.map((alert) => alert.message),
    },
    forecast,
    budget: {
      limitTotalCents: limited.reduce((sum, row) => sum + (row.limit?.amountCents ?? 0), 0),
      committedCents: budget.committedCents,
      overBudget: limited.filter((row) => row.state === "reached" && row.remainingCents !== null && row.remainingCents <= 0)
        .map((row) => ({ categoryName: row.categoryName, limitCents: row.limit!.amountCents, committedCents: row.committedCents })),
    },
    invoices: { totalOpenCents: items.reduce((sum, item) => sum + item.openAmountCents, 0), items },
  };
}
