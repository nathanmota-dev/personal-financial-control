import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildForecastParts, describeVariableEstimate } from "@/lib/dashboard-forecast";
import { estimateVariableSpending } from "@/lib/dashboard-variable-estimate";
import { pluggyItems, pluggySyncRuns } from "@/lib/db/schema";
import type { DashboardMonth } from "@/lib/interfaces/dashboard";
import type { OpenBalanceForecast } from "@/lib/interfaces/balance-forecast";
import { getDashboardForecast } from "@/lib/server/dashboard-forecast";
import { readBankDataStatus } from "@/lib/server/bank-data-status";
import { formatReadingDate } from "@/lib/utils/bank-reading";
import { linkBankAccount } from "@/tests/helpers/bank-link";
import { createTestDatabase } from "@/tests/helpers/database";
import { seedForecast } from "@/tests/helpers/forecast";

const month = (competenceMonth: string, variableExpenseCents: number, uncategorizedExpenseCents = 0, hasMovements = true): DashboardMonth => ({
  competenceMonth, hasMovements,
  totals: { incomeCents: 0, fixedExpenseCents: 0, variableExpenseCents, uncategorizedExpenseCents, investmentContributionCents: 0, investmentWithdrawalCents: 0, netInvestmentFlowCents: 0, netResultCents: 0 },
});

describe("variable spending estimate", () => {
  it("averages the last three closed months and takes off what was already spent", () => {
    const evolution = [month("2026-03", 9_999), month("2026-04", 300), month("2026-05", 500, 100), month("2026-06", 600), month("2026-07", 200)];
    expect(estimateVariableSpending(evolution, "2026-07-16")).toEqual({ monthlyAverageCents: 500, monthCount: 3, spentCents: 200, remainingCents: 300 });
  });
  it("never goes negative and says when there is no history", () => {
    expect(estimateVariableSpending([month("2026-06", 100), month("2026-07", 900)], "2026-07-16").remainingCents).toBe(0);
    expect(estimateVariableSpending([month("2026-06", -500), month("2026-07", 0)], "2026-07-16").monthlyAverageCents).toBe(0);
    expect(estimateVariableSpending([month("2026-06", 100, 0, false), month("2026-07", 900)], "2026-07-16").monthlyAverageCents).toBeNull();
    expect(estimateVariableSpending([], "2026-07-16")).toMatchObject({ monthlyAverageCents: null, spentCents: 0 });
  });
  it("uses only closed months for a future one", () => {
    expect(estimateVariableSpending([month("2026-06", 400), month("2026-07", 10), month("2026-08", 0, 0, false)], "2026-07-16")).toMatchObject({ monthlyAverageCents: 400, monthCount: 1 });
  });
});

describe("variable estimate in words", () => {
  const text = (monthlyAverageCents: number | null, spentCents: number, isCurrent = true) => describeVariableEstimate({ monthlyAverageCents, monthCount: 1, spentCents, remainingCents: Math.max(0, (monthlyAverageCents ?? 0) - spentCents) }, isCurrent, String);
  it("does not announce a zero estimate once the average was passed", () => {
    expect(text(500, 200)).toMatchObject({ isSeparate: true, text: expect.stringContaining("cerca de 300 ") });
    expect(text(500, 900)).toMatchObject({ isSeparate: false, text: expect.stringContaining("já passaram da média dos últimos meses (500)") });
    expect(text(500, 900, false).text).toContain("500 por mês");
    expect(text(null, 900).text).toContain("Sem meses anteriores");
  });
});

describe("parts of the forecast", () => {
  const forecast = { currentCents: 1, incomeCents: 2, billsCents: 3, invoicesCents: 4, otherCents: 0 } as OpenBalanceForecast;
  it("shows the other scheduled entries only when there are some, with their sign", () => {
    expect(buildForecastParts(forecast).map((part) => part.key)).toEqual(["current", "income", "bills", "invoices"]);
    expect(buildForecastParts({ ...forecast, otherCents: -5 }).at(-1)).toMatchObject({ key: "other", amountCents: 5, sign: "−" });
    expect(buildForecastParts({ ...forecast, otherCents: 5 }).at(-1)).toMatchObject({ sign: "+" });
  });
});

describe("bank data status", () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-07-16T15:00:00Z"), toFake: ["Date"] });
    database = await createTestDatabase();
  });
  afterEach(async () => { vi.useRealTimers(); await database.cleanup(); });
  const run = (status: "success" | "failed" | "partial", attention: number, startedAt: string) => database.db.insert(pluggySyncRuns).values({
    status, startedAt: new Date(startedAt), finishedAt: new Date(startedAt),
    summary: JSON.stringify({ items: { total: 1 }, accounts: { total: 1 }, counts: {}, failures: [], attention: Array.from({ length: attention }, () => ({ reason: "unmatched_transfer", date: "2026-07-10", description: "Pix", amountCents: 1, accountLabel: "Conta" })) }),
  });

  it("is absent without a linked bank", async () => {
    const { checking } = await seedForecast(database.db);
    expect(await readBankDataStatus("2026-07-16", database.db)).toBeNull();
    await linkBankAccount(database.db, checking, undefined, { isEnabled: false });
    expect(await readBankDataStatus("2026-07-16", database.db)).toBeNull();
  });

  it("takes the oldest bank, warns when it is old and counts the items of the last finished run", async () => {
    const { checking, savings } = await seedForecast(database.db);
    await linkBankAccount(database.db, checking, { balanceCents: 1, collectedAt: "2026-07-16T10:00:00Z" });
    await linkBankAccount(database.db, savings, { balanceCents: 1, collectedAt: "2026-07-15T10:00:00Z" });
    await run("partial", 3, "2026-07-15T11:00:00Z");
    await run("failed", 0, "2026-07-16T11:00:00Z");
    expect(await readBankDataStatus("2026-07-16", database.db)).toEqual({ collectedAt: "2026-07-15T10:00:00.000Z", isStale: false, attentionCount: 3, isAttentionCapped: false });
    expect(await readBankDataStatus("2026-07-17", database.db)).toMatchObject({ isStale: true });
    await database.db.update(pluggyItems).set({ collectedAt: null });
    expect(await readBankDataStatus("2026-07-16", database.db)).toMatchObject({ collectedAt: null, isStale: true });
  });

  it("answers the dashboard with the forecast, the warnings and the bank data together", async () => {
    await seedForecast(database.db);
    expect(await getDashboardForecast("2026-07", database.db)).toMatchObject({ forecast: { state: "open", currentCents: 100_000 }, overdue: { bills: [], invoices: [] }, bankStatus: null });
  });

  it("writes the date of a reading in Brazil's time", () => {
    expect(formatReadingDate("2026-07-16T02:30:00Z")).toBe("15/07/2026, 23:30");
  });
});
