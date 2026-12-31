import { changedFields } from "@/lib/change-fields";
import type { ChangeHistoryRow, ChangeRecord, UndoRefusal, UndoState } from "@/lib/interfaces/change-history";

const parse = (value: string | null) => value === null ? null : JSON.parse(value);

export function readChange(row: ChangeHistoryRow): ChangeRecord {
  return { id: row.id, entityType: row.entityType, entityId: row.entityId, action: row.action, before: parse(row.previousValue), after: parse(row.newValue) };
}

const isInvestment = (row: Record<string, unknown> | null) => String(row?.type ?? "").startsWith("investment_");

/**
 * What the change and the record as it is now say about undoing. The undo itself also checks accounts, categories and
 * recurrences, which can be gone.
 */
export function undoRefusal(change: ChangeRecord, current: Record<string, unknown> | null, { isUndone, isLinked }: UndoState): UndoRefusal {
  if (change.entityType === "credit_card_charge") return "card";
  if (isUndone) return "undone";
  // These also moved holdings or the reserve, which a restored entry would not bring back.
  if (isInvestment(change.before) || isInvestment(change.after)) return "investment";
  if (isLinked || change.before?.links?.isFunded || change.before?.links?.isBillPayment) return "linked";
  const isExpected = change.after ? current !== null && !changedFields(change.entityType, change.after, current).length : current === null;
  return isExpected ? null : "changed";
}
