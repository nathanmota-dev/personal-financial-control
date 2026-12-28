"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";

import { OverdueBillRow } from "@/components/finance/overdue-bill-row";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { Button } from "@/components/ui/button";
import { useBillPayment } from "@/hooks/finance/use-bill-payment";
import { formatDateLabel } from "@/lib/finance-ui";
import type { OverdueBillsNoticeProps } from "@/lib/interfaces/overdue-bills";

/** Bills past their due date without a recognised payment. A warning only: nothing here changes the forecast. */
export function OverdueBillsNotice({ data }: OverdueBillsNoticeProps) {
  const { formatCurrency } = useFinancialFormatter();
  const { isPending, isPaid, pay } = useBillPayment();
  const bills = data.bills.filter((bill) => !isPaid(bill.templateId, bill.month));
  const count = bills.length + data.invoices.length;
  if (!count) return null;
  return (
    <section aria-label="Contas vencidas sem pagamento reconhecido" className="min-w-0 rounded-[20px] border border-warning/25 bg-warning/10 p-[23px] min-[100.0625rem]:p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-content-strong">
        <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" />
        <span>{count === 1 ? "1 conta vencida sem pagamento reconhecido" : `${count} contas vencidas sem pagamento reconhecido`}</span>
      </h2>
      <p className="mt-2 text-xs leading-5 text-content">O banco pode levar cerca de dois dias para informar um pagamento. Por isso, estas contas não foram descontadas do saldo previsto.</p>
      <ul className="mt-2 max-h-[260px] divide-y divide-warning/20 overflow-y-auto">
        {bills.map((bill) => <OverdueBillRow key={`${bill.templateId}:${bill.month}`} bill={bill} disabled={isPending} onPay={pay} />)}
        {data.invoices.map((invoice) => (
          <li key={invoice.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-[13px]">
            <div className="min-w-0 flex-1 basis-40">
              <p className="flex min-w-0 gap-1 font-semibold text-content-strong"><span className="shrink-0">Fatura</span><span data-user-content className="truncate">{invoice.accountName}</span></p>
              <p className="text-xs text-content">{`Venceu em ${formatDateLabel(invoice.dueDate)}`}</p>
            </div>
            <span className="font-semibold tabular-nums text-content-strong">{formatCurrency(invoice.amountCents)}</span>
            <Button asChild variant="outline" size="sm"><Link href={`/credit-card?month=${invoice.invoiceMonth}`}>Ver fatura</Link></Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
