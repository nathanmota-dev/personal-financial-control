import { eq } from "drizzle-orm";
import { z } from "zod";

import type { AppDb } from "@/lib/db";
import { getFinanceDatabase } from "@/lib/db";
import { transfers } from "@/lib/db/schema";
import { getAccountById } from "@/lib/server/accounts";
import type { TransactionDb } from "@/lib/server/transactions";
import type { TransactionDbTransaction } from "@/lib/server/transactions/validation";
import { invariant } from "@/lib/server/errors";
import { currentTimestamp,normalizeCompetenceMonth,normalizeDate,serializeTimestamps } from "@/lib/server/finance";
import { holdHalfImportedTransfer } from "@/lib/server/pluggy/transfer-holds";

const transferSchema = z.object({
  fromAccountId: z.string().uuid(),
  toAccountId: z.string().uuid(),
  amountCents: z.number().int().positive(),
  transferDate: z.string(),
  competenceMonth: z.string(),
  description: z.string().trim().min(1),
});
const updateTransferSchema = transferSchema.partial().extend({ id: z.string().uuid() });

type TransferValues = z.infer<typeof transferSchema>;
type TransferRow = typeof transfers.$inferSelect;

async function resolveDb(database?: TransactionDb) {
  return database ?? getFinanceDatabase();
}

/** Transfers only move account balances: no investment, reserve or goal record points to one, so both sides are all there is to check. */
async function validateTransfer(input: TransferValues, db: TransactionDb): Promise<TransferValues> {
  const values = { ...input, transferDate: normalizeDate(input.transferDate), competenceMonth: normalizeCompetenceMonth(input.competenceMonth) };
  invariant(
    values.fromAccountId !== values.toAccountId,
    "INVALID_TRANSFER",
    "Transfer origin and destination must be different."
  );

  const [fromAccount, toAccount] = await Promise.all([
    getAccountById(values.fromAccountId, db),
    getAccountById(values.toAccountId, db),
  ]);

  invariant(!fromAccount.isArchived, "ACCOUNT_ARCHIVED", "Origin account is archived.");
  invariant(!toAccount.isArchived, "ACCOUNT_ARCHIVED", "Destination account is archived.");
  return values;
}

export async function createTransfer(input: z.input<typeof transferSchema>, database?: TransactionDb) {
  const db = await resolveDb(database);
  const values = await validateTransfer(transferSchema.parse(input), db);
  const [transfer] = await db
    .insert(transfers)
    .values({
      ...values,
      updatedAt: currentTimestamp(),
    })
    .returning();

  return serializeTimestamps(transfer);
}

async function getTransferById(id: string, db: TransactionDb): Promise<TransferRow> {
  const transfer = await db.query.transfers.findFirst({ where: eq(transfers.id, id) });
  invariant(transfer, "TRANSFER_NOT_FOUND", "Esta transferência não existe mais.", 404);
  return transfer;
}

/** Runs in the caller's database transaction, so the hold and the change cannot exist without each other. */
export async function updateTransferInTransaction(input: z.input<typeof updateTransferSchema>, tx: TransactionDbTransaction) {
  const { id, ...patch } = updateTransferSchema.parse(input);
  const existing = await getTransferById(id, tx);
  const values = await validateTransfer({
    fromAccountId: patch.fromAccountId ?? existing.fromAccountId,
    toAccountId: patch.toAccountId ?? existing.toAccountId,
    amountCents: patch.amountCents ?? existing.amountCents,
    transferDate: patch.transferDate ?? existing.transferDate,
    competenceMonth: patch.competenceMonth ?? existing.competenceMonth,
    description: patch.description ?? existing.description,
  }, tx);
  const movedMoney = values.amountCents !== existing.amountCents || values.transferDate !== existing.transferDate
    || values.fromAccountId !== existing.fromAccountId || values.toAccountId !== existing.toAccountId;
  if (movedMoney) await holdHalfImportedTransfer(tx, existing);
  const [updated] = await tx.update(transfers).set({ ...values, updatedAt: currentTimestamp() }).where(eq(transfers.id, id)).returning();
  return serializeTimestamps(updated);
}

export async function deleteTransferInTransaction(id: string, tx: TransactionDbTransaction) {
  await holdHalfImportedTransfer(tx, await getTransferById(id, tx));
  await tx.delete(transfers).where(eq(transfers.id, id));
}

export async function updateTransfer(input: z.input<typeof updateTransferSchema>, database?: AppDb) {
  const db = database ?? await getFinanceDatabase();
  return db.transaction((tx) => updateTransferInTransaction(input, tx));
}

export async function deleteTransfer(id: string, database?: AppDb) {
  const db = database ?? await getFinanceDatabase();
  await db.transaction((tx) => deleteTransferInTransaction(id, tx));
}

export async function listTransfers(
  filters: { competenceMonth?: string; accountId?: string } = {},
  database?: AppDb
) {
  const db = await resolveDb(database);
  const rows = await db.query.transfers.findMany({
    where: (table, { and, or, eq: equals }) =>
      and(
        filters.competenceMonth
          ? equals(table.competenceMonth, normalizeCompetenceMonth(filters.competenceMonth))
          : undefined,
        filters.accountId
          ? or(
              equals(table.fromAccountId, filters.accountId),
              equals(table.toAccountId, filters.accountId)
            )
          : undefined
      ),
    with: {
      fromAccount: true,
      toAccount: true,
    },
  });

  return rows.map((row) => ({
    ...serializeTimestamps(row),
    fromAccount: row.fromAccount ? serializeTimestamps(row.fromAccount) : null,
    toAccount: row.toAccount ? serializeTimestamps(row.toAccount) : null,
  }));
}
