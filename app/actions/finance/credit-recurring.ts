"use server";

import { requireActionSession } from "@/lib/auth/server";
import type { BillPaymentResult } from "@/lib/interfaces/bill-payment";
import {
createCreditCardCharge,
deleteCreditCardCharge,
updateCreditCardCharge,
} from "@/lib/server/credit-card";
import {
canUndoRecurringPayment,
createRecurringTemplate,
deleteRecurringTemplate,
generateRecurringTransactions,
markRecurringExpensePaid,
pauseRecurringTemplate,
unmarkRecurringExpensePaid,
updateRecurringTemplate,
} from "@/lib/server/recurring";
import { createTransfer, deleteTransfer, updateTransfer } from "@/lib/server/transfers";
import { runFinanceAction, runScreenChange } from "./action-runtime";

export async function createTransferAction(input: Parameters<typeof createTransfer>[0]) {
  await requireActionSession();
  return runFinanceAction(() => createTransfer(input));
}

export async function updateTransferAction(input: Parameters<typeof updateTransfer>[0]) {
  await requireActionSession();
  return runFinanceAction(() => updateTransfer(input));
}

export async function deleteTransferAction(id: string) {
  await requireActionSession();
  return runFinanceAction(async () => {
    await deleteTransfer(id);
    return null;
  });
}

export async function createCreditCardChargeAction(
  input: Parameters<typeof createCreditCardCharge>[0]
) {
  await requireActionSession();
  return runScreenChange(() => createCreditCardCharge(input));
}

export async function updateCreditCardChargeAction(
  input: Parameters<typeof updateCreditCardCharge>[0]
) {
  await requireActionSession();
  return runScreenChange(() => updateCreditCardCharge(input));
}

export async function deleteCreditCardChargeAction(id: string) {
  await requireActionSession();
  await runScreenChange(() => deleteCreditCardCharge(id));
}

export async function createRecurringTemplateAction(
  input: Parameters<typeof createRecurringTemplate>[0]
) {
  await requireActionSession();
  return runFinanceAction(() => createRecurringTemplate(input));
}

export async function updateRecurringTemplateAction(
  input: Parameters<typeof updateRecurringTemplate>[0]
) {
  await requireActionSession();
  return runFinanceAction(() => updateRecurringTemplate(input));
}

export async function pauseRecurringTemplateAction(id: string) {
  await requireActionSession();
  return runFinanceAction(() => pauseRecurringTemplate(id));
}

export async function deleteRecurringTemplateAction(
  id: string,
  mode: Parameters<typeof deleteRecurringTemplate>[1]
) {
  await requireActionSession();
  return runFinanceAction(async () => {
    await deleteRecurringTemplate(id, mode);
    return null;
  });
}

export async function generateRecurringTransactionsAction(month: string) {
  await requireActionSession();
  return runFinanceAction(() => generateRecurringTransactions(month));
}

export async function markRecurringExpensePaidAction(templateId: string, month: string) {
  await requireActionSession();
  return runFinanceAction(async () => {
    await markRecurringExpensePaid(templateId, month);
    const result: BillPaymentResult = { canUndo: await canUndoRecurringPayment(templateId, month) };
    return result;
  });
}

export async function unmarkRecurringExpensePaidAction(templateId: string, month: string) {
  await requireActionSession();
  return runFinanceAction(async () => {
    await unmarkRecurringExpensePaid(templateId, month);
    return null;
  });
}
