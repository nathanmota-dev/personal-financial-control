import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pluggyAccountLinks, pluggyImportLedger, pluggyItems, transactions } from "@/lib/db/schema";
import type { PluggyApi, PluggyAttentionItem, PluggyRemoteTransaction, PluggySyncStep } from "@/lib/interfaces/pluggy";
import { createAccount } from "@/lib/server/accounts";
import { pluggyRuntime } from "@/lib/server/pluggy/config";
import { savePluggyIdentity } from "@/lib/server/pluggy/own-identity";
import { pluggySyncSteps, runPluggySync } from "@/lib/server/pluggy/sync";
import { updateTransaction } from "@/lib/server/transactions";
import { createTestDatabase } from "@/tests/helpers/database";

const CPF = "12345678909";
const owner = { documentNumber: CPF };

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let savings: string;
let itemId: string;
let itemStatus: string;
let feed: Record<string, PluggyRemoteTransaction[]>;

const tx = (id: string, overrides: Partial<PluggyRemoteTransaction> = {}): PluggyRemoteTransaction => ({ id, date: "2026-03-10T15:00:00.000Z", amount: -100, type: "DEBIT", status: "POSTED", description: `Mercado ${id}`, operationType: "OUTROS", ...overrides });
const own = (id: string, overrides: Partial<PluggyRemoteTransaction> = {}) => tx(id, { description: "PIX", operationType: "PIX", paymentData: { payer: owner, receiver: owner }, ...overrides });

function api(): PluggyApi {
  return {
    getItem: vi.fn(async (id: string) => ({ id, status: itemStatus })),
    listAccounts: vi.fn(async () => [{ id: "remote-a", type: "BANK", name: "A" }, { id: "remote-b", type: "BANK", name: "B" }, { id: "remote-card", type: "CREDIT", name: "C" }]),
    // Like Pluggy, only returns what is inside the requested window.
    listTransactions: vi.fn(async (id: string, filter?: { from?: string }) => (feed[id] ?? []).filter((row) => row.date >= (filter?.from ?? ""))),
    listBills: vi.fn(async () => []),
    listInvestments: vi.fn(async () => []),
  };
}

const rows = () => database.db.query.transactions.findMany();
const ledger = () => database.db.query.pluggyImportLedger.findMany();

async function sync(options: { dryRun?: boolean; client?: PluggyApi; steps?: readonly PluggySyncStep[] } = {}) {
  const run = await runPluggySync({ db: database.db, client: api(), ...options });
  const attention = run.summary?.attention ?? [];
  return { run, counts: run.summary?.counts ?? {}, corrections: attention.filter((item) => item.reason === "bank_entry_changed" || item.reason === "bank_entry_removed") };
}

async function link(external: string, accountId: string, kind: "bank" | "credit" = "bank") {
  await database.db.insert(pluggyAccountLinks).values({ itemId, externalAccountId: external, accountId, remoteName: external, kind, cutoffDate: "2026-01-01" });
}

const updateLink = (external: string, changes: Partial<typeof pluggyAccountLinks.$inferInsert>) => database.db.update(pluggyAccountLinks).set(changes).where(eq(pluggyAccountLinks.externalAccountId, external));

/** Entries imported before the bank's values were stored. */
const forgetBaselines = () => database.db.update(pluggyImportLedger).set({ bankAmountCents: null, bankTransactionDate: null, externalAccountId: null });

beforeEach(async () => {
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 100000 }, database.db)).id;
  savings = (await createAccount({ name: "Poupança", type: "savings", initialBalanceCents: 0 }, database.db)).id;
  feed = {};
  itemStatus = "UPDATED";
  pluggyRuntime().syncRunning = false;
  [{ id: itemId }] = await database.db.insert(pluggyItems).values({ externalItemId: "item-1", label: "Banco", connectorName: "MeuPluggy", status: "UPDATED" }).returning();
  await link("remote-a", checking);
  await savePluggyIdentity({ names: ["João da Silva"], cpf: CPF, otherOwnAccountId: null }, database.db);
});

afterEach(async () => {
  database.db.$client.close();
  await database.cleanup();
});

describe("corrections to posted entries", () => {
  it("reports a changed amount and date on every sync, without changing the entry", async () => {
    feed["remote-a"] = [tx("t1"), tx("t2")];
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("t1", { amount: -120, date: "2026-03-12T15:00:00.000Z" }), tx("t2")];
    const expected = [{ reason: "bank_entry_changed", accountLabel: "remote-a", description: "Mercado t1", date: "2026-03-10", amountCents: 10000, bank: { amountCents: 12000, date: "2026-03-12" } }];
    for (let round = 0; round < 3; round++) {
      const { corrections, counts } = await sync();
      expect(corrections).toEqual(expected);
      expect(counts.bankCorrections).toBe(1);
    }
    expect((await rows()).map((row) => [row.amountCents, row.transactionDate, row.status])).toEqual([[10000, "2026-03-10", "posted"], [10000, "2026-03-10", "posted"]]);
  });

  it("reports only the field that differs, reading the day in São Paulo", async () => {
    feed["remote-a"] = [tx("t1")];
    await sync();
    feed["remote-a"] = [tx("t1", { date: "2026-03-11T02:59:59.000Z" })];
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("t1", { date: "2026-03-11T03:00:00.000Z" })];
    expect((await sync()).corrections).toMatchObject([{ bank: { date: "2026-03-11" } }]);
    expect((await sync()).corrections[0].bank).not.toHaveProperty("amountCents");
  });

  it("does not report a deliberate local edit as a bank correction", async () => {
    feed["remote-a"] = [tx("t1")];
    await sync();
    const [row] = await rows();
    await updateTransaction({ id: row.id, amountCents: 4000, transactionDate: "2026-03-05" }, database.db);
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("t1", { amount: -130 })];
    expect((await sync()).corrections).toMatchObject([{ amountCents: 4000, date: "2026-03-05", bank: { amountCents: 13000 } }]);
    expect(await rows()).toMatchObject([{ amountCents: 4000, transactionDate: "2026-03-05" }]);
  });

  it("stops when the correction is reverted or the user applies it, and notices a later revert", async () => {
    feed["remote-a"] = [tx("t1")];
    await sync();
    feed["remote-a"] = [tx("t1", { amount: -120 })];
    expect((await sync()).corrections).toHaveLength(1);
    feed["remote-a"] = [tx("t1")];
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("t1", { amount: -120 })];
    const [row] = await rows();
    await updateTransaction({ id: row.id, amountCents: 12000 }, database.db);
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("t1")];
    expect((await sync()).corrections).toMatchObject([{ amountCents: 12000, bank: { amountCents: 10000 } }]);
  });

  it("reports an amount the bank zeroed instead of a removal", async () => {
    feed["remote-a"] = [tx("t1")];
    await sync();
    feed["remote-a"] = [tx("t1", { amount: 0 })];
    expect((await sync()).corrections).toMatchObject([{ reason: "bank_entry_changed", bank: { amountCents: 0 } }]);
  });

  it("does not compare a record the bank reports twice with different values", async () => {
    feed["remote-a"] = [tx("t1"), tx("t2", { providerId: "t1", amount: -120 })];
    await sync();
    expect((await sync()).corrections).toEqual([]);
  });

  it("ignores entries the user deleted or cancelled", async () => {
    feed["remote-a"] = [tx("gone"), tx("off"), tx("keep")];
    await sync();
    await database.db.delete(transactions).where(eq(transactions.importFingerprint, "pluggy:bank:gone"));
    const off = (await rows()).find((row) => row.importFingerprint === "pluggy:bank:off")!;
    await updateTransaction({ id: off.id, status: "cancelled" }, database.db);
    feed["remote-a"] = [tx("gone", { amount: -1 }), tx("off", { amount: -1 }), tx("keep")];
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("keep")];
    expect((await sync()).corrections).toEqual([]);
    expect(await rows()).toHaveLength(2);
  });

  it("does not report a pending row that posts with another amount or under another id", async () => {
    feed["remote-a"] = [tx("same", { status: "PENDING" }), tx("old", { status: "PENDING", amount: -50 })];
    await sync();
    feed["remote-a"] = [tx("same", { amount: -110 }), tx("new", { amount: -50, date: "2026-03-11T15:00:00.000Z" })];
    expect((await sync()).corrections).toEqual([]);
    expect((await sync()).corrections).toEqual([]);
    expect((await rows()).map((row) => [row.importFingerprint, row.amountCents, row.status]).sort()).toEqual([["pluggy:bank:new", 5000, "posted"], ["pluggy:bank:same", 11000, "posted"]]);
    feed["remote-a"] = [tx("same", { amount: -115 }), tx("new", { amount: -55, date: "2026-03-11T15:00:00.000Z" })];
    expect((await sync()).corrections.map((item) => item.bank)).toEqual(expect.arrayContaining([{ amountCents: 11500 }, { amountCents: 5500 }]));
  });

  it("computes the same notices in a dry run, without writing", async () => {
    feed["remote-a"] = [tx("t1")];
    await sync();
    const before = await ledger();
    feed["remote-a"] = [tx("t1", { amount: -120 }), tx("t2")];
    expect((await sync({ dryRun: true })).corrections).toHaveLength(1);
    expect(await ledger()).toEqual(before);
  });
});

describe("entries the bank stopped reporting", () => {
  beforeEach(async () => {
    feed["remote-a"] = [tx("t1"), tx("t2")];
    await sync();
    feed["remote-a"] = [tx("t2")];
  });

  it("reports the entry until it returns, without deleting it", async () => {
    const expected = [{ reason: "bank_entry_removed", accountLabel: "remote-a", description: "Mercado t1", date: "2026-03-10", amountCents: 10000 }];
    expect((await sync()).corrections).toEqual(expected);
    expect((await sync()).corrections).toEqual(expected);
    expect((await rows()).map((row) => row.status)).toEqual(["posted", "posted"]);
    feed["remote-a"] = [tx("t1"), tx("t2")];
    expect((await sync()).corrections).toEqual([]);
  });

  it("stays quiet when the entry is outside a later cutoff", async () => {
    await updateLink("remote-a", { cutoffDate: "2026-03-11" });
    expect((await sync()).corrections).toEqual([]);
    await updateLink("remote-a", { cutoffDate: "2026-03-10" });
    expect((await sync()).corrections).toHaveLength(1);
  });

  it("stays quiet when the account is not read in full, is disabled or is not up to date", async () => {
    const client = api();
    vi.mocked(client.listTransactions).mockRejectedValue(new Error("page 2 failed"));
    expect((await sync({ client })).corrections).toEqual([]);
    itemStatus = "LOGIN_ERROR";
    expect((await sync()).corrections).toEqual([]);
    itemStatus = "UPDATED";
    await updateLink("remote-a", { isEnabled: false });
    expect((await sync()).corrections).toEqual([]);
  });

  it("does not blame another bank account that shares or receives the entry", async () => {
    feed["remote-a"] = [tx("t1"), tx("t2")];
    feed["remote-b"] = [tx("b1")];
    await link("remote-b", checking);
    expect((await sync()).corrections).toEqual([]);
    await updateLink("remote-b", { accountId: savings });
    const [row] = await rows();
    await updateTransaction({ id: row.id, accountId: savings }, database.db);
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [tx("t1", { amount: -120 }), tx("t2")];
    expect((await sync()).corrections).toMatchObject([{ accountLabel: "remote-a", bank: { amountCents: 12000 } }]);
  });
});

describe("transfers and bill payments", () => {
  it("reports an own transfer once, whichever sides changed", async () => {
    await link("remote-b", savings);
    feed["remote-a"] = [own("a1")];
    feed["remote-b"] = [own("b1", { type: "CREDIT", amount: 100, date: "2026-03-12T15:00:00.000Z" })];
    expect((await sync()).corrections).toEqual([]);
    expect((await sync()).corrections).toEqual([]);
    feed["remote-b"] = [own("b1", { type: "CREDIT", amount: 100, date: "2026-03-13T15:00:00.000Z" })];
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [own("a1", { amount: -120 })];
    feed["remote-b"] = [own("b1", { type: "CREDIT", amount: 120, date: "2026-03-13T15:00:00.000Z" })];
    expect((await sync()).corrections).toMatchObject([{ description: "PIX", amountCents: 10000, bank: { amountCents: 12000 } }]);
    feed["remote-a"] = [];
    feed["remote-b"] = [];
    expect((await sync()).corrections).toMatchObject([{ reason: "bank_entry_removed" }]);
    expect(await database.db.query.transfers.findMany()).toHaveLength(1);
  });

  it("reports a corrected bill payment and keeps the payment", async () => {
    const card = (await createAccount({ name: "Cartão", type: "credit", initialBalanceCents: 0, creditClosingDay: 1, creditDueDay: 10 }, database.db)).id;
    await link("remote-card", card, "credit");
    feed["remote-a"] = [tx("p1", { description: "PAGAMENTO FATURA" })];
    await sync();
    expect(await database.db.query.creditCardBillPayments.findMany()).toMatchObject([{ amountCents: 10000 }]);
    feed["remote-a"] = [tx("p1", { description: "PAGAMENTO FATURA", amount: -130 })];
    expect((await sync()).corrections).toMatchObject([{ reason: "bank_entry_changed", amountCents: 10000, bank: { amountCents: 13000 } }]);
    const [payment] = await rows();
    await updateTransaction({ id: payment.id, amountCents: 13000 }, database.db);
    expect((await sync()).corrections).toEqual([]);
    feed["remote-a"] = [];
    expect((await sync()).corrections).toMatchObject([{ reason: "bank_entry_removed", amountCents: 13000 }]);
    expect(await database.db.query.creditCardBillPayments.findMany()).toMatchObject([{ amountCents: 10000 }]);
  });
});

describe("entries imported before the bank values were stored", () => {
  it("reports a correction only when the entry was never edited", async () => {
    feed["remote-a"] = [tx("t1"), tx("t2")];
    await sync();
    const edited = (await rows()).find((row) => row.importFingerprint === "pluggy:bank:t2")!;
    await updateTransaction({ id: edited.id, amountCents: 4000 }, database.db);
    await database.db.update(transactions).set({ updatedAt: new Date(Date.now() + 60_000) }).where(eq(transactions.id, edited.id));
    await forgetBaselines();
    feed["remote-a"] = [tx("t1", { amount: -120 }), tx("t2")];
    expect((await sync()).corrections).toMatchObject([{ description: "Mercado t1", bank: { amountCents: 12000 } }]);
    expect((await sync()).corrections).toHaveLength(1);
    feed["remote-a"] = [tx("t1", { amount: -120 }), tx("t2", { amount: -150 })];
    expect((await sync()).corrections).toHaveLength(2);
  });

  it("does not report an entry that no sync has seen since", async () => {
    feed["remote-a"] = [tx("t1"), tx("t2")];
    await sync();
    await forgetBaselines();
    feed["remote-a"] = [tx("t2")];
    expect((await sync()).corrections).toEqual([]);
  });
});

describe("the attention list limit", () => {
  const many = (count: number, amount: number) => Array.from({ length: count }, (_, index) => tx(`m${index}`, { amount }));
  const flagging = (count: number): PluggySyncStep => ({
    name: "flagging",
    scope: "item",
    run: async () => ({ attention: Array.from({ length: count }, (): PluggyAttentionItem => ({ reason: "card_bill_non_positive", accountLabel: "C", description: "Fatura", date: "2026-03-01", amountCents: 0 })) }),
  });

  it("gives corrections only the space that other items leave, and still counts them all", async () => {
    feed["remote-a"] = many(60, -100);
    await sync();
    feed["remote-a"] = many(60, -120);
    const alone = await sync();
    expect(alone.corrections).toHaveLength(50);
    expect(alone.counts.bankCorrections).toBe(60);
    const crowded = await sync({ steps: [...pluggySyncSteps, flagging(45)] });
    expect(crowded.run.summary?.attention).toHaveLength(50);
    expect(crowded.corrections).toHaveLength(5);
    expect(crowded.run.summary?.attention?.slice(0, 45).every((item) => item.reason === "card_bill_non_positive")).toBe(true);
  });
});
