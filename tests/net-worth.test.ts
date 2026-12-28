import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creditCardBills, investmentHoldings, investmentPortfolio, investmentPositionSnapshots, pluggySettings } from "@/lib/db/schema";
import type { NetWorthBill, NetWorthCards, NetWorthPoint } from "@/lib/interfaces/net-worth";
import { netWorthChange, openInvoicesCents, sliceNetWorth } from "@/lib/net-worth";
import { createAccount } from "@/lib/server/accounts";
import { getInvestmentOverview } from "@/lib/server/investment-operations";
import { getNetWorthHistory } from "@/lib/server/net-worth";
import { createTransfer } from "@/lib/server/transfers";
import { createTestDatabase } from "@/tests/helpers/database";
import { seedForecast } from "@/tests/helpers/forecast";

const bill = (invoiceMonth: string, dueDate: string, totalCents: number, extra: Partial<NetWorthBill> = {}): NetWorthBill => ({ accountId: "card", invoiceMonth, dueDate, totalCents, priorBalanceCents: 0, settledOn: null, payments: [], ...extra });
const cards = (bills: NetWorthBill[], entries: NetWorthCards["entries"] = []): NetWorthCards => ({ dueDays: new Map([["card", 10]]), bills, entries });

describe("invoices owed on a date", () => {
  it("counts a statement until the day it is paid", () => {
    const paid = cards([bill("2026-07", "2026-07-10", 1000, { settledOn: "2026-07-09" })]);
    expect([openInvoicesCents(paid, "2026-07-08"), openInvoicesCents(paid, "2026-07-09")]).toEqual([1000, 0]);
    const partly = cards([bill("2026-07", "2026-07-10", 1000, { payments: [{ date: "2026-07-05", amountCents: 400 }] })]);
    expect([openInvoicesCents(partly, "2026-07-04"), openInvoicesCents(partly, "2026-07-31")]).toEqual([1000, 600]);
  });

  it("does not count an old unpaid invoice again once another one was issued", () => {
    const rolled = cards([bill("2026-06", "2026-06-10", 1000), bill("2026-07", "2026-07-10", 1500, { priorBalanceCents: 1000 })]);
    expect(openInvoicesCents(rolled, "2026-06-30")).toBe(1500);
    expect(openInvoicesCents(rolled, "2026-07-31")).toBe(1500);
  });

  it("counts the invoice being formed with the purchases made until then, and no later installment", () => {
    const entry = (invoiceMonth: string, date: string, amountCents: number) => ({ accountId: "card", invoiceMonth, date, amountCents });
    const forming = cards([bill("2026-08", "2026-08-10", 900)], [entry("2026-08", "2026-07-20", 300), entry("2026-08", "2026-08-01", 600), entry("2026-09", "2026-07-20", 300)]);
    expect(openInvoicesCents(forming, "2026-07-31")).toBe(300);
    expect(openInvoicesCents(cards([], [entry("2026-08", "2026-07-20", 300), entry("2026-07", "2026-07-02", 50)]), "2026-07-31")).toBe(300);
    expect(openInvoicesCents(cards([], [entry("2026-08", "2026-07-20", -300)]), "2026-07-31")).toBe(0);
  });
});

describe("net worth points", () => {
  const point = (totalCents: number | null): NetWorthPoint => ({ month: "2026-07", endDate: "2026-07-31", accountsCents: 0, investmentsCents: 0, invoicesCents: 0, totalCents });
  it("compares only complete months", () => {
    expect(netWorthChange(point(10), point(4))).toBe(6);
    expect(netWorthChange(point(null), point(4))).toBeNull();
    expect(netWorthChange(point(4), point(null))).toBeNull();
    expect(netWorthChange(point(4), undefined)).toBeNull();
    expect(sliceNetWorth(Array.from({ length: 30 }, () => point(1)), "12m")).toHaveLength(13);
    expect(sliceNetWorth([point(1)], "all")).toHaveLength(1);
  });
});

describe("net worth history", () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let seed: Awaited<ReturnType<typeof seedForecast>>;
  const history = async () => (await getNetWorthHistory(database.db)).points;
  const holding = async (cents: number, extra = {}) => (await database.db.insert(investmentHoldings).values({
    name: "CDB", assetClass: "fixed_income", instrumentType: "cdb", valuationMode: "manual_balance", currentValueCents: cents, valueAsOf: "2026-07-16", ...extra,
  } as typeof investmentHoldings.$inferInsert).returning())[0];
  const snapshot = (holdingId: string, snapshotDate: string, currentValueCents: number) => database.db.insert(investmentPositionSnapshots).values({ holdingId, snapshotDate, currentValueCents, valuationSource: "manual_balance" } as typeof investmentPositionSnapshots.$inferInsert);

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-07-16T15:00:00Z"), toFake: ["Date"] });
    database = await createTestDatabase();
    seed = await seedForecast(database.db);
    await seed.entry({ accountId: seed.checking, amountCents: 1_000, date: "2026-05-10" });
  });
  afterEach(async () => { vi.useRealTimers(); await database.cleanup(); });

  it("adds accounts and the savings reserve, and subtracts the open invoice, from the first entry on", async () => {
    await seed.purchase(seed.card, 5_000, "2026-07-10");
    const points = await history();
    expect(points.map((point) => point.month)).toEqual(["2026-05", "2026-06", "2026-07"]);
    expect(points.at(-1)).toEqual({ month: "2026-07", endDate: "2026-07-16", accountsCents: 999_000, investmentsCents: 0, invoicesCents: 5_000, totalCents: 994_000 });
  });

  it("does not show a total for months before the first investment record", async () => {
    const cdb = await holding(60_000);
    await snapshot(cdb.id, "2026-06-20", 50_000);
    const points = await history();
    expect(points.map((point) => [point.investmentsCents, point.totalCents])).toEqual([[null, null], [50_000, 1_049_000], [60_000, 1_059_000]]);
  });

  it("does not add investment accounts to the positions, which are the same money", async () => {
    const broker = await createAccount({ name: "Corretora", type: "investment", initialBalanceCents: 0 }, database.db);
    await createTransfer({ fromAccountId: seed.checking, toAccountId: broker.id, amountCents: 20_000, transferDate: "2026-06-10", competenceMonth: "2026-06", description: "Corretora" }, database.db);
    expect((await history()).at(-1)).toMatchObject({ accountsCents: 979_000, investmentsCents: 20_000, totalCents: 999_000 });
    await holding(21_000);
    expect((await history()).at(-1)).toMatchObject({ investmentsCents: 21_000, totalCents: 1_000_000 });
  });

  it("counts the reserve once, linked to the bank or kept by a manual checkpoint", async () => {
    await database.db.insert(investmentPortfolio).values({ checkpointBalanceCents: 30_000, checkpointDate: "2026-06-15", expectedMonthlyRateBps: 0, reserveAmountCents: 10_000 } as typeof investmentPortfolio.$inferInsert);
    expect((await history()).map((point) => point.investmentsCents)).toEqual([null, 30_000, 30_000]);
    await holding(45_000, { externalAssetId: "bank-position" });
    const current = (await history()).at(-1)!;
    expect(current.investmentsCents).toBe(45_000);
    expect(current.investmentsCents).toBe((await getInvestmentOverview(database.db)).totalCents);
  });

  it("does not call a contribution without any investment record a zero", async () => {
    await seed.entry({ accountId: seed.checking, amountCents: 5_000, date: "2026-06-10", type: "investment_contribution" });
    expect((await history()).map((point) => point.investmentsCents)).toEqual([0, null, null]);
  });

  it("leaves the transfer destination out and ignores a paid invoice", async () => {
    const other = await createAccount({ name: "Outras contas próprias", type: "checking", initialBalanceCents: 7_777 }, database.db);
    await database.db.insert(pluggySettings).values({ ownerNames: "[]", otherOwnAccountId: other.id });
    await database.db.insert(creditCardBills).values({ accountId: seed.card, invoiceMonth: "2026-07", dueDate: "2026-07-20", statementTotalCents: 8_000, currentChargesTotalCents: 8_000, priorBalanceCents: 0, preStatementPaymentsCents: 0, ignoredAmountCents: 0, status: "paid", paidAt: "2026-07-15" });
    const points = await history();
    expect(points.at(-1)).toMatchObject({ accountsCents: 999_000, invoicesCents: 0 });
    expect(points.at(-2)).toMatchObject({ invoicesCents: 8_000 });
  });
});

describe("net worth without data", () => {
  it("has no points", async () => {
    const database = await createTestDatabase();
    expect(await getNetWorthHistory(database.db)).toMatchObject({ points: [] });
    await database.cleanup();
  });
});
