"use client";

import { Pause,Play,Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState,useTransition } from "react";
import { toast } from "sonner";

import {
deleteRecurringTemplateAction,
pauseRecurringTemplateAction,
updateRecurringTemplateAction,
} from "@/app/actions/finance";
import { Button } from "@/components/ui/button";
import {
Dialog,
DialogContent,
DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle,
DialogTrigger,
} from "@/components/ui/dialog";
import type {
RecurringActionButtonProps,
RecurringDeleteDialogProps,
RecurringDeleteMode,
} from "@/lib/interfaces/recurring";
import { resetRecurringGeneration } from "@/lib/recurring-generation-session";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function PauseRecurringButton({ id }: RecurringActionButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function pause() {
    startTransition(async () => {
      const result = await pauseRecurringTemplateAction(id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }

      toast.success("Recorrência pausada.");
      router.refresh();
    });
  }

  return (
    <Button variant="ghost" size="icon-sm" aria-label="Pausar" title="Pausar" disabled={isPending} onClick={pause}>
      <Pause className="size-4" />
    </Button>
  );
}

export function ResumeRecurringButton({ id }: RecurringActionButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function resume() {
    startTransition(async () => {
      const result = await updateRecurringTemplateAction({ id, status: "active" });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }

      resetRecurringGeneration();
      toast.success("Recorrência retomada.");
      router.refresh();
    });
  }

  return (
    <Button variant="ghost" size="icon-sm" aria-label="Retomar" title="Retomar" className="text-success" disabled={isPending} onClick={resume}>
      <Play className="size-4" />
    </Button>
  );
}

export function RecurringDeleteDialog({ id }: RecurringDeleteDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function deleteWithMode(mode: RecurringDeleteMode) {
    startTransition(async () => {
      const result = await deleteRecurringTemplateAction(id, mode);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }

      toast.success(
        mode === "keep_history"
          ? "Recorrência excluída; histórico mantido."
          : "Recorrência e histórico excluídos."
      );
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Excluir" title="Excluir" className="text-content hover:bg-danger-soft hover:text-danger" disabled={isPending}>
          <Trash2 className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.danger} eyebrow="Ação definitiva">
          <DialogTitle>Excluir recorrência?</DialogTitle>
          <DialogDescription>
            Escolha o que fazer com os lançamentos que foram gerados por esta regra. Lançamentos manuais nunca entram nesta exclusão.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            className="h-auto items-start justify-between gap-4 rounded-[14px] border-border bg-card px-4 py-3.5 text-left whitespace-normal hover:border-brand hover:bg-brand/10"
            onClick={() => deleteWithMode("keep_history")}
          >
            <span>
              <span className="block text-[13px] font-semibold text-content-strong">Manter histórico</span>
              <span className="mt-1 block text-xs font-normal leading-5 text-content">
                Remove somente a regra e preserva os lançamentos já gerados.
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">Recomendado</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            className="h-auto items-start justify-between gap-4 rounded-[14px] px-4 py-3.5 text-left whitespace-normal"
            onClick={() => deleteWithMode("delete_history")}
          >
            <span>
              <span className="block text-[13px] font-semibold">Excluir histórico</span>
              <span className="mt-1 block text-xs font-normal leading-5 text-danger/80">
                Remove a regra e todos os lançamentos vinculados a ela.
              </span>
            </span>
          </Button>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" disabled={isPending} onClick={() => setOpen(false)}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
