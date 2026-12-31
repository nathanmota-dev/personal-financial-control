import { InlineWarning } from "@/components/finance/inline-warning";
import type { ExpenseGroupsWarningProps } from "@/lib/interfaces/expense-groups";

export function ExpenseGroupsWarning({ count }: ExpenseGroupsWarningProps) {
  if (!count) return null;
  return <InlineWarning message={`${count} ${count === 1 ? "gasto recorrente conta como fixo, mesmo sem estar em uma categoria fixa" : "gastos recorrentes contam como fixos, mesmo sem estar em uma categoria fixa"}.`} />;
}
