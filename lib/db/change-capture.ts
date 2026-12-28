/* eslint-disable @typescript-eslint/no-explicit-any -- Runs inside the generic Drizzle content adapter, which has no typed database. */
import { getTableName, inArray, or } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

import { changedFields } from "@/lib/change-fields";
import { currentChangeContext } from "@/lib/db/change-origin";
import { withContentIndexes } from "@/lib/db/content-indexes";
import { changeHistory, creditCardBillPayments, recurringOccurrenceLinks, transactionFundingLinks } from "@/lib/db/schema";
import type { CapturedChange, ChangeContext, ChangeEntity, DeletedTransactionLinks } from "@/lib/interfaces/change-history";

const trackedTables: Record<string, ChangeEntity> = {
  transactions: "transaction",
  transfers: "transfer",
  credit_card_charges: "credit_card_charge",
};
const unsavedKeys = new Set(["updatedAt"]);
const INSERT_BATCH_SIZE = 50;

export function isTrackedTable(table: SQLiteTable) {
  return getTableName(table) in trackedTables && !currentChangeContext().isDisabled;
}

/** A bulk import explains itself: the bank's entry is the first value, and only what happens later needs a record. */
function isBulkCreation({ origin }: ChangeContext, change: CapturedChange) {
  return !change.before && (origin === "pluggy" || origin === "import");
}

function snapshot(row: Record<string, unknown> | null) {
  if (!row) return null;
  return JSON.stringify(Object.fromEntries(Object.entries(row).filter(([key]) => !key.endsWith("Hash") && !unsavedKeys.has(key))));
}

function revertedChange({ undo }: ChangeContext, entityId: string) {
  if (!undo || undo.isRecorded || undo.entityId !== entityId) return null;
  undo.isRecorded = true;
  return undo.changeId;
}

/** Runs inside the transaction that made the change, so neither can exist without the other. */
export async function captureChanges(db: any, table: SQLiteTable, changes: CapturedChange[]) {
  const entityType = trackedTables[getTableName(table)];
  const context = currentChangeContext();
  const rows = changes
    .filter((change) => !isBulkCreation(context, change) && changedFields(entityType, change.before, change.after).length > 0)
    .map(({ before, after }) => {
      const entityId = String((after ?? before)!.id);
      const action = before ? after ? "update" as const : "delete" as const : "create" as const;
      return withContentIndexes(changeHistory, { entityType, entityId, action, origin: context.origin, previousValue: snapshot(before), newValue: snapshot(after), revertsId: revertedChange(context, entityId) }, true);
    });
  for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) await db.insert(changeHistory).values(rows.slice(start, start + INSERT_BATCH_SIZE));
}

/** Read before the delete, because the database removes these rows together with the transaction. */
export async function readDeletedLinks(db: any, table: SQLiteTable, rows: Array<{ id: string }>) {
  const links = new Map<string, DeletedTransactionLinks>();
  if (!rows.length || trackedTables[getTableName(table)] !== "transaction") return links;
  const ids = rows.map((row) => row.id);
  const [occurrences, fundings, payments] = await Promise.all([
    db.query.recurringOccurrenceLinks.findMany({ where: inArray(recurringOccurrenceLinks.transactionId, ids) }),
    db.query.transactionFundingLinks.findMany({ where: or(inArray(transactionFundingLinks.expenseTransactionId, ids), inArray(transactionFundingLinks.withdrawalTransactionId, ids)) }),
    db.query.creditCardBillPayments.findMany({ where: inArray(creditCardBillPayments.transactionId, ids) }),
  ]);
  for (const id of ids) links.set(id, {
    occurrences: occurrences.filter((row: any) => row.transactionId === id).map(({ recurringTemplateId, competenceMonth, kind }: any) => ({ recurringTemplateId, competenceMonth, kind })),
    isFunded: fundings.some((row: any) => row.expenseTransactionId === id || row.withdrawalTransactionId === id),
    isBillPayment: payments.some((row: any) => row.transactionId === id),
  });
  return links;
}
