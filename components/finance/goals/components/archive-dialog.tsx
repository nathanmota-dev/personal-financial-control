"use client";


import { Button } from "@/components/ui/button";
import {
Dialog,
DialogContent,
DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle,
} from "@/components/ui/dialog";

import type { ArchiveDialogProps } from "../goals-types";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function ArchiveDialog({
  goal,
  isPending,
  onOpenChange,
  onSubmit,
}: ArchiveDialogProps) {
  return (
    <Dialog open={Boolean(goal)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.goal} eyebrow="Metas">
          <DialogTitle>Arquivar meta</DialogTitle>
          <DialogDescription>
            {goal ? <span data-user-content>{goal.name}</span> : "Meta"}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm leading-6 text-content">
          A meta sai dos cards e gráficos principais. O histórico permanece
          preservado para consulta.
        </p>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={onSubmit}
          >
            {isPending ? "Arquivando..." : "Arquivar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
