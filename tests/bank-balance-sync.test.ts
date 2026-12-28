import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

import { pluggyAccountLinks, pluggyItems } from "@/lib/db/schema";
import type { PluggyApi } from "@/lib/interfaces/pluggy";
import { createAccount } from "@/lib/server/accounts";
import { pluggyRuntime } from "@/lib/server/pluggy/config";
import { runPluggySync } from "@/lib/server/pluggy/sync";
import { createTestDatabase } from "@/tests/helpers/database";

const COLLECTED = "2026-07-16T10:00:00.000Z";
let database: Awaited<ReturnType<typeof createTestDatabase>>;
let linkId: string;
let remote: Record<string, unknown>;

function api(overrides: Partial<PluggyApi> = {}): PluggyApi {
  return {
    getItem: vi.fn(async (id: string) => ({ id, status: "UPDATED", connector: { name: "MeuPluggy" }, lastUpdatedAt: COLLECTED })),
    listAccounts: vi.fn(async () => [remote]),
    listTransactions: vi.fn(async () => []),
    listBills: vi.fn(async () => []),
    listInvestments: vi.fn(async () => []),
    ...overrides,
  } as PluggyApi;
}

const sync = (overrides?: Partial<PluggyApi>) => runPluggySync({ db: database.db, client: api(overrides) });
const stored = async () => (await database.db.query.pluggyAccountLinks.findFirst({ where: eq(pluggyAccountLinks.id, linkId) }))!;

beforeEach(async () => {
  database = await createTestDatabase();
  pluggyRuntime().syncRunning = false;
  const { db } = database;
  const account = await createAccount({ name: "Conta", type: "checking", initialBalanceCents: 0 }, db);
  const [item] = await db.insert(pluggyItems).values({ externalItemId: "item", label: "Banco", connectorName: "MeuPluggy", status: "UPDATED" }).returning();
  const [link] = await db.insert(pluggyAccountLinks).values({ itemId: item.id, externalAccountId: "remote", accountId: account.id, remoteName: "Conta", kind: "bank", cutoffDate: "2026-01-01" }).returning();
  linkId = link.id;
  remote = { id: "remote", type: "BANK", name: "Conta", balance: 1234.56, updatedAt: "2026-07-16T09:00:00.000Z" };
});
afterEach(async () => { vi.useRealTimers(); await database.cleanup(); });

describe("bank balance reading", () => {
  it("stores the balance and its date on every sync", async () => {
    const run = await sync();
    expect(run).toMatchObject({ status: "success", summary: { counts: { bankBalances: 1 } } });
    expect(await stored()).toMatchObject({ balanceCents: 123456 });
    expect((await stored()).balanceSavedAt).toBeInstanceOf(Date);
    remote = { ...remote, balance: -10.5, updatedAt: "2026-07-17T09:00:00.000Z" };
    await sync();
    expect(await stored()).toMatchObject({ balanceCents: -1050, balanceCollectedAt: new Date("2026-07-17T09:00:00.000Z") });
  });

  it.each([undefined, null, Number.NaN])("keeps the last reading when the bank sends %s", async (balance) => {
    await sync();
    remote = { ...remote, balance };
    const run = await sync();
    expect(run).toMatchObject({ summary: { counts: { bankBalancesMissing: 1 } } });
    expect(await stored()).toMatchObject({ balanceCents: 123456 });
  });

  it("stores a real zero", async () => {
    remote = { ...remote, balance: 0 };
    await sync();
    expect((await stored()).balanceCents).toBe(0);
  });

  it("keeps the first moment of a reading that comes again", async () => {
    await sync();
    const first = (await stored()).balanceSavedAt;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await sync();
    expect((await stored()).balanceSavedAt).toEqual(first);
  });

  it("still reads the balance when the entries of the account fail", async () => {
    const run = await sync({ listTransactions: vi.fn(async () => { throw new Error("down"); }) });
    expect(run.status).not.toBe("success");
    expect((await stored()).balanceCents).toBe(123456);
  });

  it("leaves credit cards out", async () => {
    await database.db.update(pluggyAccountLinks).set({ kind: "credit" }).where(eq(pluggyAccountLinks.id, linkId));
    remote = { ...remote, type: "CREDIT" };
    await sync();
    expect((await stored()).balanceCents).toBeNull();
  });
});
