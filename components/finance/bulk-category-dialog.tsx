"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateTransactionsCategoryAction } from "@/app/actions/finance";
import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { CategoryScopeField } from "@/components/finance/category-scope-field";
import { FormSelect } from "@/components/finance/form-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { defaultCategoryScope, isBankImported } from "@/lib/category-scope";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import { extractErrorMessage } from "@/lib/finance-ui";
import type { CategoryScope } from "@/lib/interfaces/category-scope";
import type { BulkCategoryDialogProps } from "@/lib/interfaces/transactions";
import { classifiedCategories } from "@/lib/utils/components/transaction-dialog";

export function BulkCategoryDialog({ transactions, categories, onSaved }: BulkCategoryDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [scope, setScope] = useState<CategoryScope>("single");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [type, ...otherTypes] = new Set(transactions.map((item) => item.type));
  const isMixed = otherTypes.length > 0;
  const imported = transactions.filter((item) => isBankImported(item.importFingerprint)).map((item) => item.description);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    setCategoryId("");
    setScope(defaultCategoryScope(imported));
    setError(null);
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await updateTransactionsCategoryAction({ ids: transactions.map((item) => item.id), categoryId, categoryScope: imported.length ? scope : "single" });
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        toast.success("Categoria alterada.");
        setOpen(false);
        onSaved();
        router.refresh();
      } catch (failure) {
        setError(extractErrorMessage(failure));
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" disabled={!transactions.length}>Alterar categoria</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.transaction} eyebrow="Lançamentos">
          <DialogTitle>Alterar categoria</DialogTitle>
          <DialogDescription>{transactions.length === 1 ? "A categoria de 1 lançamento vai mudar." : `A categoria de ${transactions.length} lançamentos vai mudar de uma vez. Se um não puder mudar, nenhum muda.`}</DialogDescription>
        </DialogHeader>
        {isMixed ? <p role="alert" className="text-sm text-danger">Selecione só receitas ou só despesas.</p> : (
          <div className="space-y-2">
            <Label htmlFor="bulk-category" className="text-xs font-medium text-content">Nova categoria</Label>
            <FormSelect id="bulk-category" value={categoryId} onValueChange={setCategoryId} placeholder="Selecione uma categoria" disabled={isPending}>
              {type ? classifiedCategories(categories, type).map((category) => <SelectItem key={category.id} value={category.id}><CategoryOptionLabel category={category} /></SelectItem>) : null}
            </FormSelect>
          </div>
        )}
        {imported.length && !isMixed ? <CategoryScopeField descriptions={imported} count={transactions.length} value={scope} onChange={setScope} disabled={isPending} /> : null}
        {error ? <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p> : null}
        <DialogFooter cancelLabel="Cancelar">
          <Button type="button" disabled={isPending || isMixed || !categoryId} onClick={save}>{isPending ? "Salvando..." : "Alterar categoria"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
