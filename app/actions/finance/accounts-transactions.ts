"use server";

import { requireActionSession } from "@/lib/auth/server";
import { archiveAccount,createAccount,updateAccount } from "@/lib/server/accounts";
import {
archiveCategory,
createCategory,
deleteCategory,
updateCategory,
} from "@/lib/server/categories";
import { createTransaction,deleteTransaction,updateTransaction,updateTransactionsCategory } from "@/lib/server/transactions";
import { runFinanceAction, runScreenChange } from "./action-runtime";

export async function createAccountAction(input: Parameters<typeof createAccount>[0]) {
  await requireActionSession();
  return runScreenChange(() => createAccount(input));
}

export async function updateAccountAction(input: Parameters<typeof updateAccount>[0]) {
  await requireActionSession();
  return runScreenChange(() => updateAccount(input));
}

export async function archiveAccountAction(id: string) {
  await requireActionSession();
  return runScreenChange(() => archiveAccount(id));
}

export async function createCategoryAction(input: Parameters<typeof createCategory>[0]) {
  await requireActionSession();
  return runScreenChange(() => createCategory(input));
}

export async function updateCategoryAction(input: Parameters<typeof updateCategory>[0]) {
  await requireActionSession();
  return runFinanceAction(() => updateCategory(input));
}

export async function archiveCategoryAction(id: string) {
  await requireActionSession();
  return runScreenChange(() => archiveCategory(id));
}

export async function deleteCategoryAction(id: string) {
  await requireActionSession();
  await runScreenChange(() => deleteCategory(id));
}

export async function createTransactionAction(input: Parameters<typeof createTransaction>[0]) {
  await requireActionSession();
  return runFinanceAction(() => createTransaction(input));
}

export async function updateTransactionAction(input: Parameters<typeof updateTransaction>[0]) {
  await requireActionSession();
  return runFinanceAction(() => updateTransaction(input));
}

export async function updateTransactionsCategoryAction(input: Parameters<typeof updateTransactionsCategory>[0]) {
  await requireActionSession();
  return runFinanceAction(() => updateTransactionsCategory(input));
}

export async function deleteTransactionAction(id: string) {
  await requireActionSession();
  return runFinanceAction(async () => {
    await deleteTransaction(id);
    return null;
  });
}
