"use client";

import { BulkCategoryDialog } from "@/components/finance/bulk-category-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { TransactionSelectionBarProps } from "@/lib/interfaces/transactions";

export function TransactionSelectionBar({ selected, selectable, categories, onSelect, onClose }: TransactionSelectionBarProps) {
  const hasAll = selected.length === selectable.length;
  return (
    <div className="sticky top-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-border bg-card px-[22px] py-3">
      <Label className="flex items-center gap-3 text-[13px] font-medium text-content-strong">
        <Checkbox checked={hasAll ? true : selected.length ? "indeterminate" : false} onCheckedChange={() => onSelect(hasAll ? [] : selectable.map((item) => item.id))} />
        Selecionar todos
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <span role="status" className="text-xs text-content-muted">{selected.length === 1 ? "1 selecionado" : `${selected.length} selecionados`}</span>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancelar seleção</Button>
        <BulkCategoryDialog transactions={selected} categories={categories} onSaved={onClose} />
      </div>
    </div>
  );
}
