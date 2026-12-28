import { and, eq } from "drizzle-orm";

import type { AppDb } from "@/lib/db";
import { getFinanceDatabase } from "@/lib/db";
import { changedFields } from "@/lib/change-fields";
import { runAsUndo } from "@/lib/db/change-origin";
import { changeHistory, creditCardBillPayments, recurringOccurrenceLinks, transactions, transfers } from "@/lib/db/schema";
import type { ChangeRecord, UndoRefusal } from "@/lib/interfaces/change-history";
import { DomainError, invariant } from "@/lib/server/errors";
import { currentTimestamp } from "@/lib/server/finance";
import { deleteTransactionInTransaction, updateTransactionInTransaction } from "@/lib/server/transactions/mutations";
import { getFundingLinkForTransaction } from "@/lib/server/transactions/queries";
import type { TransactionDbTransaction } from "@/lib/server/transactions/validation";
import { deleteTransferInTransaction, updateTransferInTransaction } from "@/lib/server/transfers";
import { readChange, undoRefusal } from "./record";

type TransactionRow = typeof transactions.$inferSelect;
type TransferRow = typeof transfers.$inferSelect;

const refusals: Record<NonNullable<UndoRefusal>, [code: string, message: string]> = {
  card: ["UNDO_CARD_CHARGE", "Compras no cartão são só para consulta: desfazer mexeria em parcelas e faturas."],
  undone: ["UNDO_ALREADY_DONE", "Esta alteração já foi desfeita."],
  investment: ["UNDO_INVESTMENT", "Movimentos de investimento não podem ser desfeitos aqui, porque também mudaram posições ou a reserva."],
  linked: ["UNDO_LINKED", "Este lançamento está ligado a uma fatura ou a um resgate, então não pode ser desfeito aqui."],
  changed: ["UNDO_CHANGED_SINCE", "Este registro mudou depois desta alteração. Desfaça antes a mais recente."],
};

function refuse(reason: UndoRefusal) {
  if (reason) throw new DomainError(...refusals[reason]);
}

function findCurrent(tx: TransactionDbTransaction, { entityType, entityId }: ChangeRecord) {
  return entityType === "transfer"
    ? tx.query.transfers.findFirst({ where: eq(transfers.id, entityId) })
    : tx.query.transactions.findFirst({ where: eq(transactions.id, entityId) });
}

/** Restoring into something archived or removed would leave a record that the screens cannot reach. */
async function assertUsable(tx: TransactionDbTransaction, accountIds: unknown[], categoryIds: unknown[] = []) {
  const [accounts, categories] = await Promise.all([tx.query.accounts.findMany(), tx.query.categories.findMany()]);
  const isUsable = (rows: Array<{ id: string; isArchived: boolean }>, id: unknown) => id == null || rows.some((row) => row.id === id && !row.isArchived);
  invariant(accountIds.every((id) => isUsable(accounts, id)), "UNDO_ACCOUNT_GONE", "A conta deste registro foi arquivada ou excluída. Reative-a antes de desfazer.");
  invariant(categoryIds.every((id) => isUsable(categories, id)), "UNDO_CATEGORY_GONE", "A categoria deste registro foi arquivada ou excluída. Reative-a antes de desfazer.");
}

/** The entry comes back with its own id, so the bank ledger and the older history still point to it. */
async function restoreTransaction(tx: TransactionDbTransaction, before: NonNullable<ChangeRecord["before"]>) {
  const { links, ...snapshot } = before;
  const row = { ...snapshot, createdAt: new Date(String(snapshot.createdAt)) } as unknown as TransactionRow;
  const { recurringTemplateId, competenceMonth, importFingerprint } = row;
  const templateIds = new Set([recurringTemplateId, ...(links?.occurrences ?? []).map((link) => link.recurringTemplateId)].filter(Boolean));
  const templates = await tx.query.recurringTemplates.findMany({ columns: { id: true } });
  invariant([...templateIds].every((id) => templates.some((template) => template.id === id)), "UNDO_RECURRENCE_GONE", "A recorrência deste lançamento foi excluída, então ele não pode voltar como era.");
  const [sameMonth, sameImport] = await Promise.all([
    recurringTemplateId ? tx.query.transactions.findFirst({ where: and(eq(transactions.recurringTemplateId, recurringTemplateId), eq(transactions.competenceMonth, competenceMonth)) }) : undefined,
    importFingerprint ? tx.query.transactions.findFirst({ where: eq(transactions.importFingerprint, importFingerprint) }) : undefined,
  ]);
  invariant(!sameMonth && !sameImport, "UNDO_REPLACED", "Já existe outro lançamento no lugar deste. Exclua-o antes de desfazer.");
  await tx.insert(transactions).values({ ...row, updatedAt: currentTimestamp() });
  const occurrences = (links?.occurrences ?? []).map((link) => ({ ...link, transactionId: row.id, updatedAt: currentTimestamp() }));
  if (occurrences.length) await tx.insert(recurringOccurrenceLinks).values(occurrences);
}

/** Only what this change touched goes back. The services also keep the rules of a normal edit. */
function previousFields({ entityType, before, after }: ChangeRecord) {
  return Object.fromEntries(changedFields(entityType, before, after).map((field) => [field, field === "notes" ? before![field] ?? "" : before![field] ?? null]));
}

async function undoTransaction(tx: TransactionDbTransaction, change: ChangeRecord) {
  const { before, entityId: id } = change;
  const [funding, payment] = await Promise.all([
    getFundingLinkForTransaction(id, tx),
    tx.query.creditCardBillPayments.findFirst({ where: eq(creditCardBillPayments.transactionId, id) }),
  ]);
  if (funding || payment) refuse("linked");
  if (!before) return deleteTransactionInTransaction(id, tx);
  await assertUsable(tx, [before.accountId], [before.categoryId, before.refundCategoryId]);
  if (change.after) await updateTransactionInTransaction({ id, ...previousFields(change) }, tx);
  else await restoreTransaction(tx, before);
}

async function undoTransfer(tx: TransactionDbTransaction, change: ChangeRecord) {
  const { before, entityId: id } = change;
  if (!before) return deleteTransferInTransaction(id, tx);
  await assertUsable(tx, [before.fromAccountId, before.toAccountId]);
  if (change.after) await updateTransferInTransaction({ id, ...previousFields(change) }, tx);
  else await tx.insert(transfers).values({ ...before, createdAt: new Date(String(before.createdAt)), updatedAt: currentTimestamp() } as unknown as TransferRow);
}

/** All or nothing, and recorded as a change of its own, which can be undone as well. */
export async function undoChange(id: string, database?: AppDb) {
  const db = database ?? await getFinanceDatabase();
  return db.transaction(async (tx) => {
    const row = await tx.query.changeHistory.findFirst({ where: eq(changeHistory.id, id) });
    invariant(row, "CHANGE_NOT_FOUND", "Esta alteração não existe mais.", 404);
    const change = readChange(row);
    const revert = await tx.query.changeHistory.findFirst({ where: eq(changeHistory.revertsId, id) });
    refuse(undoRefusal(change, await findCurrent(tx, change) ?? null, Boolean(revert)));
    await runAsUndo(change, async () => change.entityType === "transfer" ? undoTransfer(tx, change) : undoTransaction(tx, change));
    return { id, entityType: change.entityType, entityId: change.entityId };
  });
}
