import { inArray } from "drizzle-orm";

import type { AppDb } from "@/lib/db";
import { getFinanceDatabase } from "@/lib/db";
import { changeFields, changedFields } from "@/lib/change-fields";
import { DELETED_REFERENCE, changeFieldInfoOf, choiceLabel } from "@/lib/change-field-labels";
import { transactions, transfers } from "@/lib/db/schema";
import type { ChangeFieldView, ChangeHistoryFilters, ChangeHistoryPage, ChangeHistoryRow, ChangeHistoryView, ChangeRecord, ChangeValue } from "@/lib/interfaces/change-history";
import { listSettlementTransactionIds } from "@/lib/server/transactions/settlement-ids";
import { readChange, undoRefusal } from "./record";

export const CHANGES_PER_PAGE = 30;

type Names = Map<string, string>;

function displayValue(field: string, value: unknown, names: Names): ChangeValue {
  if (value === null || value === undefined || value === "") return null;
  const info = changeFieldInfoOf(field);
  if (info.isReference) return names.get(String(value)) ?? DELETED_REFERENCE;
  if (info.kind === "choice") return choiceLabel(field, String(value));
  return typeof value === "number" ? value : String(value);
}

/** An edit shows what changed. A creation or a deletion shows the whole record, without its empty fields. */
function fieldViews({ entityType, before, after }: ChangeRecord, names: Names): ChangeFieldView[] {
  const fields = before && after ? changedFields(entityType, before, after) : changeFields[entityType].filter((field) => (before ?? after)![field] != null && (before ?? after)![field] !== "");
  return fields.map((field) => {
    const { label, kind } = changeFieldInfoOf(field);
    return { field, label, kind, previous: displayValue(field, before?.[field], names), next: displayValue(field, after?.[field], names), isEdit: Boolean(before && after) };
  });
}

async function readNames(db: AppDb): Promise<Names> {
  const [accounts, categories] = await Promise.all([db.query.accounts.findMany(), db.query.categories.findMany()]);
  return new Map([...accounts, ...categories].map((row) => [row.id, row.name]));
}

async function readCurrentRows(db: AppDb, rows: ChangeHistoryRow[]) {
  const idsOf = (type: ChangeHistoryRow["entityType"]) => [...new Set(rows.filter((row) => row.entityType === type).map((row) => row.entityId))];
  const [transactionIds, transferIds] = [idsOf("transaction"), idsOf("transfer")];
  const found = await Promise.all([
    transactionIds.length ? db.query.transactions.findMany({ where: inArray(transactions.id, transactionIds) }) : [],
    transferIds.length ? db.query.transfers.findMany({ where: inArray(transfers.id, transferIds) }) : [],
  ]);
  return new Map<string, Record<string, unknown>>(found.flat().map((row) => [row.id, row]));
}

/** Newest first. Every row is decrypted to filter it, like the other lists of the app. */
export async function listChangeHistory(filters: ChangeHistoryFilters, database?: AppDb): Promise<ChangeHistoryPage> {
  const db = database ?? await getFinanceDatabase();
  const [all, names] = await Promise.all([
    db.query.changeHistory.findMany({ where: filters.recordId ? (table, { eq }) => eq(table.entityId, filters.recordId!) : undefined }),
    readNames(db),
  ]);
  const undone = new Set(all.map((row) => row.revertsId).filter(Boolean));
  const matching = all
    .filter((row) => (!filters.entityType || row.entityType === filters.entityType) && (!filters.origin || row.origin === filters.origin))
    // Changes made together share a time, and the last one written comes first.
    .reverse()
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  const pageCount = Math.max(1, Math.ceil(matching.length / CHANGES_PER_PAGE));
  const page = Math.min(Math.max(1, filters.page), pageCount);
  const rows = matching.slice((page - 1) * CHANGES_PER_PAGE, page * CHANGES_PER_PAGE);
  const [current, linked] = await Promise.all([readCurrentRows(db, rows), listSettlementTransactionIds(db, { withdrawals: true })]);
  const changes = rows.map((row): ChangeHistoryView => {
    const change = readChange(row);
    return {
      id: row.id, entityType: row.entityType, entityId: row.entityId, action: row.action, origin: row.origin,
      changedAt: row.createdAt.toISOString(),
      description: String((change.after ?? change.before)?.description ?? ""),
      fields: fieldViews(change, names),
      isUndo: row.revertsId !== null,
      refusal: undoRefusal(change, current.get(row.entityId) ?? null, { isUndone: undone.has(row.id), isLinked: linked.has(row.entityId) }),
    };
  });
  return { changes, total: matching.length, page, pageCount };
}
