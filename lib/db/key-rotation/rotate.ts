import type { RotationKeys, RotationProblem, RotationReport, RotationTable } from "@/lib/interfaces/key-rotation";
import type { Client } from "@libsql/client";
import { readPages, writeRows } from "./database";
import { inspectDatabase, inspectRow } from "./inspect";

const maxPasses = 5;
const listedProblems = 20;

export const pendingValues = (report: RotationReport) => report.tables.reduce((total, table) => total + table.pending, 0);

export function assertNoProblems(problems: RotationProblem[], outcome: string) {
  if (!problems.length) return;
  const lines = problems.slice(0, listedProblems).map(({ table, column, rowId, reason }) => `  ${table}.${column}, row ${rowId}: ${reason}`);
  if (problems.length > listedProblems) lines.push(`  and ${problems.length - listedProblems} more`);
  throw new Error([`${problems.length} values cannot be rotated. ${outcome}`, ...lines,
    "If most values are listed, check DATA_ENCRYPTION_KEY and DATA_ENCRYPTION_KEY_PREVIOUS."].join("\n"));
}

/** A row that the app changes in the meantime is left as it is and read again in the next pass. */
async function rotateTable(client: Client, table: RotationTable, keys: RotationKeys) {
  let rewritten = 0;
  for (let pass = 1; pass <= maxPasses; pass++) {
    let changedMeanwhile = 0;
    for await (const page of readPages(client, table)) {
      const rows = page.map((row) => inspectRow(table, row, keys));
      assertNoProblems(rows.flatMap((row) => row.problems), "The rotation stopped; what was already rewritten is safe and stays readable with both keys.");
      const pending = rows.filter((row) => Object.keys(row.changes).length);
      const skipped = await writeRows(client, table, pending);
      rewritten += pending.length - skipped;
      changedMeanwhile += skipped;
    }
    if (!changedMeanwhile) break;
  }
  return rewritten;
}

/**
 * Checks everything before the first write, rewrites in small atomic batches and then reads everything again.
 * An interruption leaves rows of both keys, which the app reads with both configured; running it again finishes the rest.
 */
export async function rotateDatabase(client: Client, plan: RotationTable[], keys: RotationKeys, log: (message: string) => void) {
  const before = await inspectDatabase(client, plan, keys);
  assertNoProblems(before.problems, "Nothing was written.");
  for (const { table, pending } of before.tables) {
    if (pending) log(`  ${table}: ${await rotateTable(client, plan.find(({ name }) => name === table)!, keys)} rows rewritten`);
  }
  // Without the previous key on purpose: this is how the app will read once it is removed.
  const after = await inspectDatabase(client, plan, { current: keys.current });
  assertNoProblems(after.problems, "The check after writing failed. If the app was open with the old configuration, close it and run the command again. Keep both keys.");
  if (pendingValues(after)) throw new Error("The app wrote during the rotation. Close it and run the command again. Keep both keys.");
  return after;
}
