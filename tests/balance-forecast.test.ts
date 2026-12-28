import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { accounts, creditCardBills, pluggySettings } from "@/lib/db/schema";
import type { OpenBalanceForecast } from "@/lib/interfaces/balance-forecast";
import { createAccount } from "@/lib/server/accounts";
import { getBalanceForecast } from "@/lib/server/balance-forecast";
import { upsertCreditCardBill } from "@/lib/server/credit-card-bills";
import { readDashboardBills } from "@/lib/server/dashboard-bills";
import { getProjectedBalance, parseProjectedBalanceSearchParams } from "@/lib/server/projected-balance";
import { generateRecurringTransactions, markRecurringExpensePaid, unmarkRecurringExpensePaid } from "@/lib/server/recurring";
import { getSpendingCapacity } from "@/lib/server/spending-capacity";
import { linkBankAccount } from "@/tests/helpers/bank-link";
import { createTestDatabase } from "@/tests/helpers/database";
import { seedForecast } from "@/tests/helpers/forecast";

const TODAY = "2026-07-16";
let database: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedForecast>>;

const open = async (month = "2026-07", today = TODAY) => {
  const forecast = await getBalanceForecast(month, today, database.db);
  expect(forecast.state).toBe("open");
  return forecast as OpenBalanceForecast;
};

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(`${TODAY}T15:00:00Z`), toFake: ["Date"] });
  database = await createTestDatabase();
  seed = await seedForecast(database.db);
});
afterEach(async () => { vi.useRealTimers(); await database.cleanup(); });

describe("balance forecast of the current month", () => {
  it("adds the income to come and subtracts open bills and invoices until the end of the month", async () => {
    await seed.entry({ accountId: seed.checking, amountCents: 10_000, date: "2026-07-02" });
    await seed.entry({ accountId: seed.checking, amountCents: 40_000, date: "2026-07-25", type: "income", status: "pending" });
    await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 31 });
    await seed.purchase(seed.card, 5_000, "2026-07-01");
    expect(await open()).toMatchObject({ endDate: "2026-07-31", currentCents: 90_000, incomeCents: 40_000, billsCents: 30_000, invoicesCents: 5_000, otherCents: 0, finalCents: 95_000 });
  });

  it("starts from the bank balance and counts later entries once", async () => {
    await linkBankAccount(database.db, seed.checking, { balanceCents: 70_000, collectedAt: "2026-07-15T12:00:00Z" });
    await seed.entry({ accountId: seed.checking, amountCents: 1_000, date: "2026-07-10" });
    await seed.entry({ accountId: seed.checking, amountCents: 2_000, date: "2026-07-16" });
    expect(await open()).toMatchObject({ currentCents: 68_000, finalCents: 68_000, source: { accountCount: 1, bankAccountCount: 1, collectedAt: "2026-07-15T12:00:00.000Z" } });
  });

  it("does not count twice a bill paid by card, which is already in the invoice", async () => {
    await seed.rule({ accountId: seed.card, amountCents: 5_000, dayOfMonth: 25 });
    await seed.purchase(seed.card, 5_000, "2026-07-01");
    const forecast = await open();
    expect(forecast.billsCents + forecast.invoicesCents).toBe(5_000);
  });

  it("subtracts only what is left of a partly paid invoice and nothing of a paid one", async () => {
    await upsertCreditCardBill({ accountId: seed.card, invoiceMonth: "2026-07", dueDate: "2026-07-20", statementTotalCents: 8_000, currentChargesTotalCents: 8_000 }, database.db);
    expect((await open()).invoicesCents).toBe(8_000);
    await database.db.update(creditCardBills).set({ status: "paid", paidAt: "2026-07-16" });
    expect((await open()).invoicesCents).toBe(0);
  });

  it("leaves the reserve, investment accounts, other own accounts and planned contributions out", async () => {
    const other = await createAccount({ name: "Outras contas próprias", type: "checking", initialBalanceCents: 777 }, database.db);
    await createAccount({ name: "Corretora", type: "investment", initialBalanceCents: 555 }, database.db);
    await database.db.insert(pluggySettings).values({ ownerNames: "[]", otherOwnAccountId: other.id });
    await seed.rule({ accountId: seed.checking, amountCents: 20_000, dayOfMonth: 28, type: "investment_contribution", description: "Aporte" });
    expect(await open()).toMatchObject({ currentCents: 100_000, finalCents: 100_000, excludedInvestmentCents: 20_000, source: { accountCount: 1 } });
  });

  it("does not subtract an overdue bill, and drops a bill marked as paid until the mark is undone", async () => {
    await linkBankAccount(database.db, seed.checking);
    await seed.rule({ accountId: seed.checking, amountCents: 9_000, dayOfMonth: 5, description: "Vencida" });
    const rent = await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 25 });
    expect((await open()).billsCents).toBe(30_000);
    await markRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect(await open()).toMatchObject({ billsCents: 0, currentCents: 100_000 });
    expect(await database.db.query.transactions.findMany()).toHaveLength(0);
    await unmarkRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect((await open()).billsCents).toBe(30_000);
  });

  it("moves a bill paid early in an account without a bank from the bills to the balance", async () => {
    const rent = await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 25 });
    await generateRecurringTransactions("2026-07", database.db);
    expect(await open()).toMatchObject({ currentCents: 100_000, billsCents: 30_000, finalCents: 70_000 });
    await markRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect(await open()).toMatchObject({ currentCents: 70_000, billsCents: 0, finalCents: 70_000 });
    await unmarkRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect(await open()).toMatchObject({ currentCents: 100_000, billsCents: 30_000, finalCents: 70_000 });
  });

  it("includes what is due today and works on the last day of the month", async () => {
    await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 31 });
    vi.setSystemTime(new Date("2026-07-31T15:00:00Z"));
    expect(await open("2026-07", "2026-07-31")).toMatchObject({ billsCents: 30_000, finalCents: 70_000 });
  });
});

describe("balance forecast of other months", () => {
  it("shows the balance at the end of a closed month, without estimates", async () => {
    await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 5 });
    await seed.entry({ accountId: seed.checking, amountCents: 1_000, date: "2026-06-30" });
    await seed.entry({ accountId: seed.checking, amountCents: 2_000, date: "2026-07-01" });
    expect(await getBalanceForecast("2026-06", TODAY, database.db)).toEqual({ state: "closed", endDate: "2026-06-30", balanceCents: 99_000 });
    expect(await getBalanceForecast("2026-05", TODAY, database.db)).toEqual({ state: "no_history", endDate: "2026-05-31" });
  });

  it("accumulates the months in between for a future one, and stops after a year", async () => {
    await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 25 });
    expect(await open("2026-08")).toMatchObject({ billsCents: 60_000, finalCents: 40_000, endDate: "2026-08-31" });
    expect(await getBalanceForecast("2028-01", TODAY, database.db)).toMatchObject({ state: "too_far" });
  });

  it("has nothing to show without an account, and falls back to the reserve when it is the only one", async () => {
    await database.db.update(accounts).set({ isArchived: true }).where(eq(accounts.id, seed.checking));
    expect((await open()).currentCents).toBe(900_000);
    await database.db.update(accounts).set({ isArchived: true });
    for (const month of ["2026-07", "2026-06"]) expect(await getBalanceForecast(month, TODAY, database.db)).toMatchObject({ state: "no_accounts" });
  });
});

describe("one number for the same question", () => {
  it("is the same in the dashboard, its bills list, the projected balance and the chat tool", async () => {
    await linkBankAccount(database.db, seed.checking, { balanceCents: 82_345, collectedAt: "2026-07-15T12:00:00Z" });
    await seed.rule({ accountId: seed.checking, amountCents: 30_000, dayOfMonth: 25 });
    await seed.rule({ accountId: seed.checking, amountCents: 7_000, dayOfMonth: 16, description: "Hoje" });
    await seed.rule({ accountId: seed.card, amountCents: 4_000, dayOfMonth: 26, description: "Assinatura" });
    await seed.rule({ accountId: seed.checking, amountCents: 20_000, dayOfMonth: 28, type: "investment_contribution", description: "Aporte" });
    await seed.entry({ accountId: seed.checking, amountCents: 3_000, date: "2026-07-20", status: "pending" });
    await seed.purchase(seed.card, 6_000, "2026-07-02");

    const forecast = await open();
    const bills = await readDashboardBills(TODAY, database.db);
    const projection = await getProjectedBalance(parseProjectedBalanceSearchParams(new URLSearchParams({ period: "end_of_month" }), TODAY), database.db);
    const capacity = await getSpendingCapacity({}, database.db);

    expect(bills.bills.filter((bill) => bill.source === "balance").reduce((total, bill) => total + bill.amountCents, 0)).toBe(forecast.billsCents);
    expect(projection.summary).toMatchObject({ finalProjectedBalanceCents: forecast.finalCents, currentBalanceCents: forecast.currentCents });
    expect(capacity.forecast).toEqual(forecast);
    expect(capacity.projection.balanceNowCents).toBe(forecast.currentCents);
    expect(forecast.finalCents).toBe(forecast.currentCents + forecast.incomeCents - forecast.billsCents - forecast.invoicesCents + forecast.otherCents);
  });
});
