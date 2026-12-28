import journal from "@/drizzle/meta/_journal.json";
import type { RotationRow, RotationTable } from "@/lib/interfaces/key-rotation";
import type { Client, Row } from "@libsql/client";

const pageSize = 200;
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/**
 * Holds a local file for this command alone, a few seconds, so the app cannot read or write in the middle of it.
 * The app has to be closed anyway: after a locked transaction, the driver may keep its connection stuck until a restart.
 */
export async function reserveLocalFile(client: Client, waitMs = 15000) {
  try {
    await client.execute(`PRAGMA busy_timeout = ${waitMs}`);
    await client.execute("PRAGMA locking_mode = EXCLUSIVE");
    await client.execute("BEGIN EXCLUSIVE");
    await client.execute("COMMIT");
  } catch (cause) { throw new Error("The database is in use. Close the app and run the command again. Nothing was written.", { cause }); }
}

/** Ordered pages by primary key, so rows rewritten along the way are neither repeated nor skipped. */
export async function* readPages(client: Client, { name, primaryKey, columns }: RotationTable): AsyncGenerator<Row[]> {
  const fields = columns.map((column) => quote(column.name)).join(", ");
  let last: string | undefined;
  for (;;) {
    const { rows } = await client.execute({
      sql: `SELECT ${fields} FROM ${quote(name)}${last === undefined ? "" : ` WHERE ${quote(primaryKey)} > ?`} ORDER BY ${quote(primaryKey)} LIMIT ${pageSize}`,
      args: last === undefined ? [] : [last],
    });
    if (!rows.length) return;
    yield rows;
    last = String(rows.at(-1)![primaryKey]);
  }
}

/** Rewrites the rows in one atomic batch and returns how many had changed since they were read, which stay untouched. */
export async function writeRows(client: Client, { name, primaryKey }: RotationTable, rows: RotationRow[]) {
  if (!rows.length) return 0;
  const results = await client.batch(rows.map(({ id, stored, changes }) => ({
    sql: `UPDATE ${quote(name)} SET ${Object.keys(changes).map((column) => `${quote(column)} = ?`).join(", ")}`
      + ` WHERE ${quote(primaryKey)} = ? AND ${Object.keys(stored).map((column) => `${quote(column)} IS ?`).join(" AND ")}`,
    args: [...Object.values(changes), id, ...Object.values(stored)],
  })), "write");
  return results.filter((result) => result.rowsAffected === 0).length;
}

/** An older app would leave the tables and columns that it does not know with the previous key. */
export async function assertDatabaseMatchesApp(client: Client, plan: RotationTable[]) {
  const { rows } = await client.execute(`SELECT tables.name AS table_name, columns.name AS column_name
    FROM sqlite_master AS tables JOIN pragma_table_info(tables.name) AS columns
    WHERE tables.type = 'table' AND tables.name NOT LIKE 'sqlite_%' ORDER BY tables.name`);
  const columns = Map.groupBy(rows, (row) => String(row.table_name));
  const version = columns.has("__drizzle_migrations")
    ? Number((await client.execute("SELECT MAX(created_at) AS version FROM __drizzle_migrations")).rows[0].version) : 0;
  if (version !== journal.entries.at(-1)!.when) {
    throw new Error("The database schema does not match this app version. Update the app and run npm run db:migrate before rotating the key.");
  }
  const planned = new Set(plan.flatMap((table) => table.columns.filter((column) => column.encrypted).map((column) => `${table.name}.${column.name}`)));
  for (const [table, entries] of columns) {
    const unplanned = entries.map((row) => String(row.column_name)).filter((column) => !planned.has(`${table}.${column}`));
    if (!unplanned.length) continue;
    const found = await client.execute(`SELECT ${unplanned.map((column, index) => `MAX(${quote(column)} LIKE 'pfc:v%') AS c${index}`).join(", ")} FROM ${quote(table)}`);
    const unknown = unplanned.find((_, index) => found.rows[0][`c${index}`]);
    if (unknown) throw new Error(`Encrypted data in a column that this app version does not know: ${table}.${unknown}. Nothing was written.`);
  }
}
