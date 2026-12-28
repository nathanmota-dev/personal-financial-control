import type { Client } from "@libsql/client";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { createCipheriv, hkdfSync, randomBytes } from "node:crypto";

import { decryptContent } from "@/lib/crypto/content";
import type { AppDb } from "@/lib/db";
import { buildRotationPlan } from "@/lib/db/key-rotation/plan";
import type { ContentValue, EncryptedColumn } from "@/lib/interfaces/encryption";
import type { RotationTable } from "@/lib/interfaces/key-rotation";

const rowsPerTable = 3;
const rowId = (table: string, index: number) => `${table}-${index}`;

function sampleValue(column: string, type: EncryptedColumn["type"], index: number): ContentValue {
  if (column === "kind" && index === 0) return "emergency_reserve";
  if (type === "text") return `${column} ${index} ção 日本`;
  if (type === "integer") return (index - 1) * 12345;
  if (type === "boolean") return index === 1;
  return new Date(1780300012345 + index);
}

/** Columns of which the database accepts only one per row. */
const alternatives: Record<string, string[]> = { recurring_occurrence_links: ["transaction_id", "credit_card_charge_id"] };

function sampleRow({ name, table, columns }: RotationTable, index: number, sparse: boolean) {
  const parents = new Map(getTableConfig(table).foreignKeys.map((key) => key.reference()).map(({ columns: [column], foreignTable }) => [column.name, getTableConfig(foreignTable).name]));
  const choice = alternatives[name];
  return Object.fromEntries(columns.flatMap(({ property, name: column, column: definition, encrypted, isIndex }) => {
    if (isIndex) return [];
    if (definition.primary) return [[property, rowId(name, index)]];
    if (choice?.includes(column)) { if (choice[index % choice.length] !== column) return []; }
    else if (sparse && !definition.notNull) return [];
    if (encrypted) return [[property, sampleValue(column, encrypted.type, index)]];
    const parent = parents.get(column);
    if (parent) return parent === name ? [] : [[property, rowId(parent, index)]];
    return [[property, definition.dataType === "number" ? index : `${column}-${index}`]];
  }));
}

/** The last row leaves the optional columns empty, unless the table demands one of them. */
async function insertSample(db: AppDb, table: RotationTable, index: number) {
  const insert = async (sparse: boolean) => db.insert(table.table).values(sampleRow(table, index, sparse) as never);
  if (index < rowsPerTable - 1) return insert(false);
  try { await insert(true); } catch { await insert(false); }
}

/** Fills every table of the schema, whichever they are, so a new one is covered without touching this file. */
export async function fillEveryTable(db: AppDb) {
  const pending = buildRotationPlan();
  const ready = new Set<string>();
  while (pending.length) {
    const position = pending.findIndex(({ name, table }) => getTableConfig(table).foreignKeys.every((key) => {
      const parent = getTableConfig(key.reference().foreignTable).name;
      return parent === name || ready.has(parent);
    }));
    const [table] = pending.splice(position, 1);
    for (let index = 0; index < rowsPerTable; index++) await insertSample(db, table, index);
    ready.add(table.name);
  }
}

/** Every business value of the database as the given key reads it. Reading with one key proves that it is enough. */
export async function readEverything(client: Client, key: Buffer) {
  const result: Record<string, Record<string, unknown>[]> = {};
  for (const { name, table, columns, primaryKey } of buildRotationPlan()) {
    const { rows } = await client.execute(`SELECT * FROM "${name}" ORDER BY "${primaryKey}"`);
    result[name] = rows.map((row) => Object.fromEntries(columns.filter((column) => !column.isIndex).map(({ property, name: column, encrypted }) => {
      const stored = row[column];
      return [property, stored === null || !encrypted ? stored : decryptContent(String(stored), encrypted.context, encrypted.type, key)];
    })));
    if (Object.keys(getTableColumns(table)).length !== columns.length) throw new Error(`Incomplete plan: ${name}`);
  }
  return result;
}

/** The format written before payloads had a key id, built here without the production code. */
export function legacyPayload(value: ContentValue, { context, type }: EncryptedColumn, key: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(hkdfSync("sha256", key, "pfc:v2", "content", 32)), nonce);
  cipher.setAAD(Buffer.from(JSON.stringify(["pfc:v2", context, type])));
  const text = Buffer.concat([cipher.update(JSON.stringify(value instanceof Date ? value.getTime() : value), "utf8"), cipher.final()]);
  return ["pfc", "v2", ...[nonce, text, cipher.getAuthTag()].map((part) => part.toString("base64url"))].join(":");
}

/** Turns the database into one written by the previous version of the app. */
export async function convertToLegacyPayloads(client: Client, key: Buffer) {
  for (const { name, columns, primaryKey } of buildRotationPlan()) {
    for (const row of (await client.execute(`SELECT * FROM "${name}"`)).rows) for (const { name: column, encrypted } of columns) {
      if (!encrypted || row[column] === null) continue;
      const value = decryptContent(String(row[column]), encrypted.context, encrypted.type, key);
      await client.execute({ sql: `UPDATE "${name}" SET "${column}" = ? WHERE "${primaryKey}" = ?`, args: [legacyPayload(value, encrypted, key), row[primaryKey]] });
    }
  }
}
