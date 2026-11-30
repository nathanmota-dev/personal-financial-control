"use client";

import { DialogAmountField } from "@/components/finance/dialog-amount-field";
import { centsToMoneyInput, formatMoneyInput } from "@/lib/finance-ui";
import type { RecurringDialogDiv5Props } from "@/lib/interfaces/render/recurring-dialog-recurring-dialog-div5";

export function RecurringDialogDiv5({ formId, template }: RecurringDialogDiv5Props) {
  return (
    <DialogAmountField
      id={`${formId}-amount`}
      name="amount"
      label="Valor da recorrência"
      defaultValue={template ? formatMoneyInput(centsToMoneyInput(template.amountCents)) : ""}
      placeholder="120,00"
      required
      className="md:col-span-2"
    />
  );
}
