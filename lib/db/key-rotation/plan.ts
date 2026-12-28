import { parsePredicate } from "@/lib/db/content-query";
import { encryptedColumn } from "@/lib/db/encrypted-content";
import * as schema from "@/lib/db/schema";
import type { RotationTable } from "@/lib/interfaces/key-rotation";
import { Column, getTableColumns, getTableName, is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";

/** Credentials with their own salt or token: they do not depend on the encryption key. */
const credentialTable = getTableName(schema.authorizedUsers);

function rotationTable(table: SQLiteTable): RotationTable | undefined {
  const name = getTableName(table);
  const columns = Object.entries(getTableColumns(table)).map(([property, column]) => ({
    property, name: column.name, column, encrypted: encryptedColumn(column), isIndex: column.name.endsWith("_hash"),
  }));
  if (!columns.some((column) => column.encrypted)) {
    if (name !== credentialTable && columns.some((column) => column.isIndex)) throw new Error(`Key rotation cannot tell what the indexes of ${name} depend on.`);
    return undefined;
  }
  const primaryKey = columns.find(({ column }) => column.primary)?.name;
  if (!primaryKey) throw new Error(`Key rotation requires a primary key: ${name}.`);
  const property = new Map(columns.map((column) => [column.name, column.property]));
  const uniqueIndexes = getTableConfig(table).indexes.filter((index) => index.config.unique).map((index) => ({
    name: index.config.name,
    properties: index.config.columns.map((column) => column instanceof Column ? property.get(column.name)! : ""),
    condition: parsePredicate(index.config.where),
  })).filter((index) => index.properties.every(Boolean));
  return { name, table, primaryKey, columns, uniqueIndexes };
}

/** Every encrypted column and keyed index, read from the schema itself, so a new table or column needs no change here. */
export function buildRotationPlan(tables: unknown[] = Object.values(schema)): RotationTable[] {
  return tables.filter((table): table is SQLiteTable => is(table, SQLiteTable)).flatMap((table) => rotationTable(table) ?? []);
}
