import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { recurringOccurrenceLinks } from "@/lib/db/schema";
import { createAccount, getAccountDetails } from "@/lib/server/accounts";
import { getBudgetOverview, saveBudget } from "@/lib/server/budgets";
import { archiveCategory, createCategory, deleteCategory, updateCategory } from "@/lib/server/categories";
import { createCreditCardCharge, getCreditCardOverview } from "@/lib/server/credit-card";
import { getDailyExpenseMap } from "@/lib/server/daily-expenses";
import { getDashboardData, getMonthlyDashboard } from "@/lib/server/dashboard";
import { getOrCreatePendingCategory } from "@/lib/server/pending-category";
import { createRecurringTemplate } from "@/lib/server/recurring";
import { getReport, getReportInitial } from "@/lib/server/reports";
import { getSpendingSummary } from "@/lib/server/spending-summary";
import { createTransaction, listTransactions, updateTransaction } from "@/lib/server/transactions";
import { createTestDatabase } from "@/tests/helpers/database";

const MONTH = "2026-06";
let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let card: string;
let food: string;
let rent: string;
let salary: string;

const db = () => database.db;
const entry = (type: "income" | "expense", amountCents: number, overrides: Record<string, unknown> = {}) => createTransaction({
  accountId: checking, type, amountCents, transactionDate: `${MONTH}-10`, competenceMonth: MONTH, description: type === "income" ? "Entrada" : "Gasto", ...overrides,
}, db());
const totals = async () => (await getMonthlyDashboard(MONTH, db())).totals;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-07-16T12:00:00Z"));
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 0 }, db())).id;
  card = (await createAccount({ name: "Cartão", type: "credit", initialBalanceCents: 0, creditClosingDay: 25, creditDueDay: 5 }, db())).id;
  food = (await createCategory({ name: "Mercado teste", group: "variable_expense" }, db())).id;
  rent = (await createCategory({ name: "Aluguel teste", group: "fixed_expense" }, db())).id;
  salary = (await createCategory({ name: "Renda teste", group: "income" }, db())).id;
});

afterEach(async () => {
  vi.useRealTimers();
  db().$client.close();
  await database.cleanup();
});

describe("refunds", () => {
  it("lowers the category in the month the money came in and is not income, without touching the balance", async () => {
    await entry("expense", 10000, { categoryId: food });
    await entry("income", 50000, { categoryId: salary });
    const refund = await entry("income", 3000, { transactionDate: `${MONTH}-20` });
    const balance = (await getAccountDetails(checking, db())).currentBalanceCents;
    await updateTransaction({ id: refund.id, refundCategoryId: food }, db());

    expect(await totals()).toMatchObject({ incomeCents: 50000, variableExpenseCents: 7000, uncategorizedExpenseCents: 0, netResultCents: 43000 });
    expect((await getAccountDetails(checking, db())).currentBalanceCents).toBe(balance);
    const report = await getReport({ mode: "monthly", period: MONTH }, db());
    expect(report.categories).toContainEqual(expect.objectContaining({ name: "Mercado teste", type: "expense", amountCents: 7000 }));
    expect(report.entries.find((row) => row.id === refund.id)).toMatchObject({ type: "expense", amountCents: -3000, isRefund: true, category: "Mercado teste" });
    expect((await getReportInitial({ mode: "monthly", period: MONTH }, db())).expenseGroups.totals).toMatchObject({ variableCents: 7000, totalCents: 7000 });
    const summary = await getSpendingSummary({ fromMonth: MONTH, includeEntries: true }, db());
    expect(summary.totals).toMatchObject({ incomeCents: 50000, expenseCents: 7000, variableExpenseCents: 7000 });
    expect(summary.entries!.find((row) => row.id === refund.id)).toMatchObject({ type: "expense", isRefund: true, amountCents: -3000, isUncategorized: false });
    const map = await getDailyExpenseMap(MONTH, db());
    expect(map).toMatchObject({ expenseCents: 10000, creditCents: 3000, netCents: 7000 });
    expect(map.entries.find((row) => row.id === refund.id)).toMatchObject({ direction: "credit", category: "Mercado teste" });
  });

  it("keeps every view finite when the refund is larger than the spending", async () => {
    await entry("expense", 1000, { categoryId: food });
    await entry("income", 5000, { refundCategoryId: food });
    await saveBudget({ categoryId: food, competenceMonth: MONTH, amountCents: 20000 }, db());
    const budget = await getBudgetOverview(MONTH, db());
    expect(budget.rows).toMatchObject([{ committedCents: -4000, remainingCents: 24000, percent: 0, state: "below" }]);
    expect(budget.rows[0].expenses.map((row) => row.origin).sort()).toEqual(["Estorno", "Lançamento"]);
    expect(await totals()).toMatchObject({ incomeCents: 0, variableExpenseCents: -4000, netResultCents: 4000 });
    const groups = (await getReportInitial({ mode: "monthly", period: MONTH }, db())).expenseGroups;
    expect(groups.totals).toMatchObject({ totalCents: -4000, variableShare: null });
    const dashboard = await getDashboardData(MONTH, db());
    expect(dashboard.categorySpending).toMatchObject([{ amountCents: -4000 }]);
    expect(dashboard.expenses).toMatchObject([{ amountCents: 1000 }]);
  });

  it("counts in the card invoice view as less spending, not as income", async () => {
    await entry("income", 50000, { categoryId: salary });
    await entry("expense", 10000, { categoryId: food });
    await entry("income", 3000, { refundCategoryId: food });
    const overview = await getCreditCardOverview(MONTH, db(), { accountId: card });
    expect(overview).toMatchObject({ budgetSummary: { incomeCents: 50000, nonCardExpenseCents: 7000, availableForInvoiceCents: 43000 } });
  });

  it("is listed with its category and never as waiting for one", async () => {
    const refund = await entry("income", 3000, { refundCategoryId: food });
    const [row] = await listTransactions({ competenceMonth: MONTH }, db());
    expect(row).toMatchObject({ id: refund.id, type: "income", refundCategory: { name: "Mercado teste" } });
    expect(await listTransactions({ uncategorized: true }, db())).toEqual([]);
  });

  it("drops the mark when the type changes or when asked", async () => {
    const refund = await entry("income", 3000, { refundCategoryId: food, categoryId: salary });
    expect(await updateTransaction({ id: refund.id, notes: "x" }, db())).toMatchObject({ refundCategoryId: food });
    expect(await updateTransaction({ id: refund.id, type: "expense", categoryId: food }, db())).toMatchObject({ refundCategoryId: null });
    await updateTransaction({ id: refund.id, type: "income", categoryId: salary, refundCategoryId: food }, db());
    expect(await updateTransaction({ id: refund.id, refundCategoryId: null }, db())).toMatchObject({ refundCategoryId: null, categoryId: salary });
    expect(await totals()).toMatchObject({ incomeCents: 3000, variableExpenseCents: 0 });
  });

  it("refuses an expense, a wrong, an archived, a placeholder or a missing category", async () => {
    const pending = (await getOrCreatePendingCategory(db())).id;
    await expect(entry("expense", 100, { refundCategoryId: food })).rejects.toMatchObject({ code: "INVALID_REFUND" });
    for (const refundCategoryId of [salary, pending]) await expect(entry("income", 100, { refundCategoryId })).rejects.toMatchObject({ code: "INVALID_REFUND_CATEGORY" });
    await expect(entry("income", 100, { refundCategoryId: crypto.randomUUID() })).rejects.toMatchObject({ code: "CATEGORY_NOT_FOUND" });
    await archiveCategory(rent, db());
    await expect(entry("income", 100, { refundCategoryId: rent })).rejects.toMatchObject({ code: "CATEGORY_ARCHIVED" });
  });

  it("protects the category that a refund lowers", async () => {
    await entry("income", 100, { refundCategoryId: food });
    await expect(deleteCategory(food, db())).rejects.toMatchObject({ code: "CATEGORY_IN_USE" });
    await expect(updateCategory({ id: food, group: "income" }, db())).rejects.toMatchObject({ code: "CATEGORY_GROUP_IN_USE" });
  });
});

describe("fixed or variable", () => {
  it("counts every kind of recurrence as fixed in every view, and ignores a dismissed link", async () => {
    const template = await createRecurringTemplate({ accountId: checking, categoryId: food, type: "expense", amountCents: 1000, dayOfMonth: 10, startMonth: "2026-01", description: "Assinatura" }, db());
    await entry("expense", 1000, { categoryId: food, recurringTemplateId: template.id });
    const [manual, auto, dismissed] = [await entry("expense", 200, { categoryId: food }), await entry("expense", 30), await entry("expense", 4, { categoryId: food })];
    const charge = await createCreditCardCharge({ accountId: card, categoryId: food, description: "Curso", purchaseDate: "2026-05-02", totalAmountCents: 60000, installmentCount: 2, firstInvoiceMonth: MONTH }, db());
    const link = { recurringTemplateId: template.id, competenceMonth: MONTH };
    await db().insert(recurringOccurrenceLinks).values([
      { ...link, transactionId: manual.id, kind: "manual" }, { ...link, transactionId: auto.id, kind: "auto" },
      { ...link, transactionId: dismissed.id, kind: "dismissed" }, { ...link, creditCardChargeId: charge.id, kind: "auto" },
    ]);
    const expected = { fixedExpenseCents: 31230, variableExpenseCents: 4, uncategorizedExpenseCents: 0 };
    expect(await totals()).toMatchObject(expected);
    expect((await getReport({ mode: "monthly", period: MONTH }, db())).totals).toMatchObject(expected);
    expect((await getSpendingSummary({ fromMonth: MONTH }, db())).totals).toMatchObject(expected);
    const { expenseGroups } = await getReportInitial({ mode: "monthly", period: MONTH }, db());
    expect(expenseGroups).toMatchObject({ totals: { fixedCents: 31230, variableCents: 4, unclassifiedCents: 0 }, recurringAsFixedCount: 4 });
    expect((await getMonthlyDashboard("2026-07", db())).totals.fixedExpenseCents).toBe(30000);
    const origins = (await getBudgetOverview(MONTH, db())).rows.flatMap((row) => row.expenses.map((item) => item.origin));
    expect(origins.filter((origin) => origin === "Recorrência vinculada")).toHaveLength(3);
    expect(origins).toContain("Recorrência gerada");
  });
});
