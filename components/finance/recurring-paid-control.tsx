"use client";

import { Button } from "@/components/ui/button";
import { useBillPayment } from "@/hooks/finance/use-bill-payment";
import type { RecurringPaidControlProps } from "@/lib/interfaces/recurring";
import { formatMonthLabel } from "@/lib/finance-ui";

/** Marks a bill as paid before the bank reports it, or takes that mark back. */
export function RecurringPaidControl({ template, month, isMarked }: RecurringPaidControlProps) {
  const { isPending, pay, undo } = useBillPayment();
  const bill = { templateId: template.id, month, description: template.description };
  const monthLabel = formatMonthLabel(month);
  return (
    <Button
      type="button"
      variant="link"
      size="xs"
      disabled={isPending}
      aria-label={isMarked ? `Desfazer pagamento de ${template.description} em ${monthLabel}` : `Marcar ${template.description} como paga em ${monthLabel}`}
      onClick={() => (isMarked ? undo(bill) : pay(bill))}
      className="h-auto px-0 text-[11px]"
    >
      {isMarked ? "Desfazer" : "Marcar como paga"}
    </Button>
  );
}
