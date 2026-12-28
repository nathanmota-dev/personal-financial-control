import { encryptedBoolean, encryptedInteger, encryptedText, encryptedTimestamp } from "@/lib/db/encrypted-content";
import { encryptionChecks } from "@/lib/db/encryption-checks";
import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { accounts, categories, timestampColumns } from "./accounts";
import { recordId, referenceColumn } from "./columns";
import { pluggyAccountKinds, pluggyCategoryRuleDirections, pluggyLedgerOutcomes, pluggySyncRunStatuses } from "./enums";

export const pluggyItems = sqliteTable("pluggy_items", {
  id: recordId(),
  externalItemId: encryptedText("external_item_id", "pluggy_items.external_item_id").notNull(),
  externalItemIdHash: text("external_item_id_hash"),
  label: encryptedText("label", "pluggy_items.label").notNull(),
  connectorName: encryptedText("connector_name", "pluggy_items.connector_name").notNull(),
  status: encryptedText("status", "pluggy_items.status").notNull(),
  collectedAt: encryptedTimestamp("collected_at", "pluggy_items.collected_at"),
  nextAutoSyncAt: encryptedTimestamp("next_auto_sync_at", "pluggy_items.next_auto_sync_at"),
  lastSyncedAt: encryptedTimestamp("last_synced_at", "pluggy_items.last_synced_at"),
  lastErrorCode: encryptedText("last_error_code", "pluggy_items.last_error_code"),
  ...timestampColumns("pluggy_items"),
}, (table) => [
  ...encryptionChecks(table),
  uniqueIndex("pluggy_items_external_item_unique").on(table.externalItemIdHash),
]);

export const pluggyAccountLinks = sqliteTable("pluggy_account_links", {
  id: recordId(),
  itemId: referenceColumn("item_id", () => pluggyItems.id, "cascade").notNull(),
  externalAccountId: encryptedText("external_account_id", "pluggy_account_links.external_account_id").notNull(),
  externalAccountIdHash: text("external_account_id_hash"),
  accountId: referenceColumn("account_id", () => accounts.id, "restrict").notNull(),
  remoteName: encryptedText("remote_name", "pluggy_account_links.remote_name").notNull(),
  kind: encryptedText("kind", "pluggy_account_links.kind", { enum: pluggyAccountKinds }).notNull(),
  cutoffDate: encryptedText("cutoff_date", "pluggy_account_links.cutoff_date").notNull(),
  isEnabled: encryptedBoolean("is_enabled", "pluggy_account_links.is_enabled").notNull().$defaultFn(() => true),
  /** Last balance the bank reported, only on bank accounts. A sync without a balance keeps the previous one. */
  balanceCents: encryptedInteger("balance_cents", "pluggy_account_links.balance_cents"),
  /** When the bank says the balance was read. */
  balanceCollectedAt: encryptedTimestamp("balance_collected_at", "pluggy_account_links.balance_collected_at"),
  /** When the app stored it, which tells entries of the reading day already in the balance from later ones. */
  balanceSavedAt: encryptedTimestamp("balance_saved_at", "pluggy_account_links.balance_saved_at"),
  ...timestampColumns("pluggy_account_links"),
}, (table) => [
  ...encryptionChecks(table),
  index("pluggy_account_links_item_idx").on(table.itemId),
  index("pluggy_account_links_account_idx").on(table.accountId),
  uniqueIndex("pluggy_account_links_external_account_unique").on(table.externalAccountIdHash),
]);

export const pluggySyncRuns = sqliteTable("pluggy_sync_runs", {
  id: recordId(),
  startedAt: encryptedTimestamp("started_at", "pluggy_sync_runs.started_at").notNull(),
  finishedAt: encryptedTimestamp("finished_at", "pluggy_sync_runs.finished_at"),
  status: encryptedText("status", "pluggy_sync_runs.status", { enum: pluggySyncRunStatuses }).notNull(),
  summary: encryptedText("summary", "pluggy_sync_runs.summary"),
  errorCode: encryptedText("error_code", "pluggy_sync_runs.error_code"),
  ...timestampColumns("pluggy_sync_runs"),
}, (table) => [...encryptionChecks(table)]);

export const pluggyImportLedger = sqliteTable("pluggy_import_ledger", {
  id: recordId(),
  fingerprint: encryptedText("fingerprint", "pluggy_import_ledger.fingerprint").notNull(),
  fingerprintHash: text("fingerprint_hash"),
  outcome: encryptedText("outcome", "pluggy_import_ledger.outcome", { enum: pluggyLedgerOutcomes }).notNull(),
  localTable: encryptedText("local_table", "pluggy_import_ledger.local_table"),
  localId: encryptedText("local_id", "pluggy_import_ledger.local_id"),
  /** What the bank last reported and the app already reflects. Null on card records and until a sync sees the entry. */
  bankAmountCents: encryptedInteger("bank_amount_cents", "pluggy_import_ledger.bank_amount_cents"),
  bankTransactionDate: encryptedText("bank_transaction_date", "pluggy_import_ledger.bank_transaction_date"),
  /** The bank account that reported it, because the local entry can be moved to another account. */
  externalAccountId: encryptedText("external_account_id", "pluggy_import_ledger.external_account_id"),
  lastSeenAt: encryptedTimestamp("last_seen_at", "pluggy_import_ledger.last_seen_at").notNull(),
  ...timestampColumns("pluggy_import_ledger"),
}, (table) => [
  ...encryptionChecks(table),
  uniqueIndex("pluggy_import_ledger_fingerprint_unique").on(table.fingerprintHash),
]);

/** Single row with the account owner's identity, used only to recognize own transfers. */
export const pluggySettings = sqliteTable("pluggy_settings", {
  id: recordId(),
  ownerNames: encryptedText("owner_names", "pluggy_settings.owner_names").notNull(),
  ownerCpf: encryptedText("owner_cpf", "pluggy_settings.owner_cpf"),
  otherOwnAccountId: referenceColumn("other_own_account_id", () => accounts.id, "set null"),
  ...timestampColumns("pluggy_settings"),
}, (table) => [...encryptionChecks(table)]);

/** One category per bank description and direction, learned from the user's own choices. */
export const pluggyCategoryRules = sqliteTable("pluggy_category_rules", {
  id: recordId(),
  normalizedDescription: encryptedText("normalized_description", "pluggy_category_rules.normalized_description").notNull(),
  normalizedDescriptionHash: text("normalized_description_hash"),
  direction: encryptedText("direction", "pluggy_category_rules.direction", { enum: pluggyCategoryRuleDirections }).notNull(),
  directionHash: text("direction_hash"),
  categoryId: referenceColumn("category_id", () => categories.id, "restrict").notNull(),
  ...timestampColumns("pluggy_category_rules"),
}, (table) => [
  ...encryptionChecks(table),
  uniqueIndex("pluggy_category_rules_description_direction_unique").on(table.normalizedDescriptionHash, table.directionHash),
  index("pluggy_category_rules_category_idx").on(table.categoryId),
]);

/**
 * What the optional AI categorization answered for one pending description and direction.
 * A null category records that it was already asked and could not tell, so it is not asked again.
 */
export const pluggyCategorySuggestions = sqliteTable("pluggy_category_suggestions", {
  id: recordId(),
  normalizedDescription: encryptedText("normalized_description", "pluggy_category_suggestions.normalized_description").notNull(),
  normalizedDescriptionHash: text("normalized_description_hash"),
  direction: encryptedText("direction", "pluggy_category_suggestions.direction", { enum: pluggyCategoryRuleDirections }).notNull(),
  directionHash: text("direction_hash"),
  categoryId: referenceColumn("category_id", () => categories.id, "cascade"),
  reason: encryptedText("reason", "pluggy_category_suggestions.reason"),
  confidence: encryptedInteger("confidence", "pluggy_category_suggestions.confidence").notNull(),
  ...timestampColumns("pluggy_category_suggestions"),
}, (table) => [
  ...encryptionChecks(table),
  uniqueIndex("pluggy_category_suggestions_description_direction_unique").on(table.normalizedDescriptionHash, table.directionHash),
  index("pluggy_category_suggestions_category_idx").on(table.categoryId),
]);
