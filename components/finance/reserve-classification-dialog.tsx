"use client";

import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ReserveClassificationDialogProps } from "@/lib/interfaces/components/reserve-shortcuts";
import { cn } from "@/lib/utils";

export function ReserveClassificationDialog({ open, onOpenChange, illustration, title, description, listClassName, children }: ReserveClassificationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader illustration={illustration} eyebrow="Reserva">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ul className={cn("max-h-[260px] divide-y divide-border overflow-y-auto", listClassName)}>{children}</ul>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}
