"use client";


import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";

import { ChangeHistoryLink } from "@/components/finance/change-history-link";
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
import { centsToMoneyInput } from "@/lib/finance-ui";
import { submitInTransition } from "@/lib/submit-in-transition";
import { withCurrentOption } from "@/lib/utils/account-choice";
import type { TransferDialogDialog1Props } from "@/lib/interfaces/render/transaction-actions-transfer-dialog-dialog1";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function TransferDialogDialog1({ open, setOpen, canTransfer, startTransition, onSubmit, accounts, month, isPending, transfer, trigger }: TransferDialogDialog1Props) {
  const [fromOptions, toOptions] = [transfer?.fromAccount, transfer?.toAccount].map((current) => withCurrentOption(accounts, current).map((account) => (
    <SelectItem key={account.id} value={account.id}>
      <span data-user-content>{account.name}</span>
    </SelectItem>
  )));
  return (
<Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button variant="outline">Nova transferência</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.transfer} eyebrow="Transferências">
          <DialogTitle>{transfer ? "Editar transferência" : "Transferência entre contas"}</DialogTitle>
          <DialogDescription>
            Mova saldo entre duas contas suas. A transferência não entra como
            receita nem despesa no mês.
          </DialogDescription>
        </DialogHeader>
        {canTransfer ? (
          <form
            onSubmit={submitInTransition(startTransition, onSubmit)}
            className="grid gap-4"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FinanceField label="Conta de origem">
                <FormSelect name="fromAccountId" defaultValue={transfer?.fromAccountId ?? accounts[0]?.id}>
                  {fromOptions}
                </FormSelect>
              </FinanceField>
              <FinanceField label="Conta de destino">
                <FormSelect
                  name="toAccountId"
                  defaultValue={transfer?.toAccountId ?? accounts[1]?.id ?? accounts[0]?.id}
                >
                  {toOptions}
                </FormSelect>
              </FinanceField>
              <FinanceField label="Valor (R$)">
                <MoneyInput name="amount" placeholder="0,00" defaultValue={transfer ? centsToMoneyInput(transfer.amountCents) : ""} required />
              </FinanceField>
              <FinanceField label="Descrição">
                <Input
                  name="description"
                  defaultValue={transfer?.description ?? ""}
                  placeholder="Ex.: reserva para a poupança"
                  required
                />
              </FinanceField>
              <FinanceField label="Data da transferência">
                <DatePickerField
                  name="transferDate"
                  value={transfer?.transferDate ?? `${month}-01`}
                  required
                />
              </FinanceField>
              <FinanceField label="Mês de competência">
                <MonthPickerField
                  name="competenceMonth"
                  value={transfer?.competenceMonth ?? month}
                  required
                />
              </FinanceField>
            </div>
            {transfer ? <ChangeHistoryLink recordId={transfer.id} /> : null}
            <DialogFooter cancelLabel="Cancelar">
              <Button type="submit" disabled={isPending}>
                {isPending ? "Salvando..." : transfer ? "Salvar alterações" : "Criar transferência"}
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
