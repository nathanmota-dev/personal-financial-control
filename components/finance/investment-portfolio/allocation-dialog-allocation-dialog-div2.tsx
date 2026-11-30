"use client";

import { PortfolioField } from "@/components/finance/investment-portfolio/portfolio-field";
import { MoneyInput } from "@/components/finance/money-input";
import type { AllocationDialogDiv2Props } from "@/lib/interfaces/render/allocation-dialog-allocation-dialog-div2";
import { DatePickerField } from "@/components/ui/date-picker-field";

export function AllocationDialogDiv2({ form, setForm }: AllocationDialogDiv2Props) {
  return (
<div className="grid gap-4 sm:grid-cols-2">
            <PortfolioField label="Valor alocado (R$)" htmlFor="allocation-amount">
              <MoneyInput
                id="allocation-amount"
                value={form.amount}
                onChange={(event) =>
                  setForm((current) => ({ ...current, amount: event.target.value }))
                }
                placeholder="0,00"
                inputMode="decimal"
                required
              />
            </PortfolioField>
            <PortfolioField label="Data da alocação" htmlFor="allocation-date">
              <DatePickerField
                id="allocation-date"
                value={form.allocatedOn}
                onDateChange={(allocatedOn) =>
                  setForm((current) => ({ ...current, allocatedOn: allocatedOn ?? "" }))
                }
              />
            </PortfolioField>
          </div>
  );
}
