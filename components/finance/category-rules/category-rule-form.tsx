"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { updateCategoryRuleAction } from "@/app/actions/finance";
import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { FinanceField } from "@/components/finance/finance-field";
import { FormSelect } from "@/components/finance/form-select";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectItem } from "@/components/ui/select";
import { extractErrorMessage } from "@/lib/finance-ui";
import type { CategoryRuleFormProps } from "@/lib/interfaces/components/category-rules";
import type { CategoryRuleMatchType } from "@/lib/interfaces/pluggy-category-rules";
import { categoryRuleMatchLabels } from "@/lib/pluggy-ui";
import { compatibleCategories } from "@/lib/utils/components/transaction-dialog";

export function CategoryRuleForm({ rule, categories, onSaved }: CategoryRuleFormProps) {
  const router = useRouter();
  const options = compatibleCategories(categories, rule.direction);
  const [text, setText] = useState(rule.normalizedDescription);
  const [matchType, setMatchType] = useState(rule.matchType);
  const [categoryId, setCategoryId] = useState(options.some((category) => category.id === rule.categoryId) ? rule.categoryId : "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateCategoryRuleAction({ id: rule.id, text, matchType, categoryId });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        toast.success("Regra atualizada.");
        onSaved();
        router.refresh();
      } catch (failure) {
        setError(extractErrorMessage(failure));
      }
    });
  }

  return (
    <form onSubmit={save} className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FinanceField label="Tipo de comparação">
          <FormSelect value={matchType} onValueChange={(value) => setMatchType(value as CategoryRuleMatchType)}>
            {Object.entries(categoryRuleMatchLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </FormSelect>
        </FinanceField>
        <FinanceField label="Categoria da regra">
          <FormSelect value={categoryId} onValueChange={setCategoryId} placeholder="Selecione uma categoria">
            {options.map((category) => <SelectItem key={category.id} value={category.id}><CategoryOptionLabel category={category} /></SelectItem>)}
          </FormSelect>
        </FinanceField>
        <FinanceField label="Texto do banco" className="sm:col-span-2">
          <Input value={text} onChange={(event) => setText(event.target.value)} maxLength={500} required />
        </FinanceField>
      </div>
      <p className="text-xs text-content-muted">{matchType === "contains" ? "Vale quando a descrição do banco tem este texto. Use pelo menos 3 letras e evite palavras genéricas, como Pix." : "Vale só quando a descrição inteira do banco é este texto."}</p>
      {error ? <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p> : null}
      <DialogFooter cancelLabel="Cancelar">
        <Button type="submit" disabled={isPending || !categoryId}>{isPending ? "Salvando..." : "Salvar regra"}</Button>
      </DialogFooter>
    </form>
  );
}
