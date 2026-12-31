"use client";

import { useState } from "react";

import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { CategoryScopeField } from "@/components/finance/category-scope-field";
import { FormSelect } from "@/components/finance/form-select";
import { TransactionDialogDiv3 } from "@/components/finance/transaction-dialog-transaction-dialog-div3";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { defaultCategoryScope, isBankImported } from "@/lib/category-scope";
import type { TransactionCategoryFieldsProps } from "@/lib/interfaces/transactions";
import { withCurrentOption } from "@/lib/utils/account-choice";
import { classifiedCategories, labelClassName, NOT_A_REFUND_VALUE, selectClassName } from "@/lib/utils/components/transaction-dialog";

/** What the entry counts as: its category, if an income is a refund, and if the choice becomes a rule. */
export function TransactionCategoryFields({ transaction, categories, selectedType, ...categoryProps }: TransactionCategoryFieldsProps) {
  const { formId, selectedCategoryId } = categoryProps;
  const [refundCategoryId, setRefundCategoryId] = useState(transaction?.refundCategoryId ?? NOT_A_REFUND_VALUE);
  const [scope, setScope] = useState(() => defaultCategoryScope([transaction?.description ?? ""]));
  const isIncome = selectedType === "income";
  const isRefund = isIncome && refundCategoryId !== NOT_A_REFUND_VALUE;
  const canBeRule = (isIncome || selectedType === "expense") && classifiedCategories(categories, selectedType).some((category) => category.id === selectedCategoryId);
  const asksScope = transaction && isBankImported(transaction.importFingerprint) && canBeRule && selectedCategoryId !== transaction.categoryId && !isRefund;
  return (
    <>
      {isRefund ? <input type="hidden" name="categoryId" value={selectedCategoryId} /> : <TransactionDialogDiv3 {...categoryProps} />}
      {isIncome ? (
        <div className="space-y-2">
          <Label htmlFor={`${formId}-refund`} className={labelClassName}>Estorno</Label>
          <FormSelect id={`${formId}-refund`} name="refundCategoryId" value={refundCategoryId} onValueChange={setRefundCategoryId} className={selectClassName}>
            <SelectItem value={NOT_A_REFUND_VALUE}>Não é estorno</SelectItem>
            {withCurrentOption(classifiedCategories(categories, "expense"), transaction?.refundCategory).map((category) => (
              <SelectItem key={category.id} value={category.id}><CategoryOptionLabel category={category} /></SelectItem>
            ))}
          </FormSelect>
          <p className="text-xs text-content">
            {isRefund ? "Reduz os gastos desta categoria no mês e não conta como receita. O saldo da conta não muda." : "Escolha a categoria do gasto que foi devolvido."}
          </p>
        </div>
      ) : null}
      {asksScope ? (
        <div className="md:col-span-2">
          <CategoryScopeField descriptions={[transaction.description]} value={scope} onChange={setScope} />
        </div>
      ) : null}
    </>
  );
}
