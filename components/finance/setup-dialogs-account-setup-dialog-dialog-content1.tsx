"use client";


import { DialogContent } from "@/components/finance/privacy/privacy-dialog-content";

import { FinanceField } from "@/components/finance/finance-field";
import { FormSelect } from "@/components/finance/form-select";
import { DialogAmountField } from "@/components/finance/dialog-amount-field";
import { Button } from "@/components/ui/button";
import {

DialogDescription,
DialogFooter,
DialogHeader,
DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectItem } from "@/components/ui/select";
import { ACCOUNT_TYPE_ICONS } from "@/lib/account-type-icons";
import {
accountTypeLabels,
centsToMoneyInput
} from "@/lib/finance-ui";
import type {
AccountRow
} from "@/lib/interfaces/finance-fields";
import type { AccountSetupDialogDialogContent1Props } from "@/lib/interfaces/render/setup-dialogs-account-setup-dialog-dialog-content1";
import { DIALOG_ILLUSTRATIONS } from "@/lib/dialog-illustrations";

export function AccountSetupDialogDialogContent1({ allowedTypes, account, startTransition, onSubmit, selectedAccountType, setSelectedAccountType, isPending }: AccountSetupDialogDialogContent1Props) {
  return (
<DialogContent className="sm:max-w-xl">
        <DialogHeader illustration={DIALOG_ILLUSTRATIONS.account} eyebrow="Contas">
          <DialogTitle>{account ? "Editar conta" : "Nova conta"}</DialogTitle>
          <DialogDescription>
            Crie a base para lançamentos, transferências e recorrências.
          </DialogDescription>
        </DialogHeader>
        <form
          action={(formData) => startTransition(() => void onSubmit(formData))}
          className="grid gap-5"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <FinanceField label="Nome">
              <Input
                name="name"
                defaultValue={account?.name ?? ""}
                placeholder="Ex.: Nubank, Carteira"
              />
            </FinanceField>
            <FinanceField label="Tipo de conta">
              <FormSelect
                name="type"
                value={selectedAccountType}
                onValueChange={(value) =>
                  setSelectedAccountType(value as AccountRow["type"])
                }
              >
                {(Object.keys(accountTypeLabels) as AccountRow["type"][]).filter((value) => !allowedTypes || allowedTypes.includes(value) || value === account?.type).map((value) => {
                  const Icon = ACCOUNT_TYPE_ICONS[value];
                  return (
                    <SelectItem key={value} value={value}>
                      <span className="flex items-center gap-2">
                        <Icon aria-hidden="true" className="size-4 text-content" />
                        {accountTypeLabels[value]}
                      </span>
                    </SelectItem>
                  );
                })}
              </FormSelect>
            </FinanceField>
          </div>
          <DialogAmountField
            name="initialBalance"
            label="Saldo inicial (R$)"
            defaultValue={
              account
                ? centsToMoneyInput(account.initialBalanceCents)
                : "0,00"
            }
          />
          {selectedAccountType === "credit" ? (
            <div className="grid gap-4 md:grid-cols-2">
              <FinanceField label="Dia do fechamento">
                <Input
                  name="creditClosingDay"
                  type="number"
                  min="1"
                  max="31"
                  defaultValue={account?.creditClosingDay ?? ""}
                  placeholder="Dia do fechamento"
                />
              </FinanceField>
              <FinanceField label="Dia do vencimento">
                <Input
                  name="creditDueDay"
                  type="number"
                  min="1"
                  max="31"
                  defaultValue={account?.creditDueDay ?? 10}
                  placeholder="Dia do vencimento"
                />
              </FinanceField>
            </div>
          ) : null}
          <DialogFooter cancelLabel="Cancelar">
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Salvando..."
                : account
                  ? "Salvar alterações"
                  : "Criar conta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
