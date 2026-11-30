"use client";

import { DialogAmountField } from "@/components/finance/dialog-amount-field";
import { centsToMoneyInput } from "@/lib/finance-ui";
import type { TransactionDialogDiv5Props } from "@/lib/interfaces/render/transaction-dialog-transaction-dialog-div5";

export function TransactionDialogDiv5({ formId, transaction }: TransactionDialogDiv5Props) {
  return (
    <DialogAmountField
      id={`${formId}-amount`}
      name="amount"
      label="Valor"
      defaultValue={transaction ? centsToMoneyInput(transaction.amountCents) : ""}
      required
      className="md:col-span-2"
    />
  );
}
