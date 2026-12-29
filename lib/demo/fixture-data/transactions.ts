import type { DemoFixture } from "@/lib/demo/contracts";
import { addMonthsToMonth, buildDateInMonth } from "@/lib/utils/finance-month";
import { DEMO_REFERENCE_MONTH } from "../constants";
import { recurringTemplates } from "./recurring-templates";
import { housingExtraTransactions, id, investmentTransactions, investmentWithdrawal, rentTransactions, recurringIds, salaryTransactions, upcomingBillTransactions, utilityTransactions, variableTransactions } from "./support";

const upcomingTransactions: DemoFixture["transactions"] = [1, 2, 3].flatMap((offset) => {
  const competenceMonth = addMonthsToMonth(DEMO_REFERENCE_MONTH, offset);
  return recurringTemplates.filter((template) => Object.values(recurringIds).some((id) => id === template.id))
    .map((template, index) => ({
      id: id("c0000000-0000-4000-8012", offset * 100 + index),
      accountId: template.accountId,
      categoryId: template.categoryId,
      recurringTemplateId: template.id,
      type: template.type,
      status: "pending" as const,
      amountCents: template.amountCents,
      transactionDate: buildDateInMonth(competenceMonth, template.dayOfMonth),
      competenceMonth,
      description: template.description,
      isIncludedInInvestmentCheckpoint: false,
    }));
});

export const transactions: DemoFixture["transactions"] = [
    ...salaryTransactions,
    ...rentTransactions,
    ...housingExtraTransactions,
    ...utilityTransactions,
    ...upcomingBillTransactions,
    ...investmentTransactions,
    ...variableTransactions,
    investmentWithdrawal,
    ...upcomingTransactions,
  ];
