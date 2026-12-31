"use client";

import { CreditCardCategoryFields } from "@/components/finance/credit-card-category-fields";
import { FinanceField } from "@/components/finance/finance-field";
import { DialogAmountField } from "@/components/finance/dialog-amount-field";
import { Button } from "@/components/ui/button";
import { DatePickerField } from "@/components/ui/date-picker-field";
import {
DialogFooter
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitInTransition } from "@/lib/submit-in-transition";
import type { CreditCardPurchaseDialogForm1Props } from "@/lib/interfaces/render/credit-card-purchase-dialog-credit-card-purchase-dialog-form1";
import { centsToInputValue } from "@/lib/utils/components/credit-card-purchase-dialog";

export function CreditCardPurchaseDialogForm1({ startTransition, onSubmit, defaultCategoryId, categories, purchaseDateFieldId, purchaseDate, setPurchaseDate, charge, isPending, isEditing }: CreditCardPurchaseDialogForm1Props) {
  return (
<form
            onSubmit={submitInTransition(startTransition, onSubmit)}
            className="grid gap-4"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <DialogAmountField
                name="amount"
                label="Valor total (R$)"
                defaultValue={charge ? centsToInputValue(charge.totalAmountCents) : ""}
                className="md:col-span-2"
              />
              <CreditCardCategoryFields charge={charge} categories={categories} defaultCategoryId={defaultCategoryId} />
              <div className="grid gap-2">
                <Label
                  htmlFor={purchaseDateFieldId}
                  className="text-xs font-medium text-content"
                >
                  Data da compra
                </Label>
                <DatePickerField
                  id={purchaseDateFieldId}
                  name="purchaseDate"
                  value={purchaseDate}
                  required
                  onDateChange={(nextDate) => {
                    if (nextDate) setPurchaseDate(nextDate);
                  }}
                />
              </div>
              <FinanceField label="Parcelas">
                <Input
                  name="installmentCount"
                  type="number"
                  min="1"
                  max="60"
                  defaultValue={String(charge?.installmentCount ?? 1)}
                  placeholder="Quantidade de parcelas"
                />
              </FinanceField>
              <FinanceField label="Descrição da compra">
                <Input
                  name="description"

                  placeholder="Descrição da compra"
                  defaultValue={charge?.description ?? ""}
                />
              </FinanceField>
            </div>
            <FinanceField label="Observações">
              <Textarea
                name="notes"
                defaultValue={charge?.notes ?? ""}
                placeholder="Observações"
              />
            </FinanceField>
            <DialogFooter cancelLabel="Cancelar">
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Salvando..."
                  : isEditing
                    ? "Salvar alterações"
                    : "Criar compra"}
              </Button>
            </DialogFooter>
          </form>
  );
}
