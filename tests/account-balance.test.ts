import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { accountBalances, anchorToBank, checkBankBalances, describeBalanceSource } from "@/lib/account-balance";
import { pluggySettings } from "@/lib/db/schema";
import type { BalanceEntry, BalanceLedger, BankReading } from "@/lib/interfaces/account-balance";
import { createAccount, listAccounts } from "@/lib/server/accounts";
import { readBankReadings } from "@/lib/server/balances/readings";
import { readAccountBankInfo } from "@/lib/server/balances/settings";
import { createCategory } from "@/lib/server/categories";
import { createTransaction } from "@/lib/server/transactions";
import { createTransfer } from "@/lib/server/transfers";
import { linkBankAccount } from "@/tests/helpers/bank-link";
import { createTestDatabase } from "@/tests/helpers/database";

const account = { id: "a", initialBalanceCents: 1000 };
const entry = (type: BalanceEntry["type"], amountCents: number, extra: Partial<BalanceEntry> = {}): BalanceEntry => ({
  accountId: "a", type, amountCents, status: "posted", transactionDate: "2026-07-10", importFingerprint: null, createdAt: new Date("2026-07-10T12:00:00Z"), ...extra,
});
const ledger = (transactionRows: BalanceEntry[], transferRows: BalanceLedger["transfers"] = []): BalanceLedger => ({ transactions: transactionRows, transfers: transferRows });
const reading = (balanceCents: number, day = "2026-07-15"): BankReading => ({ balanceCents, day, collectedAt: new Date(`${day}T12:00:00Z`), savedAt: new Date(`${day}T13:00:00Z`) });

describe("account balance rule", () => {
  it("adds what came in, subtracts what went out and moves transfers on both sides", () => {
    const rows = ledger(
      [entry("income", 500), entry("expense", 200), entry("investment_contribution", 100), entry("investment_withdrawal", 25)],
      [
        { fromAccountId: "a", toAccountId: "b", amountCents: 50, transferDate: "2026-07-10", createdAt: new Date() },
        { fromAccountId: "b", toAccountId: "a", amountCents: 75, transferDate: "2026-07-10", createdAt: new Date() },
      ],
    );
    expect([...accountBalances([account, { id: "b", initialBalanceCents: 0 }], rows)]).toEqual([["a", 1250], ["b", -25]]);
  });

  it("counts only posted entries, of the given accounts, accepted by the filter", () => {
    const rows = ledger([entry("income", 500, { status: "pending" }), entry("income", 500, { status: "cancelled" }), entry("income", 500, { accountId: "other" }), entry("income", 7, { transactionDate: "2026-08-01" })]);
    expect(accountBalances([account], rows, ({ date }) => date < "2026-08-01").get("a")).toBe(1000);
    expect(accountBalances([account], rows).get("a")).toBe(1007);
  });
});

describe("bank balance check", () => {
  it("compares both sides at the moment of the reading, ignoring later entries", () => {
    const rows = ledger([entry("expense", 300), entry("expense", 400, { transactionDate: "2026-07-16" })]);
    const checks = checkBankBalances([account], rows, new Map([["a", reading(650)]]));
    expect(checks.get("a")).toEqual({ bankCents: 650, appCents: 700, differenceCents: -50, collectedAt: "2026-07-15T12:00:00.000Z" });
  });

  it("separates what the bank already had from what was typed later on the day of the reading", () => {
    const sameDay = { transactionDate: "2026-07-15" };
    const rows = ledger([
      entry("expense", 1, { ...sameDay, createdAt: new Date("2026-07-15T11:00:00Z") }),
      entry("expense", 10, { ...sameDay, createdAt: new Date("2026-07-15T20:00:00Z") }),
      entry("expense", 100, { ...sameDay, createdAt: new Date("2026-07-15T20:00:00Z"), importFingerprint: "pluggy:x" }),
    ]);
    expect(checkBankBalances([account], rows, new Map([["a", reading(0)]])).get("a")!.appCents).toBe(899);
  });

  it("keeps each later entry exactly once on top of the bank balance", () => {
    const rows = ledger([entry("expense", 300), entry("expense", 400, { transactionDate: "2026-07-16" })]);
    const checks = checkBankBalances([account], rows, new Map([["a", reading(650)]]));
    expect(accountBalances(anchorToBank([account], checks), rows).get("a")).toBe(250);
  });

  it("says nothing about an account without a reading, not a zero", () => {
    expect(checkBankBalances([account], ledger([]), new Map()).size).toBe(0);
    expect(anchorToBank([account], new Map())).toEqual([account]);
    expect(describeBalanceSource([account], new Map())).toEqual({ accountCount: 1, bankAccountCount: 0, collectedAt: null });
  });

  it("dates a mixed total by its oldest reading", () => {
    const accounts = [account, { id: "b", initialBalanceCents: 0 }, { id: "c", initialBalanceCents: 0 }];
    const checks = checkBankBalances(accounts, ledger([]), new Map([["a", reading(1, "2026-07-15")], ["b", reading(2, "2026-07-12")]]));
    expect(describeBalanceSource(accounts, checks)).toEqual({ accountCount: 3, bankAccountCount: 2, collectedAt: "2026-07-12T12:00:00.000Z" });
  });
});

describe("stored bank readings", () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  beforeEach(async () => { database = await createTestDatabase(); });
  afterEach(async () => { await database.cleanup(); });

  it("sums the bank accounts that feed one app account, and waits for all of them", async () => {
    const { db } = database;
    const main = await createAccount({ name: "Conta", type: "checking", initialBalanceCents: 0 }, db);
    await linkBankAccount(db, main.id, { balanceCents: 1000, collectedAt: "2026-07-15T12:00:00Z" }, { external: "one" });
    await linkBankAccount(db, main.id, { balanceCents: -200, collectedAt: "2026-07-14T12:00:00Z" }, { external: "two" });
    await linkBankAccount(db, main.id, undefined, { external: "off", isEnabled: false });
    expect((await readBankReadings(db)).get(main.id)).toMatchObject({ balanceCents: 800, day: "2026-07-14" });
    await linkBankAccount(db, main.id, undefined, { external: "three" });
    expect((await readBankReadings(db)).size).toBe(0);
  });

  it("keeps the balance encrypted in the database", async () => {
    const { db } = database;
    const main = await createAccount({ name: "Conta", type: "checking", initialBalanceCents: 0 }, db);
    await linkBankAccount(db, main.id, { balanceCents: 123456, collectedAt: "2026-07-15T12:00:00Z" });
    const [row] = (await db.$client.execute("SELECT balance_cents, balance_collected_at FROM pluggy_account_links")).rows;
    expect(String(row.balance_cents)).not.toContain("123456");
    expect(String(row.balance_cents)).toMatch(/^pfc:v2:/);
  });

  it("describes the bank side of each account and the transfer destination", async () => {
    const { db } = database;
    const main = await createAccount({ name: "Conta", type: "checking", initialBalanceCents: 1000 }, db);
    const waiting = await createAccount({ name: "Nova", type: "checking", initialBalanceCents: 0 }, db);
    const manual = await createAccount({ name: "Carteira", type: "cash", initialBalanceCents: 0 }, db);
    const other = await createAccount({ name: "Outras contas próprias", type: "checking", initialBalanceCents: 0 }, db);
    await db.insert(pluggySettings).values({ ownerNames: "[]", otherOwnAccountId: other.id });
    await linkBankAccount(db, main.id, { balanceCents: 900, collectedAt: "2026-07-15T12:00:00Z" });
    await linkBankAccount(db, waiting.id);
    const info = await readAccountBankInfo(db);
    expect(info[main.id]).toMatchObject({ isLinked: true, isTransferDestination: false, check: { bankCents: 900, appCents: 1000, differenceCents: -100 } });
    expect(info[waiting.id]).toEqual({ isLinked: true, isTransferDestination: false, check: null });
    expect(info[other.id]).toEqual({ isLinked: false, isTransferDestination: true, check: null });
    expect(info[manual.id]).toBeUndefined();
  });

  it("gives the account list the same balances as the rule", async () => {
    const { db } = database;
    const main = await createAccount({ name: "Conta", type: "checking", initialBalanceCents: 1000 }, db);
    const wallet = await createAccount({ name: "Carteira", type: "cash", initialBalanceCents: 0 }, db);
    const salary = await createCategory({ name: "Salário", group: "income" }, db);
    await createTransaction({ accountId: main.id, categoryId: salary.id, type: "income", amountCents: 500, transactionDate: "2026-07-01", competenceMonth: "2026-07", description: "Salário", status: "posted" }, db);
    await createTransfer({ fromAccountId: main.id, toAccountId: wallet.id, amountCents: 300, transferDate: "2026-07-02", competenceMonth: "2026-07", description: "Saque" }, db);
    expect(await db.query.transactions.findMany()).toHaveLength(1);
    const balances = Object.fromEntries((await listAccounts(undefined, db)).map((row) => [row.name, row.currentBalanceCents]));
    expect(balances).toEqual({ Conta: 1200, Carteira: 300 });
  });
});
