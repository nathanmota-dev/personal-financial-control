"use client";

import { useId } from "react";

import { MoneyInput } from "@/components/finance/money-input";
import { Label } from "@/components/ui/label";
import type { DialogAmountFieldProps } from "@/lib/interfaces/finance-fields";
import { cn } from "@/lib/utils";

/** The value of the entry, drawn as the hero number of the dialog. */
export function DialogAmountField({ id, name, label, defaultValue, placeholder = "0,00", required, className }: DialogAmountFieldProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={inputId} className="text-xs font-medium text-content">{label}</Label>
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg font-semibold text-content">R$</span>
        <MoneyInput
          id={inputId}
          name={name}
          inputMode="decimal"
          required={required}
          defaultValue={defaultValue}
          placeholder={placeholder}
          className="h-14 rounded-[14px] pl-13 text-[28px] leading-none font-bold tracking-tight tabular-nums placeholder:text-content-subtle md:text-[28px]"
        />
      </div>
    </div>
  );
}
