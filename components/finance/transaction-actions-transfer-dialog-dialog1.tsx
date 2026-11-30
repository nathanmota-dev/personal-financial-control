"use client";


import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";

import { FinanceField } from "@/components/finance/finance-field";
import { FormSelect } from "@/components/finance/form-select";
import { MoneyInput } from "@/components/finance/money-input";
import { SetupCallout } from "@/components/finance/setup-dialogs";
import { Button } from "@/components/ui/button";
import {
Dialog,

DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle,
DialogTrigger,
} from "@/components/ui/dialog";
import { DatePickerField } from "@/components/ui/date-picker-field";
import { Input } from "@/components/ui/input";
import { MonthPickerField } from "@/components/ui/month-picker-field";
import { SelectItem } from "@/components/ui/select";
import type { TransferDialogDialog1Props } from "@/lib/interfaces/render/transaction-actions-transfer-dialog-dialog1";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function TransferDialogDialog1({ open, setOpen, canTransfer, startTransition, onSubmit, accounts, month, isPending }: TransferDialogDialog1Props) {
  const accountOptions = accounts.map((account) => (
    <SelectItem key={account.id} value={account.id}>
      <span data-user-content>{account.name}</span>
    </SelectItem>
  ));
  return (
<Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Nova transferência</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.transfer} eyebrow="Transferências">
          <DialogTitle>Transferência entre contas</DialogTitle>
          <DialogDescription>
            Mova saldo entre duas contas suas. A transferência não entra como
            receita nem despesa no mês.
          </DialogDescription>
        </DialogHeader>
        {canTransfer ? (
          <form
            action={(formData) =>
              startTransition(() => void onSubmit(formData))
            }
            className="grid gap-4"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FinanceField label="Conta de origem">
                <FormSelect name="fromAccountId" defaultValue={accounts[0]?.id}>
                  {accountOptions}
                </FormSelect>
              </FinanceField>
              <FinanceField label="Conta de destino">
                <FormSelect
                  name="toAccountId"
                  defaultValue={accounts[1]?.id ?? accounts[0]?.id}
                >
                  {accountOptions}
                </FormSelect>
              </FinanceField>
              <FinanceField label="Valor (R$)">
                <MoneyInput name="amount" placeholder="0,00" required />
              </FinanceField>
              <FinanceField label="Descrição">
                <Input
                  name="description"
                  placeholder="Ex.: reserva para a poupança"
                  required
                />
              </FinanceField>
              <FinanceField label="Data da transferência">
                <DatePickerField
                  name="transferDate"
                  value={`${month}-01`}
                  required
                />
              </FinanceField>
              <FinanceField label="Mês de competência">
                <MonthPickerField
                  name="competenceMonth"
                  value={month}
                  required
                />
              </FinanceField>
            </div>
            <DialogFooter cancelLabel="Cancelar">
              <Button type="submit" disabled={isPending}>
                {isPending ? "Salvando..." : "Criar transferência"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <SetupCallout
            title="Transferência indisponível"
            description="Cadastre pelo menos duas contas para movimentar saldo entre origem e destino."
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
