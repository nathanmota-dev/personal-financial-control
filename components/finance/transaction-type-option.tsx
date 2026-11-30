import { transactionTypeLabels } from "@/lib/finance-ui";
import type { TransactionTypeOptionProps } from "@/lib/interfaces/transactions";
import { cn } from "@/lib/utils";

const dotClassNames: Record<TransactionTypeOptionProps["type"], string> = {
  income: "bg-income",
  expense: "bg-expense",
  investment_contribution: "bg-invest",
  investment_withdrawal: "bg-redeem",
};

/** Entry type with the money tone dot it uses across the app. */
export function TransactionTypeOption({ type }: TransactionTypeOptionProps) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dotClassNames[type])} />
      {transactionTypeLabels[type]}
    </span>
  );
}
