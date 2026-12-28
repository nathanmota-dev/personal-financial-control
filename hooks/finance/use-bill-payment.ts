"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { markRecurringExpensePaidAction, unmarkRecurringExpensePaidAction } from "@/app/actions/finance";
import type { BillPayment, BillPaymentControls } from "@/lib/interfaces/bill-payment";

const keyOf = (templateId: string, month: string) => `${templateId}:${month}`;

/** Marks a recurring expense as paid and offers to undo it, updating the list before the server answers. */
export function useBillPayment(): BillPaymentControls {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [paidKeys, setPaidKeys] = useState<string[]>([]);
  // A second click arrives before the list is drawn without the bill.
  const sending = useRef(new Set<string>());
  const hide = (key: string) => setPaidKeys((current) => [...current, key]);
  const show = (key: string) => setPaidKeys((current) => current.filter((item) => item !== key));

  const undo = (bill: BillPayment) => {
    startTransition(async () => {
      const result = await unmarkRecurringExpensePaidAction(bill.templateId, bill.month);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      show(keyOf(bill.templateId, bill.month));
      toast.success("Conta voltou a ficar em aberto.");
      router.refresh();
    });
  };

  const pay = (bill: BillPayment) => {
    const key = keyOf(bill.templateId, bill.month);
    if (sending.current.has(key)) return;
    sending.current.add(key);
    hide(key);
    startTransition(async () => {
      const result = await markRecurringExpensePaidAction(bill.templateId, bill.month);
      sending.current.delete(key);
      if (!result.ok) {
        show(key);
        toast.error(result.error.message);
        return;
      }
      toast.success("Conta marcada como paga.", result.data.canUndo ? { action: { label: "Desfazer", onClick: () => undo(bill) } } : undefined);
      router.refresh();
    });
  };

  return { isPending, isPaid: (templateId, month) => paidKeys.includes(keyOf(templateId, month)), pay, undo };
}
