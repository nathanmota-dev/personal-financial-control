"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";
import { extractErrorMessage } from "@/lib/finance-ui";
import type { ConfirmActionDialogProps } from "@/lib/interfaces/finance-presentation";

/** A deletion unless the caller names another action. */
export function ConfirmActionDialog({ eyebrow, title, description, successMessage, onConfirm, trigger, confirmLabel = "Excluir", pendingLabel = "Excluindo...", illustration = DIALOG_ILLUSTRATIONS.danger, variant = "destructive" }: ConfirmActionDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      try {
        const result = await onConfirm();
        if (!result.ok) {
          toast.error(result.error.message);
          return;
        }
        toast.success(successMessage);
        setOpen(false);
        router.refresh();
      } catch (error) {
        toast.error(extractErrorMessage(error));
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="ghost" size="icon-sm" aria-label={title} className="text-content hover:bg-danger-soft hover:text-danger">
            <Trash2 className="size-4" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader illustration={illustration} eyebrow={eyebrow}>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant={variant} disabled={isPending} onClick={confirm}>{isPending ? pendingLabel : confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
