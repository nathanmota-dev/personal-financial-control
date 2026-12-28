import type { TransactionRow, TransferRow } from "@/lib/interfaces/transactions";
import { matchesTextSearch } from "@/lib/text-search";

export const TRANSACTION_SEARCH_PARAM = "q";
export const MAX_SEARCH_LENGTH = 100;

export function readTransactionSearch(value: string | string[] | null | undefined) {
  return typeof value === "string" ? value.slice(0, MAX_SEARCH_LENGTH) : "";
}

/** Reads "45,90", "1.234,56", "R$ 45" or "45.90". Without cents, "45" stands for everything from 45,00 to 45,99. */
function parseAmount(search: string) {
  const text = search.replace(/^[-+−]?\s*(?:R\$)?\s*/iu, "").trim();
  const match = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/u.exec(text) ?? /^(\d+)\.(\d{1,2})$/u.exec(text);
  if (!match) return null;
  const [, whole, decimals] = match;
  const reais = Number(whole.replaceAll(".", ""));
  return decimals ? { from: reais * 100 + Number(decimals.padEnd(2, "0")), to: reais * 100 + Number(decimals.padEnd(2, "0")) } : { from: reais * 100, to: reais * 100 + 99 };
}

function matcher(search: string) {
  const text = search.trim();
  const amount = parseAmount(text);
  return (amountCents: number, texts: Array<string | null | undefined>) =>
    !text || (amount !== null && amountCents >= amount.from && amountCents <= amount.to) || texts.some((value) => value && matchesTextSearch(value, text));
}

export function searchTransactions(transactions: TransactionRow[], search: string) {
  const matches = matcher(search);
  return transactions.filter((row) => matches(row.amountCents, [row.description, row.notes, row.category?.name, row.refundCategory?.name, row.account?.name]));
}

export function searchTransfers(transfers: TransferRow[], search: string) {
  const matches = matcher(search);
  return transfers.filter((row) => matches(row.amountCents, [row.description, row.fromAccount?.name, row.toAccount?.name]));
}
