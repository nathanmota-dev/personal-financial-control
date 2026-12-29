import { saveBudget, getBudgetOverview, copyPreviousBudgets, removeBudget } from "@/lib/server/budgets";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { getFinanceDatabase } from "@/lib/db";
import { DEMO_REFERENCE_DATE } from "@/lib/demo/constants";
import { accountIds, categoryIds } from "@/lib/demo/fixture";
import { getCategorySpendingReport, getMonthlyDashboard } from "@/lib/server/dashboard";
import { getCreditCardOverview } from "@/lib/server/credit-card";
import { getCreditCardShowcase } from "@/lib/server/credit-card/showcase";
import { getGoalsDashboard } from "@/lib/server/goals";
import {
  getInvestmentContributionHistory,
  getInvestmentProjection,
} from "@/lib/server/investments";
import { getInvestmentPortfolioDashboard } from "@/lib/server/investment-portfolio";
import { getProjectedBalance, parseProjectedBalanceSearchParams } from "@/lib/server/projected-balance";
import { getPredictability } from "@/lib/server/predictability";
import { listRecurringTemplates } from "@/lib/server/recurring";
import { createTransaction, listTransactions } from "@/lib/server/transactions";
import { listAccounts } from "@/lib/server/accounts";
import { listCategories } from "@/lib/server/categories";
import { listTransfers } from "@/lib/server/transfers";
import { getFinanceDefaultMonth } from "@/lib/server/runtime";
import { addMonthsToMonth } from "@/lib/utils/finance-month";

const originalDemoMode = process.env.DEMO_MODE;

describe("demo mode", () => {
  beforeAll(() => {
    process.env.DEMO_MODE = "on";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${DEMO_REFERENCE_DATE}T12:00:00Z`));
  });

  afterAll(() => {
    vi.useRealTimers();
    if (originalDemoMode === undefined) {
      delete process.env.DEMO_MODE;
    } else {
      process.env.DEMO_MODE = originalDemoMode;
    }
  });

  it("keeps budget reads and mutations isolated in demo storage", async () => {
    const overview = await getBudgetOverview("2026-07");
    expect(overview.rows.filter((row) => row.limit)).toHaveLength(8);
    const input = { categoryId: categoryIds.leisure, competenceMonth: "2026-07", amountCents: 80000 };
    await saveBudget(input);
    expect((await getBudgetOverview("2026-07")).rows.find((row) => row.categoryId === input.categoryId)?.limit?.amountCents).toBe(80000);
    expect(await copyPreviousBudgets("2026-08")).toBe(1);
    await removeBudget(input);
    await removeBudget({ ...input, competenceMonth: "2026-08" });
  });

  it("loads every finance domain from the in-memory fixture", async () => {
    const [accounts, categories, transactions, transfers, recurring, dashboard, spending, creditCard, investments, history, goals, portfolioDashboard] =
      await Promise.all([
        listAccounts(),
        listCategories(),
        listTransactions({ competenceMonth: "2026-07" }),
        listTransfers({ competenceMonth: "2026-07" }),
        listRecurringTemplates(),
        getMonthlyDashboard("2026-07"),
        getCategorySpendingReport("2026-07"),
        getCreditCardOverview("2026-07"),
        getInvestmentProjection(),
        getInvestmentContributionHistory(),
        getGoalsDashboard(),
        getInvestmentPortfolioDashboard(),
      ]);

    expect(accounts).toHaveLength(7);
    expect(categories.length).toBeGreaterThan(5);
    expect(transactions.length).toBeGreaterThanOrEqual(10);
    expect(transfers).toHaveLength(2);
    expect(recurring).toHaveLength(25);
    expect(dashboard.totals.incomeCents).toBeGreaterThan(0);
    expect(spending.length).toBeGreaterThan(0);
    expect(creditCard.state).toBe("multiple_accounts");
    expect(investments?.currentBalanceCents).toBeGreaterThan(0);
    expect(history.points.length).toBeGreaterThan(0);
    expect(goals.goals.length).toBe(3);
    expect(goals.archivedGoals.length).toBe(1);
    expect(portfolioDashboard.holdings).toHaveLength(3);
    expect(portfolioDashboard.purposes).toHaveLength(2);
    expect(portfolioDashboard.holdings.find((holding) => holding.ticker === "BOVA11")?.allocationCount).toBe(1);
  });

  it("builds the predictability cycle from the demo salary", async () => {
    const result = await getPredictability({ today: "2026-07-16" });
    expect(result.cycle).toMatchObject({ start: "2026-07-05", end: "2026-08-04", anchorDay: 5 });
    expect(result.summary.incomeCents).toBeGreaterThanOrEqual(1500000);
    expect(result.summary.fixedCents).toBeGreaterThan(0);
    expect(result.days).toHaveLength(31);
    expect(result.days.find((day) => day.isToday)?.date).toBe("2026-07-16");
  });

  it("calculates a projected balance and keeps mutations in memory", async () => {
    const request = parseProjectedBalanceSearchParams(
      new URLSearchParams({
        period: "next_30_days",
        startDate: "2026-07-16",
      })
    );
    const projection = await getProjectedBalance(request);
    const before = (await listTransactions({ competenceMonth: "2026-07" })).length;

    await createTransaction({
      accountId: accountIds.checking,
      categoryId: categoryIds.salary,
      type: "income",
      amountCents: 100,
      transactionDate: "2026-07-16",
      competenceMonth: "2026-07",
      description: "Simulação temporária",
    });

    const after = (await listTransactions({ competenceMonth: "2026-07" })).length;

    expect(projection.daily.length).toBe(30);
    expect(after).toBe(before + 1);
    expect((await getFinanceDatabase()).query.accounts).toBeDefined();
  });

  it("shares its database and mutations across module instances", async () => {
    const database = await getFinanceDatabase();
    const before = await listTransactions({ competenceMonth: "2026-07" });
    vi.resetModules();
    const reloaded = await import("@/lib/db");
    const databases = await Promise.all([
      reloaded.getFinanceDatabase(),
      reloaded.getFinanceDatabase(),
    ]);

    expect(databases[0]).not.toBe(database);
    expect(databases[1]).toBe(databases[0]);
    const transactions = await import("@/lib/server/transactions");
    expect(await transactions.listTransactions({ competenceMonth: "2026-07" }))
      .toEqual(before);
  });

  it("rolls the demo into the new Brazilian month with nearby transactions and varied card invoices", async () => {
    const previousDatabase = await getFinanceDatabase();
    vi.setSystemTime(new Date("2027-01-01T02:59:59Z"));
    expect(getFinanceDefaultMonth()).toBe("2026-12");
    const decemberDatabase = await getFinanceDatabase();
    expect(decemberDatabase).not.toBe(previousDatabase);

    vi.setSystemTime(new Date("2027-01-01T03:00:00Z"));
    const month = getFinanceDefaultMonth();
    expect(month).toBe("2027-01");
    expect(await getFinanceDatabase()).not.toBe(decemberDatabase);

    for (const offset of [-3, -2, -1, 0, 1, 2, 3]) {
      const competenceMonth = addMonthsToMonth(month, offset);
      const entries = await listTransactions({ competenceMonth });
      expect(entries.some((row) => row.type === "income")).toBe(true);
      expect(entries.some((row) => row.type === "expense")).toBe(true);
      if (offset > 0) expect(entries.every((row) => row.status === "pending")).toBe(true);
    }

    for (const firstMonth of [month, addMonthsToMonth(month, 1)]) {
      const cards = await getCreditCardShowcase(firstMonth);
      expect(cards).toHaveLength(3);
      for (const card of cards) {
        expect(card.invoices.map((invoice) => invoice.month)).toEqual([0, 1, 2].map((offset) => addMonthsToMonth(firstMonth, offset)));
        const totals = card.invoices.map((invoice) => invoice.totalCents);
        expect(totals.every((total) => total > 0)).toBe(true);
        expect(new Set(totals).size).toBe(3);
      }
    }
  });
});
