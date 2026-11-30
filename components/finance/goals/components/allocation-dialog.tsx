"use client";


import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";

import { Button } from "@/components/ui/button";
import {
Dialog,

DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";

import type { AllocationDialogProps } from "../goals-types";
import { LabeledDateField } from "./labeled-date-field";
import { LabeledInput } from "./labeled-input";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function AllocationDialog({
  state,
  form,
  setForm,
  freeReserveCents,
  isPending,
  onOpenChange,
  onSubmit,
}: AllocationDialogProps) {
  const { formatCurrency } = useFinancialFormatter();
  const isRelease = state?.type === "manual_release";

  return (
    <Dialog open={Boolean(state)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.goalAllocation} eyebrow="Metas">
          <DialogTitle>{isRelease ? "Liberar saldo" : "Alocar saldo"}</DialogTitle>
          <DialogDescription>
            {state?.goal ? <span data-user-content>{state.goal.name}</span> : "Meta"}
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <LabeledInput monetary
            id="goal-allocation-amount"
            label="Valor"
            value={form.amount}
            placeholder="0,00"
            onChange={(event) =>
              setForm((current) => ({ ...current, amount: event.target.value }))
            }
          />
          <LabeledDateField
            id="goal-allocation-date"
            label="Data"
            value={form.occurredOn}
            onDateChange={(occurredOn) => setForm((current) => ({ ...current, occurredOn }))}
          />
          <div className="rounded-[14px] border border-border bg-surface px-4 py-3">
            <p className="text-[10px] font-bold tracking-wider text-content uppercase">
              {isRelease ? "Alocado nesta meta" : "Reserva livre"}
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-content-strong">
              {formatCurrency(isRelease ? state?.goal.allocatedCents ?? 0 : freeReserveCents)}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="goal-allocation-notes" className="text-xs font-medium text-content">
              Notas
            </Label>
            <Textarea
              id="goal-allocation-notes"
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
            <Button
              type="submit"
              disabled={isPending || !form.amount || !form.occurredOn}
            >
              {isPending ? "Salvando..." : isRelease ? "Liberar" : "Alocar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
