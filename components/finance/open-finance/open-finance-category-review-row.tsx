"use client";

import { useState } from "react";

import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { CategoryScopeField } from "@/components/finance/category-scope-field";
import { FormSelect } from "@/components/finance/form-select";
import { OpenFinanceCategorySuggestion } from "@/components/finance/open-finance/open-finance-category-suggestion";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { defaultCategoryScope } from "@/lib/category-scope";
import type { OpenFinanceCategoryReviewRowProps } from "@/lib/interfaces/components/open-finance";
import { pluggyDirectionLabels, pluggyRuleCategoryOptions } from "@/lib/pluggy-ui";

export function OpenFinanceCategoryReviewRow({ group, categories, applying, disabled, onApply }: OpenFinanceCategoryReviewRowProps) {
  const { formatCurrency } = useFinancialFormatter();
  const [categoryId, setCategoryId] = useState("");
  const [scope, setScope] = useState(() => defaultCategoryScope([group.normalizedDescription]));
  const fieldId = `open-finance-category-${group.direction}-${group.normalizedDescription}`;
  const options = pluggyRuleCategoryOptions(categories, group.direction);
  const suggested = group.suggestion ? options.find((category) => category.id === group.suggestion?.categoryId) : undefined;
  return (
    <li className="grid items-start gap-3 rounded-lg border border-border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p data-user-content className="truncate text-sm font-medium text-content-strong">{group.normalizedDescription}</p>
        <p className="text-xs text-content-muted">
          {pluggyDirectionLabels[group.direction]} · {group.occurrences} {group.occurrences === 1 ? "lançamento" : "lançamentos"} · <span data-user-content>{formatCurrency(group.totalCents)}</span>
        </p>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={fieldId}>Categoria de {group.normalizedDescription}</Label>
        <FormSelect id={fieldId} className="w-full" value={categoryId} disabled={disabled} placeholder="Selecione uma categoria" onValueChange={setCategoryId}>
          {options.map((category) => <SelectItem key={category.id} value={category.id}><CategoryOptionLabel category={category} /></SelectItem>)}
        </FormSelect>
        {suggested && !categoryId ? <OpenFinanceCategorySuggestion categoryName={suggested.name} reason={group.suggestion?.reason ?? null} disabled={disabled} onAccept={() => setCategoryId(suggested.id)} /> : null}
        {categoryId ? (
          <div className="space-y-3 pt-1.5">
            <CategoryScopeField descriptions={[group.normalizedDescription]} count={group.occurrences} value={scope} onChange={setScope} disabled={disabled} />
            <Button type="button" size="sm" disabled={disabled} onClick={() => onApply(group, categoryId, scope)}>Aplicar categoria</Button>
          </div>
        ) : null}
        {applying ? <p role="status" className="text-xs text-content-muted">Aplicando categoria…</p> : null}
      </div>
    </li>
  );
}
