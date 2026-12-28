"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/lib/finance-ui";
import type { OverdueBillRowProps } from "@/lib/interfaces/overdue-bills";

export function OverdueBillRow({ bill, disabled, onPay }: OverdueBillRowProps) {
  const { formatCurrency } = useFinancialFormatter();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-[13px]">
      <div className="min-w-0 flex-1 basis-40">
        <p data-user-content className="truncate font-semibold text-content-strong">{bill.description}</p>
        <p className="text-xs text-content">{`Venceu em ${formatDateLabel(bill.dueDate)}`}</p>
      </div>
      <span className="font-semibold tabular-nums text-content-strong">{formatCurrency(bill.amountCents)}</span>
      <Button type="button" variant="outline" size="sm" disabled={disabled} aria-label={`Marcar ${bill.description} como paga`} onClick={() => onPay(bill)}>Marcar como paga</Button>
    </li>
  );
}
