/* eslint-disable @typescript-eslint/no-explicit-any -- Adapter preserves Drizzle's public generic API; runtime dispatch uses its table metadata. */
import { withContentIndexes } from "@/lib/db/content-indexes";
import { adoptPreviousIndexes } from "@/lib/db/previous-indexes";
import { indexedPredicate,matches,parsePredicate } from "@/lib/db/content-query";
import { captureChanges,isTrackedTable,readDeletedLinks } from "@/lib/db/change-capture";
import { replicaError } from "@/lib/db/replica-errors";
import { createContentQueryProcessors } from "@/lib/server/stages/create-content-query-processors";
import { eq,getTableColumns,getTableName } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

export function stripContentIndexes(value: any): any {
  if (Array.isArray(value)) return value.map(stripContentIndexes);
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !key.endsWith("Hash")).map(([key, item]) => [key, stripContentIndexes(item)]));
}
export function protectContentPersistence<T extends object>(database: T, insideTransaction = false): T {
  const raw = database as any;
  const tableConfigs = raw._.schema;
  const tables = raw._.fullSchema;
  let verified = false;
  async function ready() {
    if (verified || insideTransaction) return;
    const result = await raw.$client.execute("SELECT version FROM __pfc_content_migration WHERE id = 1");
    if (result.rows[0]?.version !== 2) throw new Error("Content encryption migration is incomplete. Run npm run db:migrate before starting the app.");
    verified = true;
  }
  const { loadOptions, processRows } = createContentQueryProcessors({ tables, tableConfigs, stripContentIndexes });
  const query = new Proxy(raw.query, { get(target, name: string) {
    if (!(name in target)) return target[name];
    return {
      async findMany(options: any = {}) { await ready(); const rows = await target[name].findMany(loadOptions(name, options)); return processRows(name, rows, options); },
      async findFirst(options: any = {}) { await ready(); const rows = await target[name].findMany(loadOptions(name, options)); return processRows(name, rows, { ...options, limit: 1 })[0]; },
    };
  } });
  function mutation(operation: "insert" | "update" | "delete", table: SQLiteTable) {
    let values: any; let where: any; let returning: any; let conflict: any; let executed: Promise<any> | undefined;
    const chain: any = {
      values(input: any) { values = input; return chain; },
      set(input: any) { values = input; return chain; },
      where(input: any) { where = input; return chain; },
      returning(input?: any) { returning = input ?? true; return chain; },
      onConflictDoNothing(input?: any) { conflict = { kind: "nothing", ...input }; return chain; },
      onConflictDoUpdate(input: any) { conflict = { kind: "update", ...input }; return chain; },
      then(resolve: any, reject: any) { executed ??= execute(); return executed.then(resolve, reject); },
    };
    function targetColumn(column: any) { return Object.values(getTableColumns(table)).find((item) => item.name === `${column.name}_hash`) ?? column; }
    async function execute() {
      await ready();
      const name = Object.keys(tableConfigs).find((item) => tableConfigs[item].dbName === getTableName(table))!;
      const columns = getTableColumns(table);
      const tracked = isTrackedTable(table);
      const run = async (db: any) => {
        if (operation === "insert") {
          const inputs = (Array.isArray(values) ? values : [values]).map((row) => withContentIndexes(table, row, true));
          await adoptPreviousIndexes(db, table, conflict?.set ? [...inputs, withContentIndexes(table, { ...inputs[0], ...conflict.set })] : inputs);
          let statement = db.insert(table).values(inputs);
          if (conflict) {
            const target = conflict.target ? (Array.isArray(conflict.target) ? conflict.target.map(targetColumn) : targetColumn(conflict.target)) : undefined;
            if (conflict.kind === "nothing") statement = statement.onConflictDoNothing({ target });
            else {
              // A single conflict update must never derive indexes from an unrelated inserted row.
              if (inputs.length !== 1) throw new Error("Encrypted upserts require a single row.");
              const row = withContentIndexes(table, { ...inputs[0], ...conflict.set });
              const set = { ...conflict.set };
              for (const [key, column] of Object.entries(columns)) if (column.name.endsWith("_hash")) {
                const source = column.name.slice(0, -5);
                const sourceKey = Object.entries(columns).find(([, item]) => item.name === source)?.[0];
                if ((sourceKey && sourceKey in conflict.set) || ((key === "activeQuoteSymbolHash" || key === "activeEmergencyHash") && ["isArchived", "quoteSymbol", "kind"].some((item) => item in conflict.set))) set[key] = row[key];
              }
              statement = statement.onConflictDoUpdate({ ...conflict, target, set });
            }
          }
          if (returning) statement = returning === true ? statement.returning() : statement.returning(returning);
          const inserted = await statement;
          if (tracked) await captureChanges(db, table, inputs.map((row) => ({ before: null, after: row })));
          return stripContentIndexes(inserted);
        }
        const predicate = parsePredicate(where);
        const rows = (await db.query[name].findMany({ where: indexedPredicate(predicate, table) })).filter((row: any) => matches(predicate, row));
        const links = tracked && operation === "delete" ? await readDeletedLinks(db, table, rows) : undefined;
        // Started together: the remote client sends them in a single request, in this order.
        const changes = await Promise.all(rows.map(async (row: any) => {
          const next = operation === "update" ? withContentIndexes(table, { ...row, ...values }) : undefined;
          if (next) await adoptPreviousIndexes(db, table, [next]);
          let statement = next ? db.update(table).set(next) : db.delete(table);
          const primaryKey = Object.entries(columns).find(([, column]) => column.primary);
          if (!primaryKey) throw new Error("Content mutations require a primary key.");
          statement = statement.where(eq(primaryKey[1], row[primaryKey[0]]));
          if (returning) statement = returning === true ? statement.returning() : statement.returning(returning);
          return await statement;
        }));
        if (tracked) await captureChanges(db, table, rows.map((row: any) => ({ before: { ...row, links: links?.get(row.id) }, after: operation === "delete" ? null : { ...row, ...values } })));
        return stripContentIndexes(returning ? changes.flat() : []);
      };
      if (insideTransaction) return run(raw);
      if (operation !== "insert" || tracked) return raw.transaction(run);
      // An insert is a single statement, already atomic without the extra requests of a transaction.
      try { return await run(raw); } catch (error) { throw replicaError(error) ?? error; }
    }
    return chain;
  }
  return new Proxy(database, { get(target, property) {
    if (property === "query") return query;
    if (["select", "selectDistinct", "run", "all", "get", "values"].includes(property as string)) return () => { throw new Error("Use relational queries for encrypted content; arbitrary SQL bypasses content filtering."); };
    if (["insert", "update", "delete"].includes(property as string)) return (table: SQLiteTable) => mutation(property as "insert" | "update" | "delete", table);
    if (property === "transaction") return async (callback: any, config: any) => { await ready(); return raw.transaction((transaction: any) => callback(protectContentPersistence(transaction, true)), config); };
    const value = Reflect.get(target, property);
    return typeof value === "function" ? value.bind(target) : value;
  } });
}
