"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RecurringMatchToleranceFieldsProps } from "@/lib/interfaces/recurring";
import { DEFAULT_MATCH_AMOUNT_PERCENT, DEFAULT_MATCH_DAY_WINDOW, MAX_MATCH_AMOUNT_PERCENT, MAX_MATCH_DAY_WINDOW } from "@/lib/recurring-matching";
import { recurringFieldClassName, recurringFieldLabelClassName } from "@/lib/utils/components/recurring-dialog";

/** How far a real entry may be from the rule and still be recognised as its payment. */
export function RecurringMatchToleranceFields({ formId, template }: RecurringMatchToleranceFieldsProps) {
  const hintId = `${formId}-match-hint`;
  const fields = [
    { name: "matchAmountPercent", label: "Diferença de valor aceita (%)", max: MAX_MATCH_AMOUNT_PERCENT, fallback: DEFAULT_MATCH_AMOUNT_PERCENT, value: template?.matchAmountPercent },
    { name: "matchDayWindow", label: "Diferença de dias aceita", max: MAX_MATCH_DAY_WINDOW, fallback: DEFAULT_MATCH_DAY_WINDOW, value: template?.matchDayWindow },
  ];
  return (
    <fieldset className="grid gap-4 md:col-span-2 md:grid-cols-2">
      <legend className="mb-3 text-sm font-semibold text-content-strong">Reconhecimento do pagamento</legend>
      {fields.map((field) => (
        <div key={field.name} className="space-y-2">
          <Label htmlFor={`${formId}-${field.name}`} className={recurringFieldLabelClassName}>{field.label}</Label>
          <Input
            id={`${formId}-${field.name}`}
            name={field.name}
            type="number"
            inputMode="numeric"
            min={0}
            max={field.max}
            step={1}
            defaultValue={field.value ?? ""}
            placeholder={String(field.fallback)}
            aria-describedby={hintId}
            className={recurringFieldClassName}
          />
        </div>
      ))}
      <p id={hintId} className="text-xs leading-5 text-content md:col-span-2">
        {`Um lançamento do banco só é ligado sozinho a esta recorrência dentro destes limites. Em branco, vale o padrão: ${DEFAULT_MATCH_AMOUNT_PERCENT}% e ${DEFAULT_MATCH_DAY_WINDOW} dias.`}
      </p>
    </fieldset>
  );
}
