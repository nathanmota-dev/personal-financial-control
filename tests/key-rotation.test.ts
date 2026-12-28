import { createClient, type Client } from "@libsql/client";
import { eq, sql } from "drizzle-orm";
import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { contentIndex, decryptContent, encryptContent } from "@/lib/crypto/content";
import { encryptionKeyId } from "@/lib/crypto/keys";
import { encryptedText } from "@/lib/db/encrypted-content";
import inventory from "@/lib/db/encryption-inventory.json";
import { runKeyRotation } from "@/lib/db/key-rotation/cli";
import { reserveLocalFile } from "@/lib/db/key-rotation/database";
import { inspectDatabase } from "@/lib/db/key-rotation/inspect";
import { buildRotationPlan } from "@/lib/db/key-rotation/plan";
import { accounts, categories, investmentHoldings, monthlyBudgets, pluggyImportLedger, transactions } from "@/lib/db/schema";
import type { RotationKeys } from "@/lib/interfaces/key-rotation";
import { getAccountById, listAccounts } from "@/lib/server/accounts";
import { createTestDatabase } from "@/tests/helpers/database";
import { convertToLegacyPayloads, fillEveryTable, readEverything } from "@/tests/helpers/filled-database";

const oldKey = Buffer.alloc(32, 21);
const newKey = Buffer.alloc(32, 22);
const plan = buildRotationPlan();
let fixture: Awaited<ReturnType<typeof createTestDatabase>>;
let logs: string[];

function configure(current: Buffer, previous?: Buffer) {
  vi.stubEnv("DATA_ENCRYPTION_KEY", current.toString("base64"));
  vi.stubEnv("DATA_ENCRYPTION_KEY_PREVIOUS", previous?.toString("base64") ?? "");
}
function run(apply: boolean, { client = fixture.db.$client, confirmTarget = "db.sqlite", ...keys }: Partial<RotationKeys> & { client?: Client; confirmTarget?: string } = {}) {
  return runKeyRotation({ apply, confirmTarget }, {
    client, settings: { databaseUrl: fixture.databaseUrl, databaseFile: fixture.databaseUrl.slice(5), keys: { current: newKey, previous: oldKey, ...keys } }, log: (message) => void logs.push(message),
  });
}
/** The same connection, with a hook before each batch of writes. */
function intercepted(beforeBatch: (count: number) => Promise<void>): Client {
  let count = 0;
  return new Proxy(fixture.db.$client, { get(target, property) {
    if (property === "batch") return async (...args: Parameters<Client["batch"]>) => { await beforeBatch(++count); return target.batch(...args); };
    const value = Reflect.get(target, property);
    return typeof value === "function" ? value.bind(target) : value;
  } });
}
async function dump() {
  return Promise.all(plan.map(async ({ name }) => (await fixture.db.$client.execute(`SELECT * FROM "${name}" ORDER BY 1`)).rows));
}
async function interruptAt(batch: number) {
  await expect(run(true, { client: intercepted(async (count) => { if (count === batch) throw new Error("power cut"); }) })).rejects.toThrow("power cut");
}

beforeEach(async () => {
  logs = [];
  configure(oldKey);
  fixture = await createTestDatabase();
  await fillEveryTable(fixture.db);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  fixture.db.$client.close();
  await fixture.cleanup();
});

describe("key rotation plan", () => {
  it("covers every encrypted column and keyed index of the database", async () => {
    const encrypted = plan.map((table) => [table.name, table.columns.filter((column) => column.encrypted).map((column) => column.name).sort()]);
    const expected = Object.entries(inventory).map(([table, columns]) => [table, Object.entries(columns).filter(([, type]) => type !== "technical").map(([name]) => name).sort()]);
    expect(Object.fromEntries(encrypted)).toEqual(Object.fromEntries(expected));
    const { rows } = await fixture.db.$client.execute("SELECT t.name AS t, c.name AS c FROM sqlite_master t JOIN pragma_table_info(t.name) c WHERE t.type = 'table' AND c.name LIKE '%\\_hash' ESCAPE '\\' AND t.name != 'authorized_users'");
    expect(plan.flatMap((table) => table.columns.filter((column) => column.isIndex).map((column) => `${table.name}.${column.name}`)).sort()).toEqual(rows.map((row) => `${row.t}.${row.c}`).sort());
  });
  it("refuses a table whose hashes it cannot explain", () => {
    expect(() => buildRotationPlan([sqliteTable("tokens", { id: text("id").primaryKey(), valueHash: text("value_hash") })])).toThrow("tokens");
    expect(() => buildRotationPlan([sqliteTable("notes", { value: encryptedText("value", "notes.value") })])).toThrow("primary key");
  });
});

describe("duplicates under a partial unique index", () => {
  it("compares only the rows that the index covers", async () => {
    const rules = sqliteTable("rules", { id: text("id").primaryKey(), name: encryptedText("name", "rules.name").notNull(), nameHash: text("name_hash"), kind: encryptedText("kind", "rules.kind") },
      (table) => [uniqueIndex("rules_exact_unique").on(table.nameHash).where(sql`${table.kind} IS NULL`)]);
    const client = createClient({ url: "file::memory:" });
    await client.execute("CREATE TABLE rules (id TEXT PRIMARY KEY, name TEXT, name_hash TEXT, kind TEXT)");
    const add = (id: string, key: Buffer, kind: string | null) => client.execute({ sql: "INSERT INTO rules VALUES (?, ?, ?, ?)", args: [
      id, encryptContent("Market", "rules.name", "text", key), contentIndex(["Market"], "rules.name", key), kind && encryptContent(kind, "rules.kind", "text", key),
    ] });
    await add("1", oldKey, null);
    await add("2", oldKey, "contains");
    const inspect = () => inspectDatabase(client, buildRotationPlan([rules]), { current: newKey, previous: oldKey });
    expect((await inspect()).problems).toEqual([]);
    await add("3", newKey, null);
    expect((await inspect()).problems).toEqual([{ table: "rules", column: "rules_exact_unique", rowId: "3", reason: "Another row has the same unique value." }]);
    client.close();
  });
});

describe("key rotation", () => {
  it.each([["the current format", false], ["the format without a key id", true]])("rewrites every table written in %s", async (_, legacy) => {
    if (legacy) await convertToLegacyPayloads(fixture.db.$client, oldKey);
    const before = await readEverything(fixture.db.$client, oldKey);
    expect(Object.values(before).every((rows) => rows.length >= 3)).toBe(true);
    const stored = await dump();
    const credentials = (await fixture.db.$client.execute("SELECT * FROM authorized_users")).rows;

    await run(false);
    expect(await dump()).toEqual(stored);
    expect(logs.at(-1)).toMatch(/^\d+ values to rewrite\. To write: --apply --confirm-target=db\.sqlite$/);

    await run(true);
    expect(await readEverything(fixture.db.$client, newKey)).toEqual(before);
    const values = (await dump()).flat().flatMap((row) => Object.values(row)).map(String);
    const payloads = values.filter((value) => value.startsWith("pfc:"));
    expect(payloads.every((value) => value.startsWith(`pfc:v2:${encryptionKeyId(newKey)}:`))).toBe(true);
    const oldValues = new Set(stored.flat().flatMap((row) => Object.values(row)).filter((value) => /^(pfc:|[0-9a-f]{64}$)/.test(String(value))));
    expect(values.some((value) => oldValues.has(value))).toBe(false);
    expect((await fixture.db.$client.execute("SELECT * FROM authorized_users")).rows).toEqual(credentials);

    // Nothing of the replaced key stays in the file itself.
    const file = await readFile(fixture.databaseUrl.slice(5), "latin1");
    expect([...oldValues].some((value) => file.includes(String(value)))).toBe(false);

    const rotated = await dump();
    await run(true);
    expect(await dump()).toEqual(rotated);
    await run(false, { previous: undefined });
    expect(logs.at(-1)).toBe("Every value is readable and already uses the current key.");
    expect(logs.join("\n")).not.toContain(newKey.toString("base64"));
    expect(logs.join("\n")).not.toContain(oldKey.toString("base64"));
  });

  it("keeps the app working when interrupted and finishes in the next run", async () => {
    const before = await readEverything(fixture.db.$client, oldKey);
    await interruptAt(5);
    configure(newKey, oldKey);
    expect((await listAccounts({ includeArchived: true }, fixture.db)).map((account) => account.name).sort()).toEqual(before.accounts.map((account) => account.name).sort());
    expect((await fixture.db.query.transactions.findMany()).length).toBe(3);
    await expect(run(false)).resolves.toBeUndefined();
    await run(true);
    expect(await readEverything(fixture.db.$client, newKey)).toEqual(before);
  });

  it("goes back to the replaced key when the keys are swapped, even from the middle", async () => {
    const before = await readEverything(fixture.db.$client, oldKey);
    await interruptAt(8);
    await run(true, { current: oldKey, previous: newKey });
    expect(await readEverything(fixture.db.$client, oldKey)).toEqual(before);
  });

  it("does not overwrite what the app saves in the meantime", async () => {
    configure(newKey, oldKey);
    const client = intercepted(async (count) => {
      if (count === 1) await fixture.db.update(accounts).set({ name: "Renamed" }).where(eq(accounts.id, "accounts-0"));
    });
    await run(true, { client });
    configure(newKey);
    expect((await getAccountById("accounts-0", fixture.db))?.name).toBe("Renamed");
  });

  it("refuses a local file that the app is using", async () => {
    const [client, app] = [1, 2].map(() => createClient({ url: fixture.databaseUrl }));
    const write = await app.transaction("write");
    await expect(reserveLocalFile(client, 50)).rejects.toThrow("The database is in use. Close the app");
    await write.rollback();
    client.close();
    app.close();
  });

  it("holds a local file alone until the end", async () => {
    const [client, app] = [1, 2].map(() => createClient({ url: fixture.databaseUrl }));
    await reserveLocalFile(client);
    await expect(app.execute("SELECT 1 FROM accounts")).rejects.toThrow("locked");
    await run(true, { client });
    client.close();
    app.close();
  });

  it("reports an app that still writes with the replaced key", async () => {
    const client = intercepted(async (count) => {
      if (count !== 6) return;
      configure(oldKey);
      await fixture.db.insert(accounts).values({ name: "Late", type: "checking", initialBalanceCents: 0 });
      configure(newKey, oldKey);
    });
    await expect(run(true, { client })).rejects.toThrow("The check after writing failed");
    await run(true);
    configure(newKey);
    expect((await listAccounts({}, fixture.db)).some((account) => account.name === "Late")).toBe(true);
  });
});

describe("refused rotations", () => {
  async function expectUntouched(attempt: () => Promise<unknown>, message: string | RegExp) {
    const stored = await dump();
    await expect(attempt()).rejects.toThrow(message);
    expect(await dump()).toEqual(stored);
  }
  it("writes nothing with a wrong previous key", async () => {
    await expectUntouched(() => run(true, { previous: Buffer.alloc(32, 99) }), /values cannot be rotated\. Nothing was written\.[\s\S]*and \d+ more[\s\S]*check DATA_ENCRYPTION_KEY/);
    await convertToLegacyPayloads(fixture.db.$client, oldKey);
    await expectUntouched(() => run(true, { previous: Buffer.alloc(32, 99) }), "could not be authenticated");
    await expectUntouched(() => run(true, { previous: undefined }), "Nothing was written.");
  });
  it("writes nothing without the exact target", async () => {
    await expectUntouched(() => run(true, { confirmTarget: "other.sqlite" }), "--confirm-target=db.sqlite");
  });
  it("names a corrupted value without showing it", async () => {
    const other = encryptContent("secret text", "accounts.type", "text", oldKey);
    await fixture.db.$client.execute({ sql: "UPDATE accounts SET name = ? WHERE id = 'accounts-1'", args: [other] });
    await expectUntouched(() => run(true), /^1 values cannot be rotated\. Nothing was written\.\n {2}accounts\.name, row accounts-1: Encrypted content could not be authenticated/);
    await fixture.db.$client.execute("UPDATE accounts SET name = 'pfc:v2:broken' WHERE id = 'accounts-1'");
    await expectUntouched(() => run(true), "accounts.name, row accounts-1: Malformed encrypted content.");
  });
  it("names a search index that does not match its value", async () => {
    await fixture.db.$client.execute({ sql: "UPDATE accounts SET name_hash = ? WHERE id = 'accounts-1'", args: ["a".repeat(64)] });
    await expectUntouched(() => run(true), "accounts.name_hash, row accounts-1: The search index does not match");
  });
  it("finds duplicates that only the difference of keys was hiding", async () => {
    configure(newKey);
    await fixture.db.insert(accounts).values({ id: "copy", name: "name 0 ção 日本", type: "checking", initialBalanceCents: 0 });
    await expectUntouched(() => run(true), "accounts.accounts_name_unique, row copy: Another row has the same unique value.");
  });
  it("requires a database of this version of the app", async () => {
    const client = fixture.db.$client;
    await client.execute("CREATE TABLE future (id TEXT PRIMARY KEY, secret TEXT)");
    await client.execute({ sql: "INSERT INTO future VALUES ('1', ?)", args: [encryptContent("x", "future.secret", "text", oldKey)] });
    await expectUntouched(() => run(true), "does not know: future.secret");
    await client.execute("DELETE FROM __drizzle_migrations WHERE created_at = (SELECT MAX(created_at) FROM __drizzle_migrations)");
    await expectUntouched(() => run(true), "npm run db:migrate");
    await client.execute("DROP TABLE __drizzle_migrations");
    await expectUntouched(() => run(true), "npm run db:migrate");
  });
});

describe("the app with both keys configured", () => {
  beforeEach(() => configure(newKey, oldKey));

  it("finds by hash rows of both keys and writes with the current one", async () => {
    await fixture.db.insert(accounts).values({ id: "new", name: "New", type: "checking", initialBalanceCents: 5 });
    const find = (name: string) => fixture.db.query.accounts.findFirst({ where: eq(accounts.name, name) });
    expect((await find("New"))?.id).toBe("new");
    expect((await find("name 0 ção 日本"))?.id).toBe("accounts-0");
    const [row] = (await fixture.db.$client.execute("SELECT name FROM accounts WHERE id = 'new'")).rows;
    expect(decryptContent(String(row.name), "accounts.name", "text", newKey)).toBe("New");
  });
  it("keeps unique values unique across both keys", async () => {
    await expect(fixture.db.insert(accounts).values({ name: "name 0 ção 日本", type: "checking", initialBalanceCents: 0 })).rejects.toThrow();
    await expect(fixture.db.insert(categories).values([{ name: "Other one", group: "income" }, { name: "Moradia", group: "income" }])).rejects.toThrow();
    await expect(fixture.db.update(accounts).set({ name: "name 0 ção 日本" }).where(eq(accounts.id, "accounts-1"))).rejects.toThrow();
    await expect(fixture.db.insert(investmentHoldings).values({ name: "Copy", quoteSymbol: " QUOTE_symbol 0 ção 日本", assetClass: "equities", instrumentType: "stock", currentValueCents: 1, valueAsOf: "2026-10-01" })).rejects.toThrow();
    await expect(fixture.db.transaction(async (transaction) => {
      await transaction.insert(transactions).values({ accountId: "accounts-0", type: "expense", status: "posted", amountCents: 1, description: "x", transactionDate: "2026-10-01", competenceMonth: "2026-10", importFingerprint: "import_fingerprint 0 ção 日本" });
    })).rejects.toThrow();
  });
  it("resolves conflicts against rows of the previous key", async () => {
    const entry = { fingerprint: "fingerprint 0 ção 日本", outcome: "created" as const, lastSeenAt: new Date() };
    await fixture.db.insert(pluggyImportLedger).values(entry).onConflictDoNothing({ target: pluggyImportLedger.fingerprint });
    expect(await fixture.db.query.pluggyImportLedger.findMany()).toHaveLength(3);
    await fixture.db.insert(monthlyBudgets).values({ categoryId: "categories-0", competenceMonth: "competence_month 0 ção 日本", amountCents: 777 })
      .onConflictDoUpdate({ target: [monthlyBudgets.categoryId, monthlyBudgets.competenceMonth], set: { amountCents: 777 } });
    const budgets = await fixture.db.query.monthlyBudgets.findMany();
    expect(budgets).toHaveLength(3);
    expect(budgets.find((budget) => budget.id === "monthly_budgets-0")?.amountCents).toBe(777);
    await run(true);
  });
});
