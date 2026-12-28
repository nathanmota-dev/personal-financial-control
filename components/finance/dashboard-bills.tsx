"use client";

import Image from "next/image";
import { useState } from "react";

import { DashboardBillsDayTabs } from "@/components/finance/dashboard-bills-day-tabs";
import { DashboardBillsList } from "@/components/finance/dashboard-bills-list";
import { DashboardCardsMoney } from "@/components/finance/dashboard-cards-money";
import { FinanceEmptyState } from "@/components/finance/empty-state";
import { useBillPayment } from "@/hooks/finance/use-bill-payment";
import { describeBillsDistance, formatBillDay, groupBillsByDay } from "@/lib/dashboard-bills";
import type { DashboardBillsProps } from "@/lib/interfaces/dashboard-bills";

export function DashboardBills({ data }: DashboardBillsProps) {
  const { isPending, isPaid, pay } = useBillPayment();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const month = data.today.slice(0, 7);
  const bills = data.bills.filter((bill) => !isPaid(bill.id, month));
  const days = groupBillsByDay(bills);
  const active = days.find((day) => day.dueDate === selectedDate) ?? days[0];

  if (!active) {
    return (
      <section className="min-w-0 rounded-[20px] border border-border bg-card p-[23px]">
        <h2 className="text-sm font-semibold text-content-strong">Contas a pagar</h2>
        <div className="mt-4">
          <FinanceEmptyState title="Nenhuma conta a pagar" description="Não há lançamentos recorrentes pendentes até o fim do mês." />
        </div>
      </section>
    );
  }

  const totalCents = bills.reduce((sum, bill) => sum + bill.amountCents, 0);
  const paidCount = data.paidCount + data.bills.length - bills.length;
  return (
    <section className="@container min-w-0 rounded-[20px] border border-border bg-card p-[23px]">
      <h2 className="text-sm font-semibold text-content-strong">
        Contas a pagar <span className="font-normal text-content">{`• dia ${formatBillDay(active.day)}`}</span>
      </h2>
      <div className="mt-4 flex items-center justify-between gap-4">
        <DashboardCardsMoney cents={totalCents} className="block text-[40px] leading-[44px] font-bold text-content-strong" />
        <div aria-hidden className="relative -my-6 -mr-2 size-24 shrink-0">
          <div className="absolute inset-x-2 -bottom-1 h-4 rounded-[50%] bg-black/50 blur-[7px]" />
          <Image src="/images/bills-calendar.webp" width={96} height={96} alt="" unoptimized className="relative size-full object-contain" />
        </div>
      </div>
      <p className="mt-2 text-xs text-content">{`${describeBillsDistance(data.daysLeft)} · ${paidCount} de ${data.totalCount} pagas`}</p>
      <DashboardBillsDayTabs days={days} selected={active.dueDate} onSelect={setSelectedDate} />
      <DashboardBillsList bills={active.bills} disabled={isPending} onPay={(bill) => pay({ templateId: bill.id, month, description: bill.description })} />
    </section>
  );
}
