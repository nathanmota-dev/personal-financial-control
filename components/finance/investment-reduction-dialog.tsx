"use client";

import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";
import { buildInitialAmounts,groupSources,parseInputCents } from "@/lib/utils/components/investment-reduction-dialog";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import { InvestmentReductionDialogDiv2 } from "./investment-reduction-dialog-investment-reduction-dialog-div2";

import { useMemo,useState } from "react";

import { Button } from "@/components/ui/button";
import {
Dialog,

DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle,
} from "@/components/ui/dialog";
import type {
InvestmentReductionDialogProps,
InvestmentReductionSource,
} from "@/lib/interfaces/investment-reconciliation";

export function InvestmentReductionDialog({
  open,
  title,
  description,
  amountCents,
  sources,
  initialSelections = [],
  isPending = false,
  onOpenChange,
  onConfirm,
  onCancel,
  confirmLabel = "Confirmar redução",
  footerNote,
}: InvestmentReductionDialogProps) {
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    buildInitialAmounts(initialSelections)
  );

  const parsedSelections = useMemo(
    () =>
      sources
        .map((source) => ({
          sourceId: source.id,
          amountCents: parseInputCents(amounts[source.id] ?? ""),
        }))
        .filter((selection) => selection.amountCents > 0),
    [amounts, sources]
  );
  const selectedCents = parsedSelections.reduce(
    (total, selection) => total + selection.amountCents,
    0
  );
  const remainingCents = amountCents - selectedCents;
  const isClosed = remainingCents === 0;
  const groupedSources = useMemo(() => groupSources(sources), [sources]);

  function changeAmount(source: InvestmentReductionSource, value: string) {
    setAmounts((current) => ({ ...current, [source.id]: value }));
  }

  function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      onCancel?.();
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[min(92vh,760px)] overflow-hidden sm:max-w-2xl">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.investmentMovement} eyebrow="Investimentos">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <InvestmentReductionDialogDiv2 amountCents={amountCents} selectedCents={selectedCents} groupedSources={groupedSources} amounts={amounts} changeAmount={changeAmount} isClosed={isClosed} remainingCents={remainingCents} footerNote={footerNote} />

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => handleOpenChange(false)} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => onConfirm(parsedSelections)}
            disabled={isPending || !isClosed || parsedSelections.some((selection) => {
              const source = sources.find((item) => item.id === selection.sourceId);
              return !source || selection.amountCents > source.availableCents;
            })}
          >
            {isPending ? "Salvando..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
