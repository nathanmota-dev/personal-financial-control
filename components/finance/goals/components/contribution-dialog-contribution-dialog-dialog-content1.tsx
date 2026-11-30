"use client";


import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";

import { LabeledDateField } from "@/components/finance/goals/components/labeled-date-field";
import { LabeledInput } from "@/components/finance/goals/components/labeled-input";
import { SelectField } from "@/components/finance/goals/components/select-field";
import { InlineWarning } from "@/components/finance/inline-warning";
import { Button } from "@/components/ui/button";
import {

DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ContributionDialogDialogContent1Props } from "@/lib/interfaces/render/contribution-dialog-contribution-dialog-dialog-content1";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function ContributionDialogDialogContent1({ state, sourceAccounts, investmentCategories, onSubmit, form, setForm, onOpenChange, isPending, canSubmit }: ContributionDialogDialogContent1Props) {
  return (
<DialogContent className="sm:max-w-lg">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.goal} eyebrow="Metas">
          <DialogTitle>Registrar aporte</DialogTitle>
          <DialogDescription>
            {state?.goal ? <span data-user-content>{state.goal.name}</span> : "Meta"}
          </DialogDescription>
        </DialogHeader>

        {!sourceAccounts.length || !investmentCategories.length ? (
          <InlineWarning message="Cadastre uma conta de origem e uma categoria de investimento para registrar aportes vinculados." />
        ) : null}

        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <LabeledInput monetary
            id="goal-contribution-amount"
            label="Valor do aporte"
            value={form.amount}
            placeholder="0,00"
            onChange={(event) =>
              setForm((current) => ({ ...current, amount: event.target.value }))
            }
          />
          <LabeledDateField
            id="goal-contribution-date"
            label="Data"
            value={form.transactionDate}
            onDateChange={(transactionDate) => setForm((current) => ({ ...current, transactionDate }))}
          />
          <SelectField
            label="Conta de origem"
            value={form.accountId}
            onValueChange={(accountId) =>
              setForm((current) => ({ ...current, accountId }))
            }
            options={sourceAccounts.map((account) => ({
              value: account.id,
              label: account.name,
            }))}
          />
          <SelectField
            label="Categoria de investimento"
            value={form.categoryId}
            onValueChange={(categoryId) =>
              setForm((current) => ({ ...current, categoryId }))
            }
            options={investmentCategories.map((category) => ({
              value: category.id,
              label: <CategoryOptionLabel category={category} />,
            }))}
          />
          <div className="space-y-2">
            <Label htmlFor="goal-contribution-notes" className="text-xs font-medium text-content">
              Notas
            </Label>
            <Textarea
              id="goal-contribution-notes"
              value={form.notes}
              onChange={(event) =>
                setForm((current) => ({ ...current, notes: event.target.value }))
              }
              className="min-h-20 border-input bg-card text-content-strong"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || !canSubmit}>
              {isPending ? "Registrando..." : "Registrar aporte"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
