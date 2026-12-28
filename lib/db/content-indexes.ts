import { contentIndex } from "@/lib/crypto/content";
import { getEncryptionKey } from "@/lib/crypto/keys";
import { getTableColumns,getTableName } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

export function withContentIndexes(table: SQLiteTable, values: Record<string, unknown>, defaults = false, key = getEncryptionKey()) {
  const columns = getTableColumns(table);
  const row = { ...values };
  if (defaults) for (const [property, column] of Object.entries(columns)) {
    if (row[property] === undefined && column.defaultFn) row[property] = column.defaultFn();
  }
  const tableName = getTableName(table);
  for (const [property, column] of Object.entries(columns)) {
    if (!column.name.endsWith("_hash")) continue;
    if (property === "activeQuoteSymbolHash") row[property] = !row.isArchived && row.quoteSymbol != null ? contentIndex([(row.quoteSymbol as string).trim().toUpperCase()], `${tableName}.active_quote_symbol`, key) : null;
    else if (property === "activeEmergencyHash") row[property] = !row.isArchived && row.kind === "emergency_reserve" ? contentIndex(["emergency_reserve"], `${tableName}.active_emergency`, key) : null;
    else {
      const name = column.name.slice(0, -5);
      const source = Object.entries(columns).find(([, item]) => item.name === name)?.[0];
      if (!source) throw new Error(`Invalid content index ${tableName}.${column.name}`);
      row[property] = row[source] == null ? null : contentIndex([row[source]], `${tableName}.${name}`, key);
    }
  }
  return row;
}
