"use client";

import { DayOfMonthGrid } from "@/components/finance/day-of-month-grid";
import { Button } from "@/components/ui/button";
import {
DialogContent,
DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle
} from "@/components/ui/dialog";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import type { CreditCardNextInvoiceCardDialogContent1Props } from "@/lib/interfaces/render/credit-card-next-invoice-card-credit-card-next-invoice-card-dialog-content1";

export function CreditCardNextInvoiceCardDialogContent1({ selectedDay, setSelectedDay, setOpen, isSaving, saveDueDay, creditDueDay }: CreditCardNextInvoiceCardDialogContent1Props) {
  return (
<DialogContent className="sm:max-w-md">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.dueDay} eyebrow="Cartões">
          <DialogTitle>Vencimento da fatura</DialogTitle>
          <DialogDescription>
            Escolha o dia do mês em que o cartão vence. A nova data será usada nas próximas projeções.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-[14px] border border-border bg-surface px-4 py-3">
          <p className="text-[10px] font-bold tracking-wider text-content uppercase">
            Vencimento mensal
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-content-strong">
            <span className="text-[40px] leading-[44px] font-bold tracking-tight tabular-nums">{selectedDay}</span>
            <span className="text-xs text-content">de cada mês</span>
          </p>
        </div>

        <DayOfMonthGrid selectedDay={selectedDay} onSelectDay={setSelectedDay} />

        <p className="text-xs leading-5 text-content-muted">
          Em meses mais curtos, o vencimento fica no último dia disponível.
        </p>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={isSaving}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void saveDueDay()} disabled={isSaving || selectedDay === creditDueDay}>
            {isSaving ? "Salvando..." : "Salvar dia"}
          </Button>
        </DialogFooter>
      </DialogContent>
  );
}
