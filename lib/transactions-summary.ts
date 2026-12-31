import type { CategorySpendingItem } from "@/lib/interfaces/recurring";
import type { TransactionRow, TransactionTotals, TransactionsFlowSegment } from "@/lib/interfaces/transactions";

const SEGMENTS: { key: keyof TransactionTotals; label: string; colorClassName: string }[] = [
  { key: "income", label: "Receitas", colorClassName: "bg-success" },
  { key: "expense", label: "Despesas", colorClassName: "bg-chart-2" },
  { key: "investment", label: "Aportes", colorClassName: "bg-chart-1" },
  { key: "withdrawal", label: "Resgates", colorClassName: "bg-chart-3" },
];

export function buildTransactionsFlow(totals: TransactionTotals): TransactionsFlowSegment[] {
  // Refunds can pass the expenses, and a bar cannot be negative.
  const shown = (key: keyof TransactionTotals) => Math.max(0, totals[key]);
  const movement = SEGMENTS.reduce((sum, segment) => sum + shown(segment.key), 0);
  return SEGMENTS.map((segment) => ({
    ...segment,
    amountCents: totals[segment.key],
    width: movement > 0 ? (shown(segment.key) / movement) * 100 : 0,
  }));
}

/** Expense totals by category, in the shape the dashboard category bars read. */
export function buildTransactionsSpending(transactions: TransactionRow[]): CategorySpendingItem[] {
  const totals = new Map<string, CategorySpendingItem>();
  for (const item of transactions) {
    if (item.status === "cancelled" || (item.type !== "expense" && !item.refundCategory)) continue;
    const category = item.refundCategory ?? item.category;
    const categoryId = category?.id ?? "uncategorized";
    const current = totals.get(categoryId) ?? { categoryId, categoryName: category?.name ?? "Sem categoria", amountCents: 0 };
    current.amountCents += item.refundCategory ? -item.amountCents : item.amountCents;
    totals.set(categoryId, current);
  }
  return [...totals.values()];
}

/** A refund counts as less spending, so the filter shows it with the expenses and not with the income. */
export function matchesTransactionType(item: TransactionRow, type: string | undefined) {
  const isRefund = Boolean(item.refundCategory);
  if (type === "refund") return isRefund;
  if (type === "income") return item.type === "income" && !isRefund;
  if (type === "expense") return item.type === "expense" || isRefund;
  if (type === "investment_contribution" || type === "investment_withdrawal") return item.type === type;
  return true;
}

export function sumTransactions(transactions: TransactionRow[]): TransactionTotals {
  const totals = { income: 0, expense: 0, investment: 0, withdrawal: 0 };
  for (const item of transactions) {
    if (item.status === "cancelled") continue;
    if (item.refundCategory) totals.expense -= item.amountCents;
    else if (item.type === "income") totals.income += item.amountCents;
    else if (item.type === "expense") totals.expense += item.amountCents;
    else if (item.type === "investment_contribution") totals.investment += item.amountCents;
    else totals.withdrawal += item.amountCents;
  }
  return totals;
}
