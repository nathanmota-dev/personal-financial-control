"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";

import { deleteCategoryRuleAction } from "@/app/actions/finance";
import { CategoryRuleForm } from "@/components/finance/category-rules/category-rule-form";
import { ConfirmActionDialog } from "@/components/finance/confirm-action-dialog";
import { CategoryChip } from "@/components/finance/ds/category-chip";
import { ToneChip } from "@/components/finance/ds/tone-chip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import type { CategoryRuleRowProps } from "@/lib/interfaces/components/category-rules";
import { categoryRuleMatchLabels, pluggyDirectionLabels } from "@/lib/pluggy-ui";

export function CategoryRuleRow({ rule, categories }: CategoryRuleRowProps) {
  const [open, setOpen] = useState(false);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3.5 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_auto]">
      <div className="min-w-0">
        <p data-user-content className="truncate text-[13px] font-semibold text-content-strong">{rule.normalizedDescription}</p>
        <p className="text-xs text-content-muted">{categoryRuleMatchLabels[rule.matchType]} · {pluggyDirectionLabels[rule.direction]}</p>
      </div>
      <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 md:col-span-1 md:row-start-auto">
        <CategoryChip name={rule.categoryName} />
        {rule.isUsable ? null : <ToneChip tone="warning">Sem efeito: escolha outra categoria</ToneChip>}
      </div>
      <div className="col-start-2 row-start-1 flex gap-1 md:col-start-auto md:row-start-auto">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Editar regra"><Pencil className="size-4" /></Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader illustration={DIALOG_ILLUSTRATIONS.category} eyebrow="Regras de categoria">
              <DialogTitle>Editar regra</DialogTitle>
              <DialogDescription>Lançamentos que ainda esperam uma categoria seguem a regra nova. Os já categorizados não mudam.</DialogDescription>
            </DialogHeader>
            <CategoryRuleForm rule={rule} categories={categories} onSaved={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
        <ConfirmActionDialog
          eyebrow="Regras de categoria"
          title="Excluir regra"
          description="Os próximos lançamentos com este texto voltam a esperar uma categoria. Os já categorizados não mudam."
          successMessage="Regra excluída."
          onConfirm={() => deleteCategoryRuleAction(rule.id)}
        />
      </div>
    </li>
  );
}
