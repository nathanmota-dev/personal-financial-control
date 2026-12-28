import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pluggyAccountLinks, pluggyItems } from "@/lib/db/schema";
import type { PluggyApi, PluggyRemoteTransaction } from "@/lib/interfaces/pluggy";
import { archiveAccount, createAccount, getAccountDetails } from "@/lib/server/accounts";
import { listChangeHistory } from "@/lib/server/change-history/list";
import { undoChange } from "@/lib/server/change-history/undo";
import { pluggyRuntime } from "@/lib/server/pluggy/config";
import { savePluggyIdentity } from "@/lib/server/pluggy/own-identity";
import { runPluggySync } from "@/lib/server/pluggy/sync";
import { createTransfer, deleteTransfer, updateTransfer } from "@/lib/server/transfers";
import { createTestDatabase } from "@/tests/helpers/database";

const CPF = "12345678909";
let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let savings: string;
let parking: string;
let feed: Record<string, PluggyRemoteTransaction[]>;

const db = () => database.db;
const owner = { documentNumber: CPF };
const leg = (id: string, type: "DEBIT" | "CREDIT", overrides: Partial<PluggyRemoteTransaction> = {}): PluggyRemoteTransaction => ({
  id, date: "2026-03-10T15:00:00.000Z", amount: type === "DEBIT" ? -100 : 100, type, status: "POSTED", description: `PIX ${type}`, operationType: "PIX", paymentData: { payer: owner, receiver: owner }, ...overrides,
});
const api = (): PluggyApi => ({
  getItem: vi.fn(async (id: string) => ({ id, status: "UPDATED" })),
  listAccounts: vi.fn(async () => [{ id: "remote-a", type: "BANK", name: "A" }, { id: "remote-b", type: "BANK", name: "B" }]),
  listTransactions: vi.fn(async (id: string) => feed[id] ?? []),
  listBills: vi.fn(async () => []),
  listInvestments: vi.fn(async () => []),
});
const sync = (dryRun = false) => runPluggySync({ db: db(), client: api(), dryRun });
const transfers = () => db().query.transfers.findMany();
const holds = () => db().query.pluggyTransferHolds.findMany();
const manual = () => createTransfer({ fromAccountId: checking, toAccountId: savings, amountCents: 5000, transferDate: "2026-03-10", competenceMonth: "2026-03", description: "Reserva" }, db());

beforeEach(async () => {
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 100000 }, db())).id;
  savings = (await createAccount({ name: "Poupança", type: "savings", initialBalanceCents: 0 }, db())).id;
  parking = (await createAccount({ name: "Outras", type: "checking", initialBalanceCents: 0 }, db())).id;
  feed = {};
  pluggyRuntime().syncRunning = false;
  const [{ id: itemId }] = await db().insert(pluggyItems).values({ externalItemId: "item-1", label: "Banco", connectorName: "MeuPluggy", status: "UPDATED" }).returning();
  for (const [external, accountId] of [["remote-a", checking], ["remote-b", savings]]) {
    await db().insert(pluggyAccountLinks).values({ itemId, externalAccountId: external, accountId, remoteName: external, kind: "bank", cutoffDate: "2026-01-01" });
  }
  await savePluggyIdentity({ names: ["João da Silva"], cpf: CPF, otherOwnAccountId: parking }, db());
});

afterEach(async () => {
  db().$client.close();
  await database.cleanup();
});

describe("editing and deleting a transfer", () => {
  it("moves the balance of both accounts", async () => {
    const row = await manual();
    await updateTransfer({ id: row.id, amountCents: 7000, toAccountId: parking, description: "Outra" }, db());
    expect(await transfers()).toMatchObject([{ id: row.id, amountCents: 7000, toAccountId: parking, description: "Outra", transferDate: "2026-03-10" }]);
    const balance = async (id: string) => (await getAccountDetails(id, db())).currentBalanceCents;
    expect([await balance(checking), await balance(savings), await balance(parking)]).toEqual([93000, 0, 7000]);
    await deleteTransfer(row.id, db());
    expect([await balance(checking), await balance(parking)]).toEqual([100000, 0]);
    expect(await holds()).toEqual([]);
  });

  it("keeps the rules of a new transfer", async () => {
    const row = await manual();
    await expect(updateTransfer({ id: row.id, toAccountId: checking }, db())).rejects.toMatchObject({ code: "INVALID_TRANSFER" });
    await expect(updateTransfer({ id: row.id, transferDate: "2026-02-31" }, db())).rejects.toThrow();
    await expect(updateTransfer({ id: row.id, amountCents: 0 }, db())).rejects.toMatchObject({ name: "ZodError" });
    await expect(updateTransfer({ id: crypto.randomUUID(), amountCents: 1 }, db())).rejects.toMatchObject({ code: "TRANSFER_NOT_FOUND" });
    await expect(deleteTransfer(crypto.randomUUID(), db())).rejects.toMatchObject({ code: "TRANSFER_NOT_FOUND" });
    await archiveAccount(savings, db());
    await expect(updateTransfer({ id: row.id, amountCents: 1 }, db())).rejects.toMatchObject({ code: "ACCOUNT_ARCHIVED" });
    expect(await transfers()).toMatchObject([{ amountCents: 5000 }]);
  });
});

describe("transfers that the bank reported", () => {
  it("does not bring back or overwrite one already recorded from both sides", async () => {
    feed = { "remote-a": [leg("a1", "DEBIT"), leg("a2", "DEBIT", { amount: -20 })], "remote-b": [leg("b1", "CREDIT"), leg("b2", "CREDIT", { amount: 20 })] };
    await sync();
    const [first, second] = await transfers();
    await deleteTransfer(first.id, db());
    await updateTransfer({ id: second.id, amountCents: 999, transferDate: "2026-03-01" }, db());
    await sync();
    expect(await transfers()).toMatchObject([{ id: second.id, amountCents: 999, transferDate: "2026-03-01" }]);
    expect(await holds()).toEqual([]);
  });

  it.each(["DEBIT", "CREDIT"] as const)("does not create a deleted one again when its other side arrives after the %s", async (type) => {
    feed = { "remote-a": [leg("a1", type)] };
    await sync();
    await deleteTransfer((await transfers())[0].id, db());
    expect(await holds()).toHaveLength(1);
    await sync();
    expect(await transfers()).toEqual([]);
    feed["remote-b"] = [leg("b1", type === "DEBIT" ? "CREDIT" : "DEBIT", { date: "2026-03-12T15:00:00.000Z" })];
    await sync(true);
    expect(await holds()).toHaveLength(1);
    await sync();
    await sync();
    expect(await transfers()).toEqual([]);
    expect(await holds()).toEqual([]);
    expect(await db().query.pluggyImportLedger.findMany()).toHaveLength(2);
  });

  it("keeps an edited one, and only fills the account that was still unknown", async () => {
    feed = { "remote-a": [leg("a1", "DEBIT")] };
    await sync();
    const [{ id }] = await transfers();
    await updateTransfer({ id, amountCents: 4000, transferDate: "2026-02-01", competenceMonth: "2026-02", description: "Meu nome" }, db());
    await updateTransfer({ id, amountCents: 4100 }, db());
    expect(await holds()).toMatchObject([{ amountCents: 10000, transferDate: "2026-03-10" }]);
    feed["remote-b"] = [leg("b1", "CREDIT")];
    await sync();
    expect(await transfers()).toMatchObject([{ id, fromAccountId: checking, toAccountId: savings, amountCents: 4100, transferDate: "2026-02-01", description: "Meu nome" }]);
    expect(await holds()).toEqual([]);
  });

  it("respects a destination that the user already chose", async () => {
    feed = { "remote-a": [leg("a1", "DEBIT")] };
    await sync();
    const other = (await createAccount({ name: "Carteira", type: "cash", initialBalanceCents: 0 }, db())).id;
    await updateTransfer({ id: (await transfers())[0].id, toAccountId: other }, db());
    feed["remote-b"] = [leg("b1", "CREDIT")];
    await sync();
    expect(await transfers()).toMatchObject([{ fromAccountId: checking, toAccountId: other }]);
  });

  it("still imports another transfer of a different amount or date", async () => {
    feed = { "remote-a": [leg("a1", "DEBIT")] };
    await sync();
    await deleteTransfer((await transfers())[0].id, db());
    feed["remote-b"] = [leg("b1", "CREDIT", { amount: 55 }), leg("b2", "CREDIT", { date: "2026-03-20T15:00:00.000Z" }), leg("b3", "DEBIT")];
    await sync();
    expect(await transfers()).toHaveLength(3);
    expect(await holds()).toHaveLength(1);
  });

  it("does not hold one whose description alone changed, and finds it after an undone deletion", async () => {
    feed = { "remote-a": [leg("a1", "DEBIT")] };
    await sync();
    const [{ id }] = await transfers();
    await updateTransfer({ id, description: "Reserva" }, db());
    expect(await holds()).toEqual([]);
    await deleteTransfer(id, db());
    await undoChange((await listChangeHistory({ page: 1 }, db())).changes[0].id, db());
    feed["remote-b"] = [leg("b1", "CREDIT")];
    await sync();
    expect(await transfers()).toMatchObject([{ id, toAccountId: savings, description: "Reserva" }]);
  });
});
