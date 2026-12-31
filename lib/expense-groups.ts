import type { CategoryGroup } from "@/lib/db/schema";
import type { DashboardExpense } from "@/lib/interfaces/dashboard";
import type { ReportRecords } from "@/lib/interfaces/reports";
import type { ExpenseGroupCategory, ExpenseGroupKey, ExpenseGroupItem, ExpenseGroupsReport } from "@/lib/interfaces/expense-groups";
import { isPendingCategory } from "@/lib/pending-category";

export function classifyExpenseGroup(group: CategoryGroup | undefined): ExpenseGroupKey {
  if (group === "fixed_expense") return "fixed";
  if (group === "variable_expense") return "variable";
  return "unclassified";
}

/** The only rule for fixed or variable: a recurrence makes it fixed, and the category group is just the default. */
export function expenseGroupOf({ category, isRecurring }: Pick<DashboardExpense, "category" | "isRecurring">): ExpenseGroupKey {
  if (isRecurring) return "fixed";
  return isPendingCategory(category) ? "unclassified" : classifyExpenseGroup(category?.group);
}

export function buildExpenseGroupsReport(records: ReportRecords, months: string[]): ExpenseGroupsReport {
  const series = [...new Set(months)].sort().map((month) => ({ month, fixedCents: 0, variableCents: 0, unclassifiedCents: 0 }));
  const byMonth = new Map(series.map((item) => [item.month, item]));
  const installments = new Set(records.installments.map((row) => row.id));
  const groups: ExpenseGroupsReport["groups"] = { fixed: [], variable: [], unclassified: [] };
  const amounts = { fixedCents: 0, variableCents: 0, unclassifiedCents: 0 };
  let recurringAsFixedCount = 0;
  for (const expense of records.expenses) {
    const month = byMonth.get(expense.competenceMonth);
    if (!month) continue;
    const group = expenseGroupOf(expense);
    const isInstallment = installments.has(expense.id);
    const isRecurring = Boolean(expense.isRecurring);
    groups[group].push({
      id: expense.id, description: expense.description, amountCents: expense.amountCents,
      expenseDate: expense.expenseDate, competenceMonth: expense.competenceMonth,
      categoryId: expense.category?.id ?? null, categoryName: expense.category?.name ?? "Sem categoria",
      accountName: expense.account?.name ?? "Conta ausente", source: isInstallment ? "installment" : "transaction", isRecurring,
    });
    const key = `${group}Cents` as keyof typeof amounts;
    amounts[key] += expense.amountCents;
    month[key] += expense.amountCents;
    if (isRecurring && expense.category?.group !== "fixed_expense") recurringAsFixedCount++;
  }
  for (const items of Object.values(groups)) items.sort((a, b) => b.amountCents - a.amountCents || a.expenseDate.localeCompare(b.expenseDate) || a.id.localeCompare(b.id));
  const totalCents = amounts.fixedCents + amounts.variableCents + amounts.unclassifiedCents;
  const share = (amount: number) => totalCents > 0 ? amount / totalCents : null;
  return { groups, series, recurringAsFixedCount, totals: { ...amounts, totalCents,
    fixedShare: share(amounts.fixedCents), variableShare: share(amounts.variableCents), unclassifiedShare: share(amounts.unclassifiedCents),
  } };
}

export function summarizeExpenseGroupCategories(items: ExpenseGroupItem[], totalCents: number): ExpenseGroupCategory[] {
  const categories = new Map<string | null, ExpenseGroupCategory>();
  for (const item of items) {
    const category = categories.get(item.categoryId) ?? { id: item.categoryId, name: item.categoryName, count: 0, amountCents: 0, share: null };
    category.count++;
    category.amountCents += item.amountCents;
    categories.set(item.categoryId, category);
  }
  return [...categories.values()].map((category) => ({ ...category, share: totalCents > 0 ? category.amountCents / totalCents : null }))
    .sort((a, b) => b.amountCents - a.amountCents || (a.id ?? "").localeCompare(b.id ?? ""));
}
