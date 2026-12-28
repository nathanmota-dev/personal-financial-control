"use client";

import { useId } from "react";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { isPersonTransfer } from "@/lib/category-scope";
import type { CategoryScope } from "@/lib/interfaces/category-scope";
import type { CategoryScopeFieldProps } from "@/lib/interfaces/components/category-scope";
import { cn } from "@/lib/utils";

/** Asks if a category choice is only for these entries or also a rule for the next ones. */
export function CategoryScopeField({ descriptions, count = 1, value, onChange, disabled = false }: CategoryScopeFieldProps) {
  const fieldId = useId();
  const isPlural = count > 1;
  const options: Array<{ value: CategoryScope; label: string; description: string }> = [
    { value: "single", label: isPlural ? "Só estes" : "Só este", description: "Não cria regra para os próximos." },
    { value: "future", label: isPlural ? "Estes e os próximos" : "Este e os próximos", description: "Cria uma regra, que também vale para os pendentes com a mesma descrição." },
  ];
  return (
    <div className="space-y-2">
      <p id={fieldId} className="text-xs font-medium text-content">Aplicar a categoria a</p>
      <RadioGroup aria-labelledby={fieldId} name="categoryScope" value={value} onValueChange={(scope) => onChange(scope as CategoryScope)} disabled={disabled} className="gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <Label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-[14px] border px-3.5 py-3 font-normal transition-colors",
              value === option.value ? "border-brand bg-brand/10" : "border-border bg-card hover:bg-muted",
            )}
          >
            <RadioGroupItem value={option.value} aria-label={option.label} />
            <span>
              <span className="block text-[13px] font-semibold text-content-strong">{option.label}</span>
              <span className="mt-0.5 block text-[11px] leading-4 text-content-muted">{option.description}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      {descriptions.some(isPersonTransfer) ? <p className="text-xs text-content-muted">A mesma pessoa pode receber ou pagar por motivos diferentes, então Pix e TED só viram regra se você escolher.</p> : null}
    </div>
  );
}
