"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { CurrencyInput } from "@/components/finance/calculators/currency-input";
import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";
import { ReserveShortcutButtons } from "@/components/finance/reserve-shortcut-buttons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BankReserveDialogProps } from "@/lib/interfaces/components/bank-reserve";
import { bankReserveShortcuts, formatReserveInput, parseReserveInput } from "@/lib/utils/components/bank-reserve";
import { BankReserveSubmit } from "@/lib/utils/component-actions/bank-reserve-submit";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function BankReserveDialog({ split, open, onOpenChange }: BankReserveDialogProps) {
  const router = useRouter();
  const { formatCurrency } = useFinancialFormatter();
  const [isPending, startTransition] = useTransition();
  const [value, setValue] = useState(formatReserveInput(split.reserveCents));
  const parsed = parseReserveInput(value);
  const invalid = parsed === null;
  const reserveCents = parsed ?? 0;
  const aboveTotal = reserveCents > split.totalCents;
  const portfolioCents = invalid || aboveTotal ? 0 : split.totalCents - reserveCents;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.reserve} eyebrow="Reserva">
          <DialogTitle>Quanto é reserva?</DialogTitle>
          <DialogDescription>
            Do total que o banco informou, defina a parte que é reserva de emergência. O restante fica como investimentos. O valor só muda quando você ajustar aqui.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(() => void BankReserveSubmit({ reserveCents, router, onDone: () => onOpenChange(false) }));
          }}
        >
          <CurrencyInput id="bank-reserve-amount" label="Reserva" value={value} onValueChange={setValue} />
          <ReserveShortcutButtons shortcuts={bankReserveShortcuts(split.totalCents)} onPick={(cents) => setValue(formatReserveInput(cents))} />
          <dl className="grid grid-cols-3 gap-4 rounded-[14px] border border-border bg-surface p-4 text-xs">
            <div className="min-w-0"><dt className="text-[10px] font-bold tracking-wider text-content uppercase">Total investido</dt><dd className="mt-1 text-[15px] font-semibold text-content-strong">{formatCurrency(split.totalCents)}</dd></div>
            <div className="min-w-0"><dt className="text-[10px] font-bold tracking-wider text-content uppercase">Reserva</dt><dd className="mt-1 text-[15px] font-semibold text-content-strong">{formatCurrency(invalid || aboveTotal ? 0 : reserveCents)}</dd></div>
            <div className="min-w-0"><dt className="text-[10px] font-bold tracking-wider text-content uppercase">Investimentos</dt><dd className="mt-1 text-[15px] font-semibold text-content-strong">{formatCurrency(portfolioCents)}</dd></div>
          </dl>
          {aboveTotal ? <p role="alert" className="text-xs text-destructive">A reserva não pode passar do total investido.</p> : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={isPending || invalid || aboveTotal}>{isPending ? "Salvando..." : "Salvar reserva"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
