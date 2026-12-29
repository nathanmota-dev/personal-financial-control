import type { DemoFixture } from "@/lib/demo/contracts";
import { createDemoCalendar } from "./calendar";
import { accounts } from "./fixture-data/accounts";
import { categories } from "./fixture-data/categories";
import { creditCardCharges } from "./fixture-data/credit-card-charges";
import { buildDemoInstallments } from "./fixture-data/credit-card-installments";
import { buildDemoCardLimits } from "./fixture-data/credit-card-limits";
import { financialGoalAllocations } from "./fixture-data/financial-goal-allocations";
import { financialGoals } from "./fixture-data/financial-goals";
import { investmentHoldings } from "./fixture-data/investment-holdings";
import { investmentPortfolio } from "./fixture-data/investment-portfolio";
import { investmentPositionSnapshots } from "./fixture-data/investment-position-snapshots";
import { investmentPurposeAllocations } from "./fixture-data/investment-purpose-allocations";
import { investmentPurposes } from "./fixture-data/investment-purposes";
import { monthlyBudgets } from "./fixture-data/monthly-budgets";
import { recurringTemplates } from "./fixture-data/recurring-templates";
import { transactions } from "./fixture-data/transactions";
import { transfers } from "./fixture-data/transfers";
export { accountIds,categoryIds,recurringIds } from "./fixture-data/support";

export function createDemoFixture(today: string): DemoFixture {
  const calendar = createDemoCalendar(today.slice(0, 7));
  const charges = creditCardCharges.map((row) => ({
    ...row, purchaseDate: calendar.date(row.purchaseDate), firstInvoiceMonth: calendar.month(row.firstInvoiceMonth),
  }));
  const installments = buildDemoInstallments(charges);

  return {
    categories,
    accounts,
    recurringTemplates: recurringTemplates.map((row) => ({
      ...row,
      startMonth: calendar.month(row.startMonth),
      lastGeneratedMonth: row.lastGeneratedMonth && calendar.month(row.lastGeneratedMonth),
    })),
    transactions: transactions.map((row) => ({
      ...row, transactionDate: calendar.date(row.transactionDate), competenceMonth: calendar.month(row.competenceMonth),
    })),
    transfers: transfers.map((row) => ({
      ...row, transferDate: calendar.date(row.transferDate), competenceMonth: calendar.month(row.competenceMonth),
    })),
    creditCardCharges: charges,
    creditCardInstallments: installments,
    creditCardLimits: buildDemoCardLimits(today, charges, installments),
    investmentPortfolio: investmentPortfolio.map((row) => ({ ...row, checkpointDate: calendar.date(row.checkpointDate) })),
    investmentHoldings: investmentHoldings.map((row) => ({ ...row, valueAsOf: calendar.date(row.valueAsOf) })),
    investmentPositionSnapshots: investmentPositionSnapshots.map((row) => ({ ...row, snapshotDate: calendar.date(row.snapshotDate) })),
    investmentPurposes,
    investmentPurposeAllocations: investmentPurposeAllocations.map((row) => ({ ...row, allocatedOn: calendar.date(row.allocatedOn) })),
    financialGoals: financialGoals.map((row) => ({ ...row, targetDate: row.targetDate && calendar.month(row.targetDate) })),
    financialGoalAllocations: financialGoalAllocations.map((row) => ({ ...row, occurredOn: calendar.date(row.occurredOn) })),
    monthlyBudgets: monthlyBudgets.map((row) => ({ ...row, competenceMonth: calendar.month(row.competenceMonth) })),
  };
}
