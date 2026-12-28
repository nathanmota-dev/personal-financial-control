import { and, eq } from "drizzle-orm";

import { pluggyImportLedger, pluggyTransferHolds, transfers } from "@/lib/db/schema";
import { currentTimestamp } from "@/lib/server/finance";
import type { TransactionDbTransaction } from "@/lib/server/transactions/validation";

/**
 * Call it before changing or deleting a transfer. A transfer that only one bank has reported waits for the other side,
 * and the import recognizes that side by the amount, the date and the accounts. This keeps the original ones, so a
 * transfer that the user edited or deleted is neither created again nor duplicated. The first values win, because the
 * bank does not know about later edits.
 */
export async function holdHalfImportedTransfer(tx: TransactionDbTransaction, transfer: typeof transfers.$inferSelect) {
  const entries = await tx.query.pluggyImportLedger.findMany({
    where: and(eq(pluggyImportLedger.localTable, "transfers"), eq(pluggyImportLedger.localId, transfer.id)),
  });
  // Typed by hand, or already recorded from both banks.
  if (entries.length !== 1) return;
  const other = (await tx.query.pluggySettings.findFirst())?.otherOwnAccountId;
  if (!other || (transfer.toAccountId !== other && transfer.fromAccountId !== other)) return;
  if (await tx.query.pluggyTransferHolds.findFirst({ where: eq(pluggyTransferHolds.transferId, transfer.id) })) return;
  const waitsForCredit = transfer.toAccountId === other;
  await tx.insert(pluggyTransferHolds).values({
    transferId: transfer.id,
    knownAccountId: waitsForCredit ? transfer.fromAccountId : transfer.toAccountId,
    direction: waitsForCredit ? "CREDIT" : "DEBIT",
    amountCents: transfer.amountCents,
    transferDate: transfer.transferDate,
    updatedAt: currentTimestamp(),
  });
}
