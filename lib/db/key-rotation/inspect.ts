import { contentKeyId, decryptContent, encryptContent } from "@/lib/crypto/content";
import { encryptionKeyId } from "@/lib/crypto/keys";
import { withContentIndexes } from "@/lib/db/content-indexes";
import { matches } from "@/lib/db/content-query";
import type { RotationKeys, RotationProblem, RotationReport, RotationRow, RotationTable } from "@/lib/interfaces/key-rotation";
import type { Client, Row } from "@libsql/client";
import { readPages } from "./database";

/** Encrypts and reads it back, so a value never replaces the stored one without being known to match it. */
function reencrypt(value: ReturnType<typeof decryptContent>, { context, type }: { context: string; type: Parameters<typeof decryptContent>[2] }, key: Buffer) {
  const payload = encryptContent(value, context, type, key);
  if (decryptContent(payload, context, type, key).valueOf() !== value.valueOf()) throw new Error("The rewritten value does not match the original one.");
  return payload;
}

/** Reads a whole row with either key and decides what the current key still has to rewrite. */
export function inspectRow({ name: table, table: definition, primaryKey, columns }: RotationTable, row: Row, { current, previous }: RotationKeys): RotationRow {
  const id = String(row[primaryKey]);
  const result: RotationRow = { id, stored: {}, changes: {}, values: {}, problems: [] };
  const values: Record<string, unknown> = {};
  const problem = (column: string, reason: string) => { result.problems.push({ table, column, rowId: id, reason }); };
  for (const { name, property, column, encrypted, isIndex } of columns) {
    const stored = row[name] as string | null;
    if (encrypted || isIndex) result.stored[name] = stored;
    if (stored === null || isIndex) { values[property] = stored; continue; }
    if (!encrypted) { values[property] = column.mapFromDriverValue(stored); continue; }
    try {
      const value = decryptContent(stored, encrypted.context, encrypted.type, previous ? [current, previous] : current);
      values[property] = value;
      if (contentKeyId(stored) !== encryptionKeyId(current)) result.changes[name] = reencrypt(value, encrypted, current);
    } catch (error) { problem(name, (error as Error).message); }
  }
  // The indexes come from the values, so they are only known when every value was read.
  if (result.problems.length) return result;
  result.values = withContentIndexes(definition, values, false, current);
  const previousIndexes = previous ? withContentIndexes(definition, values, false, previous) : {};
  for (const { name, property } of columns.filter((column) => column.isIndex)) {
    const expected = result.values[property] as string | null;
    if (row[name] === expected) continue;
    if (expected !== null && previous && row[name] === previousIndexes[property]) result.changes[name] = expected;
    else problem(name, "The search index does not match the value under any configured key.");
  }
  return result;
}

/** Two rows that only look different because each one has the index of a different key. */
function duplicateFinder({ name: table, uniqueIndexes }: RotationTable) {
  const seen = new Set<string>();
  return ({ id, values }: RotationRow): RotationProblem[] => uniqueIndexes.flatMap(({ name, properties, condition }) => {
    const compared = properties.map((property) => values[property]);
    if (compared.some((value) => value == null) || !matches(condition, values)) return [];
    const entry = JSON.stringify([name, ...compared]);
    if (!seen.has(entry)) { seen.add(entry); return []; }
    return [{ table, column: name, rowId: id, reason: "Another row has the same unique value." }];
  });
}

/** Reads the whole database without writing. */
export async function inspectDatabase(client: Client, plan: RotationTable[], keys: RotationKeys): Promise<RotationReport> {
  const report: RotationReport = { tables: [], problems: [] };
  for (const table of plan) {
    const totals = { table: table.name, rows: 0, values: 0, pending: 0 };
    const duplicates = duplicateFinder(table);
    for await (const page of readPages(client, table)) for (const stored of page) {
      const row = inspectRow(table, stored, keys);
      totals.rows += 1;
      totals.values += Object.values(row.stored).filter((value) => value !== null).length;
      totals.pending += Object.keys(row.changes).length;
      report.problems.push(...row.problems, ...duplicates(row));
    }
    report.tables.push(totals);
  }
  return report;
}
