import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAccount } from "@/lib/server/accounts";
import { upsertCreditCardBill } from "@/lib/server/credit-card-bills";
import { readOverdueBills } from "@/lib/server/overdue-bills";
import { autoLinkRecurringOccurrences, canUndoRecurringPayment, listRecurringOccurrences, markRecurringExpensePaid, saveRecurringLinks, unmarkRecurringExpensePaid, updateRecurringTemplate } from "@/lib/server/recurring";
import { linkBankAccount } from "@/tests/helpers/bank-link";
import { createTestDatabase } from "@/tests/helpers/database";
import { seedForecast } from "@/tests/helpers/forecast";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedForecast>>;
const overdue = (today = "2026-07-16") => readOverdueBills(today, database.db);

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-07-16T15:00:00Z"), toFake: ["Date"] });
  database = await createTestDatabase();
  seed = await seedForecast(database.db);
  await linkBankAccount(database.db, seed.checking);
});
afterEach(async () => { vi.useRealTimers(); await database.cleanup(); });

describe("overdue bills", () => {
  it("lists only bills due before today without a payment, oldest first", async () => {
    await seed.rule({ accountId: seed.checking, amountCents: 100, dayOfMonth: 10, description: "Internet" });
    await seed.rule({ accountId: seed.checking, amountCents: 200, dayOfMonth: 8, description: "Luz" });
    await seed.rule({ accountId: seed.checking, amountCents: 300, dayOfMonth: 16, description: "Hoje" });
    await seed.rule({ accountId: seed.checking, amountCents: 400, dayOfMonth: 5, description: "Futura", startMonth: "2026-08" });
    await seed.rule({ accountId: seed.checking, amountCents: 500, dayOfMonth: 5, description: "Salário", type: "income" });
    await seed.rule({ accountId: seed.card, amountCents: 600, dayOfMonth: 5, description: "No cartão" });
    expect((await overdue()).bills.map((bill) => [bill.description, bill.dueDate])).toEqual([["Luz", "2026-07-08"], ["Internet", "2026-07-10"]]);
  });

  it("still warns in the first days of a month about the end of the previous one", async () => {
    await seed.rule({ accountId: seed.checking, amountCents: 100, dayOfMonth: 31, description: "Condomínio" });
    expect((await overdue("2026-08-02")).bills).toMatchObject([{ month: "2026-07", dueDate: "2026-07-31" }]);
    expect((await overdue("2026-08-20")).bills).toEqual([]);
  });

  it("ignores accounts the bank does not write to, where the app records the bill itself", async () => {
    const wallet = await createAccount({ name: "Carteira", type: "cash", initialBalanceCents: 0 }, database.db);
    await seed.rule({ accountId: wallet.id, amountCents: 100, dayOfMonth: 2 });
    expect((await overdue()).bills).toEqual([]);
  });

  it("warns about an unpaid invoice past its due date", async () => {
    await upsertCreditCardBill({ accountId: seed.card, invoiceMonth: "2026-07", dueDate: "2026-07-10", statementTotalCents: 8_000, currentChargesTotalCents: 8_000 }, database.db);
    expect((await overdue()).invoices).toMatchObject([{ accountName: "Cartão", invoiceMonth: "2026-07", dueDate: "2026-07-10", amountCents: 8_000 }]);
    expect((await overdue("2026-07-10")).invoices).toEqual([]);
  });
});

describe("bill marked as paid by hand", () => {
  it("leaves the warning without an entry, and comes back when undone", async () => {
    const rent = await seed.rule({ accountId: seed.checking, amountCents: 9_000, dayOfMonth: 5 });
    await markRecurringExpensePaid(rent.id, "2026-07", database.db);
    await markRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect((await overdue()).bills).toEqual([]);
    expect(await database.db.query.transactions.findMany()).toEqual([]);
    expect(await database.db.query.recurringPaidMarks.findMany()).toHaveLength(1);
    expect(await listRecurringOccurrences("2026-07", database.db)).toMatchObject({ markedKeys: [`${rent.id}:2026-07`], recordedKeys: [`${rent.id}:2026-07`] });
    await unmarkRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect((await overdue()).bills).toHaveLength(1);
  });

  it("links the real entry when it arrives, once, and drops the mark", async () => {
    const rent = await seed.rule({ accountId: seed.checking, amountCents: 9_000, dayOfMonth: 5 });
    await markRecurringExpensePaid(rent.id, "2026-07", database.db);
    const entry = await seed.entry({ accountId: seed.checking, amountCents: 9_100, date: "2026-07-07" });
    expect(await autoLinkRecurringOccurrences(["2026-07"], database.db)).toHaveLength(1);
    expect(await autoLinkRecurringOccurrences(["2026-07"], database.db)).toEqual([]);
    expect(await database.db.query.recurringPaidMarks.findMany()).toEqual([]);
    const { byTemplate, markedKeys } = await listRecurringOccurrences("2026-07", database.db);
    expect(byTemplate[rent.id]).toMatchObject({ recordedCents: 9_100, entries: [{ id: entry.id, source: "auto" }] });
    expect(markedKeys).toEqual([]);
  });

  it("gives way to an entry linked by hand", async () => {
    const rent = await seed.rule({ accountId: seed.checking, amountCents: 9_000, dayOfMonth: 5 });
    await markRecurringExpensePaid(rent.id, "2026-07", database.db);
    const entry = await seed.entry({ accountId: seed.checking, amountCents: 5_000, date: "2026-07-07" });
    expect(await autoLinkRecurringOccurrences(["2026-07"], database.db)).toEqual([]);
    await saveRecurringLinks({ templateId: rent.id, month: "2026-07", transactionIds: [entry.id], chargeIds: [] }, database.db);
    expect(await database.db.query.recurringPaidMarks.findMany()).toEqual([]);
    expect((await overdue()).bills).toEqual([]);
  });

  it("creates the entry in an account the bank does not write to, and undoes one paid early", async () => {
    const wallet = await createAccount({ name: "Carteira", type: "cash", initialBalanceCents: 0 }, database.db);
    const rent = await seed.rule({ accountId: wallet.id, amountCents: 9_000, dayOfMonth: 25 });
    expect(await markRecurringExpensePaid(rent.id, "2026-07", database.db)).toMatchObject({ status: "posted", transactionDate: "2026-07-16" });
    expect(await canUndoRecurringPayment(rent.id, "2026-07", database.db)).toBe(true);
    await unmarkRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect(await database.db.query.transactions.findMany()).toMatchObject([{ status: "pending", transactionDate: "2026-07-25" }]);
  });

  it("keeps the date of a late payment, which cannot go back to pending", async () => {
    const wallet = await createAccount({ name: "Carteira", type: "cash", initialBalanceCents: 0 }, database.db);
    const rent = await seed.rule({ accountId: wallet.id, amountCents: 9_000, dayOfMonth: 5 });
    expect(await markRecurringExpensePaid(rent.id, "2026-07", database.db)).toMatchObject({ transactionDate: "2026-07-05" });
    expect(await canUndoRecurringPayment(rent.id, "2026-07", database.db)).toBe(false);
    await unmarkRecurringExpensePaid(rent.id, "2026-07", database.db);
    expect(await database.db.query.transactions.findMany()).toMatchObject([{ status: "posted" }]);
  });

  it("refuses an income, an unknown rule and an invalid month", async () => {
    const salary = await seed.rule({ accountId: seed.checking, amountCents: 9_000, dayOfMonth: 5, type: "income" });
    await expect(markRecurringExpensePaid(salary.id, "2026-07", database.db)).rejects.toThrow("não encontrada");
    await expect(unmarkRecurringExpensePaid(crypto.randomUUID(), "2026-07", database.db)).rejects.toThrow("não encontrada");
    await expect(markRecurringExpensePaid(salary.id, "2026-13", database.db)).rejects.toThrow();
  });
});

describe("tolerance of a recurrence", () => {
  it("recognises a payment only inside the rule's own limits", async () => {
    const wide = await seed.rule({ accountId: seed.checking, amountCents: 10_000, dayOfMonth: 5, description: "Luz" });
    await seed.entry({ accountId: seed.checking, amountCents: 13_000, date: "2026-07-15" });
    expect(await autoLinkRecurringOccurrences(["2026-07"], database.db)).toEqual([]);
    await updateRecurringTemplate({ id: wide.id, matchAmountPercent: 30, matchDayWindow: 10 }, database.db);
    expect(await autoLinkRecurringOccurrences(["2026-07"], database.db)).toHaveLength(1);
  });
});
