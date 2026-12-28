"use client";

import { useRouter } from "next/navigation";
import { useEffect,useRef,useState,useTransition } from "react";
import { toast } from "sonner";
import { TransferDialogDialog1 } from "./transaction-actions-transfer-dialog-dialog1";

import {
createTransferAction,
updateTransferAction,
} from "@/app/actions/finance";
import { extractErrorMessage,moneyInputToCents } from "@/lib/finance-ui";
import type { TransferDialogProps } from "@/lib/interfaces/transactions";

export function TransferDialog({ accounts, month, commandId, transfer, trigger }: TransferDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const handledCommandId = useRef<string | null>(null);
  const canTransfer = accounts.length >= 2;

  useEffect(() => {
    if (!commandId || handledCommandId.current === commandId) return;
    handledCommandId.current = commandId;
    setOpen(true);
  }, [commandId]);

  async function onSubmit(formData: FormData) {
    try {
      const payload = {
        fromAccountId: String(formData.get("fromAccountId")),
        toAccountId: String(formData.get("toAccountId")),
        amountCents: moneyInputToCents(String(formData.get("amount"))),
        transferDate: String(formData.get("transferDate")),
        competenceMonth: String(formData.get("competenceMonth")),
        description: String(formData.get("description")),
      };
      const result = transfer ? await updateTransferAction({ id: transfer.id, ...payload }) : await createTransferAction(payload);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(transfer ? "Transferência atualizada." : "Transferência criada.");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(extractErrorMessage(error));
    }
  }

  return (
    <TransferDialogDialog1 open={open} setOpen={setOpen} canTransfer={canTransfer} startTransition={startTransition} onSubmit={onSubmit} accounts={accounts} month={month} isPending={isPending} transfer={transfer} trigger={trigger} />
  );
}
