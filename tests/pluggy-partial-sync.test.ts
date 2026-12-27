import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { pluggyAccountLinks, pluggyItems } from "@/lib/db/schema";
import type { PluggyApi } from "@/lib/interfaces/pluggy";
import { pluggyOutdatedBanks } from "@/lib/pluggy-ui";
import { createAccount } from "@/lib/server/accounts";
import { runDailyPluggySync } from "@/lib/server/pluggy/daily-sync";
import { accountCheckStep } from "@/lib/server/pluggy/steps/account-check";
import { runPluggySync } from "@/lib/server/pluggy/sync";
import { createTestDatabase } from "@/tests/helpers/database";

type Database = Awaited<ReturnType<typeof createTestDatabase>>;
let database: Database;

const client: PluggyApi = {
  getItem: vi.fn(async (id: string) => {
    if (id === "item-down") throw new Error("token=segredo");
    return { id, status: "UPDATED", connector: { name: "MeuPluggy" }, lastUpdatedAt: null, nextAutoSyncAt: null };
  }),
  listAccounts: vi.fn(async () => []),
  listTransactions: vi.fn(async () => []),
  listBills: vi.fn(async () => []),
  listInvestments: vi.fn(async () => []),
};

async function seedItem(externalItemId: string, label: string) {
  const [item] = await database.db.insert(pluggyItems).values({ externalItemId, label, connectorName: "MeuPluggy", status: "UPDATED" }).returning();
  return item;
}

beforeEach(async () => { database = await createTestDatabase(); });
afterEach(async () => {
  database.db.$client.close();
  await database.cleanup();
});

it("reports the bank of a failed connection without the raw error", async () => {
  await seedItem("item-ok", "Banco Azul");
  await seedItem("item-down", "Banco Verde");
  const result = await runDailyPluggySync({ db: database.db, client: () => client, configured: true });
  expect(result).toMatchObject({ ran: true, run: { status: "partial" } });
  expect(pluggyOutdatedBanks(result.ran ? result.run.summary : null)).toEqual({ names: ["Banco Verde"], hasUnnamed: false });
  expect(JSON.stringify(result)).not.toContain("segredo");
});

it("reports the bank, not the account name, when only an account fails", async () => {
  const item = await seedItem("item-ok", "Banco Azul");
  const account = await createAccount({ name: "Conta local", type: "checking", initialBalanceCents: 0 }, database.db);
  await database.db.insert(pluggyAccountLinks).values({ itemId: item.id, externalAccountId: "gone", accountId: account.id, remoteName: "Conta remota", kind: "bank", cutoffDate: "2026-01-01" });
  const run = await runPluggySync({ db: database.db, client, steps: [accountCheckStep] });
  expect(run).toMatchObject({ status: "partial", summary: { failures: [{ scope: "account", label: "Conta remota", itemLabel: "Banco Azul" }] } });
  expect(pluggyOutdatedBanks(run.summary)).toEqual({ names: ["Banco Azul"], hasUnnamed: false });
});
