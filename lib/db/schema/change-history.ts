import { encryptedText } from "@/lib/db/encrypted-content";
import { encryptionChecks } from "@/lib/db/encryption-checks";
import { index, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { timestampColumns } from "./accounts";
import { recordId } from "./columns";
import { changeHistoryActions, changeHistoryEntities, changeHistoryOrigins } from "./enums";

/**
 * What changed in a transaction, a transfer or a card purchase, written in the same database transaction as the change.
 * The values are JSON snapshots, so a deleted record can still be read and restored.
 */
export const changeHistory = sqliteTable("change_history", {
  id: recordId(),
  entityType: encryptedText("entity_type", "change_history.entity_type", { enum: changeHistoryEntities }).notNull(),
  /** Kept after the record is deleted, so it is not a foreign key. */
  entityId: text("entity_id").notNull(),
  action: encryptedText("action", "change_history.action", { enum: changeHistoryActions }).notNull(),
  origin: encryptedText("origin", "change_history.origin", { enum: changeHistoryOrigins }).notNull(),
  previousValue: encryptedText("previous_value", "change_history.previous_value"),
  newValue: encryptedText("new_value", "change_history.new_value"),
  /** The change that this one undid. */
  revertsId: text("reverts_id").references((): AnySQLiteColumn => changeHistory.id, { onDelete: "set null" }),
  ...timestampColumns("change_history"),
}, (table) => [
  ...encryptionChecks(table),
  index("change_history_entity_idx").on(table.entityId),
  uniqueIndex("change_history_reverts_unique").on(table.revertsId),
]);
