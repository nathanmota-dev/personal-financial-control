"use client";

import { CategoryPreview } from "@/components/finance/category-markers/category-preview";
import { useCategoryMarker } from "@/components/finance/category-markers/context";
import { CategoryGroupPicker } from "@/components/finance/category-markers/group-picker";
import { CategorySplitNotice } from "@/components/finance/category-split-notice";
import { FinanceField } from "@/components/finance/finance-field";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORY_CATALOG } from "@/lib/category-catalog";
import { changesExpenseSplit } from "@/lib/category-groups";
import { findCatalogCategory } from "@/lib/category-markers";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import { categoryGroupLabels } from "@/lib/finance-ui";
import type { CategorySetupDialogContentProps } from "@/lib/interfaces/render/setup-dialogs-account-setup-dialog-dialog-content1";

export function CategorySetupDialogContent({ category, name, isPending, selectedGroup, onGroupChange, onNameChange, onSubmit }: CategorySetupDialogContentProps) {
  const savedMarker = useCategoryMarker({ id: category?.id ?? "", name: category?.name ?? "" });
  const entry = findCatalogCategory(name);
  const marker = entry ? { kind: "emoji" as const, emoji: entry.emoji } : savedMarker?.kind === "color" ? savedMarker : undefined;
  return (
    <DialogContent className="sm:max-w-xl">
      <DialogHeader illustration={DIALOG_ILLUSTRATIONS.category} eyebrow="Categorias">
        <DialogTitle>{category ? "Editar categoria" : "Nova categoria"}</DialogTitle>
        <DialogDescription>Escolha o grupo correto para combinar com os tipos de lançamento.</DialogDescription>
      </DialogHeader>
      {/* A form action would clear the typed fields when the server refuses the change. */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(new FormData(event.currentTarget));
        }}
        className="grid gap-5"
      >
        <CategoryPreview name={name.trim()} group={selectedGroup} marker={marker} />
        <FinanceField label="Nome">
          <Input
            name="name"
            list="category-catalog-suggestions"
            autoComplete="off"
            defaultValue={category?.name ?? ""}
            placeholder="Ex.: Mercado, Academia, Salário"
            onChange={(event) => onNameChange(event.target.value)}
          />
        </FinanceField>
        <datalist id="category-catalog-suggestions">
          {CATEGORY_CATALOG.map((item) => <option key={item.name} value={item.name}>{`${item.emoji} ${categoryGroupLabels[item.group]}`}</option>)}
        </datalist>
        <div className="grid gap-2">
          <span id="category-group-label" className="text-xs font-medium text-muted-foreground">Grupo</span>
          <CategoryGroupPicker name="group" value={selectedGroup} onValueChange={onGroupChange} aria-labelledby="category-group-label" />
          {category && changesExpenseSplit(category.group, selectedGroup) ? <CategorySplitNotice /> : null}
        </div>
        <FinanceField label="Descrição (opcional)">
          <Textarea
            name="description"
            maxLength={200}
            rows={2}
            defaultValue={category?.description ?? ""}
            placeholder="Ex.: supermercado, atacarejo, padaria. Não inclui delivery"
            className="font-normal text-foreground"
          />
          <span className="text-xs font-normal text-content-muted">O que entra e o que não entra nesta categoria. Ajuda a categorização automática, quando ativada.</span>
        </FinanceField>
        <DialogFooter cancelLabel="Cancelar">
          <Button type="submit" disabled={isPending}>
            {isPending ? "Salvando..." : category ? "Salvar alterações" : "Criar categoria"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
