import { getPreviousEncryptionKey } from "@/lib/crypto/keys";
import { withContentIndexes } from "@/lib/db/content-indexes";
import type { RawContentDatabase } from "@/lib/interfaces/key-rotation";
import { Column,eq,getTableColumns } from "drizzle-orm";
import { getTableConfig,type SQLiteTable } from "drizzle-orm/sqlite-core";

/** The keyed columns that a unique index depends on, by property name. */
function uniqueHashColumns(table: SQLiteTable) {
  const columns = getTableConfig(table).indexes.filter((index) => index.config.unique).flatMap((index) => index.config.columns);
  const names = new Set(columns.map((column) => column instanceof Column ? column.name : undefined));
  return Object.entries(getTableColumns(table)).filter(([, column]) => column.name.endsWith("_hash") && names.has(column.name));
}

/**
 * During a rotation, rows not rewritten yet still have the hashes of the previous key, so a unique index would accept
 * a duplicate of them. Before a write, this gives those rows the current hash of the same value, and the index works as always.
 */
export async function adoptPreviousIndexes(database: RawContentDatabase, table: SQLiteTable, rows: Record<string, unknown>[]) {
  const previousKey = getPreviousEncryptionKey();
  if (!previousKey || !rows.length) return;
  const previousRows = rows.map((row) => withContentIndexes(table, row, false, previousKey));
  for (const [property, column] of uniqueHashColumns(table)) {
    const replacements = new Map(rows.flatMap((row, index) => {
      const previous = previousRows[index][property];
      return previous == null ? [] : [[previous, row[property]] as const];
    }));
    await Promise.all([...replacements].map(async ([previous, current]) =>
      await database.update(table).set({ [property]: current }).where(eq(column, previous))));
  }
}
