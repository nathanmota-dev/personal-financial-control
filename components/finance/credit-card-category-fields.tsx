"use client";

import { useState } from "react";

import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { CategoryScopeField } from "@/components/finance/category-scope-field";
import { FinanceField } from "@/components/finance/finance-field";
import { FormSelect } from "@/components/finance/form-select";
import { SelectItem } from "@/components/ui/select";
import { defaultCategoryScope } from "@/lib/category-scope";
import type { CreditCardCategoryFieldsProps } from "@/lib/interfaces/finance-fields";

export function CreditCardCategoryFields({ charge, categories, defaultCategoryId }: CreditCardCategoryFieldsProps) {
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [scope, setScope] = useState(() => defaultCategoryScope([charge?.description ?? ""]));
  return (
    <>
      <FinanceField label="Categoria">
        <FormSelect name="categoryId" value={categoryId} onValueChange={setCategoryId}>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              <CategoryOptionLabel category={category} />
            </SelectItem>
          ))}
        </FormSelect>
      </FinanceField>
      {charge?.isBankImported && categoryId !== charge.categoryId ? (
        <div className="order-last md:col-span-2">
          <CategoryScopeField descriptions={[charge.description]} value={scope} onChange={setScope} />
        </div>
      ) : null}
    </>
  );
}
