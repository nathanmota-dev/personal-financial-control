"use client";

import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { FormSelect } from "@/components/finance/form-select";
import { OpenFinanceCategorySuggestion } from "@/components/finance/open-finance/open-finance-category-suggestion";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import type { OpenFinanceCategoryReviewRowProps } from "@/lib/interfaces/components/open-finance";
import { pluggyDirectionLabels, pluggyRuleCategoryOptions } from "@/lib/pluggy-ui";

export function OpenFinanceCategoryReviewRow({ group, categories, applying, disabled, onApply }: OpenFinanceCategoryReviewRowProps) {
  const { formatCurrency } = useFinancialFormatter();
  const fieldId = `open-finance-category-${group.direction}-${group.normalizedDescription}`;
  const options = pluggyRuleCategoryOptions(categories, group.direction);
  const suggested = group.suggestion ? options.find((category) => category.id === group.suggestion?.categoryId) : undefined;
  return (
    <li className="grid items-end gap-3 rounded-lg border border-border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p data-user-content className="truncate text-sm font-medium text-content-strong">{group.normalizedDescription}</p>
        <p className="text-xs text-content-muted">
          {pluggyDirectionLabels[group.direction]} · {group.occurrences} {group.occurrences === 1 ? "lançamento" : "lançamentos"} · <span data-user-content>{formatCurrency(group.totalCents)}</span>
        </p>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={fieldId}>Categoria de {group.normalizedDescription}</Label>
        <FormSelect id={fieldId} className="w-full" value="" disabled={disabled} placeholder="Selecione uma categoria" onValueChange={(value) => { if (value) onApply(group, value); }}>
          {options.map((category) => <SelectItem key={category.id} value={category.id}><CategoryOptionLabel category={category} /></SelectItem>)}
        </FormSelect>
        {suggested ? <OpenFinanceCategorySuggestion categoryName={suggested.name} reason={group.suggestion?.reason ?? null} disabled={disabled} onAccept={() => onApply(group, suggested.id)} /> : null}
        {applying ? <p role="status" className="text-xs text-content-muted">Aplicando categoria…</p> : null}
      </div>
    </li>
  );
}
