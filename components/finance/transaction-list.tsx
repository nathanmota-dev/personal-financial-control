"use client";

import { ListChecks } from "lucide-react";
import { useMemo, useState } from "react";

import { DateGroupLabel } from "@/components/finance/ds/date-group-label";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { TransactionListRow } from "@/components/finance/transaction-list-row";
import { TransactionSelectionBar } from "@/components/finance/transaction-selection-bar";
import { Button } from "@/components/ui/button";
import { canChangeInBulk } from "@/lib/category-scope";
import { groupByDate } from "@/lib/finance-tone";
import type { TransactionListProps } from "@/lib/interfaces/transactions";

export function TransactionList({ transactions, ...rowProps }: TransactionListProps) {
  const { formatCurrency } = useFinancialFormatter();
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const groups = useMemo(() => groupByDate(transactions, (item) => item.transactionDate), [transactions]);
  const selectable = useMemo(() => transactions.filter(canChangeInBulk), [transactions]);
  // An entry that a filter or the search hides must not change without being seen.
  const selected = selectable.filter((item) => selectedIds?.includes(item.id));

  if (!groups.length) {
    return <p className="mx-[22px] my-5 rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-content">Nenhum lançamento corresponde à busca.</p>;
  }
  return (
    <div className="pb-3">
      {selectedIds ? (
        <TransactionSelectionBar selected={selected} selectable={selectable} categories={rowProps.categories} onSelect={setSelectedIds} onClose={() => setSelectedIds(null)} />
      ) : selectable.length ? (
        <div className="flex justify-end px-[22px] pt-3">
          <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedIds([])}><ListChecks className="size-4" />Selecionar vários</Button>
        </div>
      ) : null}
      <div role="table" aria-label="Lançamentos do período">
        {groups.map((group) => (
          <div key={group.date} role="rowgroup">
            <div className="px-[22px] pt-5 pb-1">
              <DateGroupLabel
                date={group.date}
                total={formatCurrency(group.rows.reduce((sum, item) => item.status === "cancelled" ? sum : sum + (item.type === "income" || item.type === "investment_withdrawal" ? item.amountCents : -item.amountCents), 0))}
              />
            </div>
            <div className="divide-y divide-border/80">
              {group.rows.map((transaction) => (
                <TransactionListRow
                  key={transaction.id}
                  transaction={transaction}
                  isSelected={selectedIds ? selectedIds.includes(transaction.id) : null}
                  onSelect={(id, isSelected) => setSelectedIds((ids) => isSelected ? [...ids ?? [], id] : (ids ?? []).filter((selectedId) => selectedId !== id))}
                  {...rowProps}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
