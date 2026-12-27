import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppDb } from "@/lib/db";
import { handleMcpRequest } from "@/lib/mcp/http";
import { createAccount } from "@/lib/server/accounts";
import { createCategory } from "@/lib/server/categories";
import { createCreditCardCharge, updateCreditCardCharge } from "@/lib/server/credit-card";
import { createCreditCardBillPayment, upsertCreditCardBill } from "@/lib/server/credit-card-bills";
import { creditCardCharges, transactions } from "@/lib/db/schema";
import { importPayloadSchema } from "@/lib/server/financial-json";
import { normalizeCompetenceMonth, normalizeDate } from "@/lib/server/finance";
import { createGoal, updateGoal } from "@/lib/server/goals";
import { convertLegacyInvestmentAsset, createOperationalInvestmentAsset } from "@/lib/server/investment-operations";
import { normalizePortfolioDate } from "@/lib/server/investment-portfolio/validation";
import { mapCardTransaction } from "@/lib/server/pluggy/mappers/card-transaction";
import { parseProjectedBalanceSearchParams } from "@/lib/server/projected-balance";
import { createRecurringTemplate, generateRecurringTransactions } from "@/lib/server/recurring";
import { createTransaction, listTransactions, updateTransaction } from "@/lib/server/transactions";
import { createTransfer } from "@/lib/server/transfers";
import { createTestDatabase } from "@/tests/helpers/database";
import { eq } from "drizzle-orm";

vi.mock("@/lib/auth/mcp-token", () => ({ verifyMcpToken: async () => true }));

const invalidDate = { code: "INVALID_DATE", status: 400, message: "Date must be a valid calendar date." };
const impossibleDates = ["2026-02-31", "2026-02-99", "2026-02-29", "2100-02-29", "2026-04-31", "2026-06-31", "2026-09-31", "2026-11-31", "2026-01-00", "2026-01-32"];

let db: AppDb;
let cleanup: () => Promise<void>;

beforeEach(async () => { ({ db, cleanup } = await createTestDatabase()); });
afterEach(() => cleanup());

async function seed() {
  const checking = await createAccount({ name: "Checking", type: "checking", initialBalanceCents: 0 }, db);
  const savings = await createAccount({ name: "Savings", type: "savings", initialBalanceCents: 0 }, db);
  const card = await createAccount({ name: "Card", type: "credit", initialBalanceCents: 0, creditClosingDay: 10, creditDueDay: 17 }, db);
  const category = await createCategory({ name: "Groceries", group: "variable_expense" }, db);
  const other = await createCategory({ name: "Health", group: "variable_expense" }, db);
  return { checking, savings, card, category, other };
}

function expense(accountId: string, transactionDate: string, competenceMonth = "2026-02") {
  return { accountId, type: "expense" as const, amountCents: 1000, transactionDate, competenceMonth, description: "Market" };
}

function purchase(accountId: string, categoryId: string, purchaseDate: string) {
  return { accountId, categoryId, description: "Shop", purchaseDate, totalAmountCents: 3000, installmentCount: 1 };
}

describe("calendar date rules", () => {
  it.each(["2024-02-29", "2000-02-29", "2026-02-28", "2026-04-30", "2026-01-31", "2026-12-31"])("accepts %s", (date) => {
    expect(normalizeDate(date)).toBe(date);
  });

  it.each(impossibleDates)("rejects the impossible date %s", (date) => {
    expect(() => normalizeDate(date)).toThrow(expect.objectContaining(invalidDate));
  });

  it.each(["2026-00-10", "2026-13-10", " 2026-02-10", "2026-02-10 ", "2026-02-10\n", "2026-2-1", "2026-02-10T00:00:00.000Z", "", "10/02/2026"])("rejects the format of %j", (date) => {
    expect(() => normalizeDate(date)).toThrow(expect.objectContaining({ code: "INVALID_DATE", status: 400, message: "Date must use YYYY-MM-DD format." }));
  });

  it("names the field in projection filters and trims portfolio dates", () => {
    const parse = (query: string) => () => parseProjectedBalanceSearchParams(new URLSearchParams(query));
    expect(parse("startDate=2026-02-31")).toThrow("startDate must be a valid calendar date.");
    expect(parse("startDate=2026-02-01&endDate=2026-13-01&period=custom")).toThrow("endDate must use YYYY-MM-DD format.");
    expect(normalizePortfolioDate(" 2026-02-28 ")).toBe("2026-02-28");
    expect(() => normalizePortfolioDate("2026-02-31")).toThrow(expect.objectContaining(invalidDate));
  });
});

describe("records with impossible dates", () => {
  it("rejects transactions on creation and update", async () => {
    const { checking } = await seed();
    for (const date of impossibleDates) await expect(createTransaction(expense(checking.id, date), db)).rejects.toMatchObject(invalidDate);
    const created = await createTransaction(expense(checking.id, "2026-02-28"), db);
    await expect(updateTransaction({ id: created.id, transactionDate: "2026-02-31" }, db)).rejects.toMatchObject(invalidDate);
    expect((await listTransactions({}, db)).map((row) => row.transactionDate)).toEqual(["2026-02-28"]);
  });

  it("rejects transfers, bills and bill payments", async () => {
    const { checking, savings, card } = await seed();
    await expect(createTransfer({ fromAccountId: checking.id, toAccountId: savings.id, amountCents: 100, transferDate: "2026-04-31", competenceMonth: "2026-04", description: "Move" }, db)).rejects.toMatchObject(invalidDate);
    const bill = { accountId: card.id, invoiceMonth: "2026-02", statementTotalCents: 1000, currentChargesTotalCents: 1000 };
    await expect(upsertCreditCardBill({ ...bill, dueDate: "2026-02-30" }, db)).rejects.toMatchObject(invalidDate);
    await upsertCreditCardBill({ ...bill, dueDate: "2026-02-17" }, db);
    await expect(createCreditCardBillPayment({ accountId: card.id, invoiceMonth: "2026-02", paymentAccountId: checking.id, amountCents: 1000, paymentDate: "2026-02-31", idempotencyKey: "k" }, db)).rejects.toMatchObject(invalidDate);
  });

  it("rejects card purchases, including the months of an installment plan", async () => {
    const { card, category } = await seed();
    await expect(createCreditCardCharge(purchase(card.id, category.id, "2026-02-31"), db)).rejects.toMatchObject(invalidDate);
    const plan = { ...purchase(card.id, category.id, "2026-02-05"), installmentPlan: [{ amountCents: 3000, invoiceMonth: "2026-13" }] };
    await expect(createCreditCardCharge(plan, db)).rejects.toMatchObject({ code: "INVALID_COMPETENCE" });
    const charge = await createCreditCardCharge(purchase(card.id, category.id, "2026-02-28"), db);
    await expect(updateCreditCardCharge({ id: charge.id, purchaseDate: "2026-02-31" }, db)).rejects.toMatchObject(invalidDate);
  });

  it("rejects goal dates and leaves a holding untouched when its conversion date is impossible", async () => {
    const goal = { name: "Trip", targetAmountCents: 1000 };
    await expect(createGoal({ ...goal, targetDate: "2026-02-31" }, db)).rejects.toMatchObject(invalidDate);
    await expect(createGoal({ ...goal, initialAllocationCents: 10, initialAllocationDate: "2026-02-31" }, db)).rejects.toMatchObject(invalidDate);
    const created = await createGoal({ ...goal, targetDate: "2026-02-28" }, db);
    await expect(updateGoal({ id: created.goal.id, targetDate: "2026-04-31" }, db)).rejects.toMatchObject(invalidDate);
    const holding = await createOperationalInvestmentAsset({ name: "Fund", assetClass: "other", instrumentType: "other", valuationMode: "manual_balance" }, db);
    await expect(convertLegacyInvestmentAsset(holding.id, { type: "cdb", initialCostCents: 100, operatedOn: "2026-02-31" }, db)).rejects.toMatchObject(invalidDate);
    expect((await db.query.investmentHoldings.findFirst())?.assetClass).toBe("other");
  });

  it("still edits other fields of a record stored with an impossible date before this check", async () => {
    const { checking, card, category, other } = await seed();
    const transaction = await createTransaction(expense(checking.id, "2026-02-28"), db);
    const charge = await createCreditCardCharge(purchase(card.id, category.id, "2026-02-28"), db);
    await db.update(transactions).set({ transactionDate: "2026-02-31" }).where(eq(transactions.id, transaction.id));
    await db.update(creditCardCharges).set({ purchaseDate: "2026-02-31" }).where(eq(creditCardCharges.id, charge.id));

    expect((await updateTransaction({ id: transaction.id, categoryId: other.id }, db)).categoryId).toBe(other.id);
    expect((await updateCreditCardCharge({ id: charge.id, categoryId: other.id }, db)).categoryId).toBe(other.id);
    expect((await updateTransaction({ id: transaction.id, transactionDate: "2026-02-28" }, db)).transactionDate).toBe("2026-02-28");
  });
});

describe("dates that must keep working", () => {
  it("allows a competence month unrelated to the date, but not an invalid month", async () => {
    const { checking } = await seed();
    await expect(createTransaction(expense(checking.id, "2026-02-10", "2026-07"), db)).resolves.toMatchObject({ competenceMonth: "2026-07" });
    for (const month of ["2026-00", "2026-13", " 2026-02", "2026-02-10"]) {
      await expect(createTransaction(expense(checking.id, "2026-02-10", month), db)).rejects.toMatchObject({ code: "INVALID_COMPETENCE" });
      expect(() => normalizeCompetenceMonth(month)).toThrow("YYYY-MM");
    }
  });

  it("clamps recurring entries on days 29 to 31 to the last day of the month", async () => {
    const { checking, category } = await seed();
    for (const dayOfMonth of [29, 30, 31]) {
      await createRecurringTemplate({ accountId: checking.id, categoryId: category.id, type: "expense", amountCents: 100, dayOfMonth, startMonth: "2026-02", name: `Day ${dayOfMonth}` }, db);
    }
    const datesOf = async (month: string) => (await generateRecurringTransactions(month, db)).map((row) => row.transactionDate).sort();
    expect(await datesOf("2026-02")).toEqual(["2026-02-28", "2026-02-28", "2026-02-28"]);
    expect(await datesOf("2026-04")).toEqual(["2026-04-29", "2026-04-30", "2026-04-30"]);
    expect(await datesOf("2028-02")).toEqual(["2028-02-29", "2028-02-29", "2028-02-29"]);
  });

  it("falls back to the posting date when the bank states an impossible purchase date", () => {
    const row = (purchaseDate: string) => mapCardTransaction({ id: "t1", date: "2026-03-02T15:00:00.000Z", amount: 10, type: "DEBIT", status: "POSTED", description: "Shop", creditCardMetadata: { purchaseDate } });
    expect(row("2026-02-31")).toMatchObject({ date: "2026-03-02", purchaseDate: null });
    expect(row("2026-02-31T00:00:00.000Z")?.purchaseDate).toBeNull();
    expect(row("2026-02-28T00:00:00.000Z")?.purchaseDate).toBe("2026-02-28");
  });

  it("validates the JSON import context before anything is written", () => {
    const parse = (context: Record<string, string>) => () => importPayloadSchema.parse({ context });
    expect(parse({ transactionDate: "2026-02-31" })).toThrow(expect.objectContaining(invalidDate));
    expect(parse({ competenceMonth: "2026-13" })).toThrow(expect.objectContaining({ code: "INVALID_COMPETENCE" }));
    expect(importPayloadSchema.parse({}).context).toMatchObject({ transactionDate: "2026-05-01", competenceMonth: "2026-05" });
  });
});

describe("MCP", () => {
  async function callTool(name: string, args: Record<string, unknown>) {
    const response = await handleMcpRequest(new Request("http://127.0.0.1:3007/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer test" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    }), db);
    expect(response.status).toBe(200);
    return (await response.json()).result;
  }

  it("reports impossible dates as invalid input", async () => {
    const { checking, card, category } = await seed();
    const rejected = { isError: true, structuredContent: { ok: false, code: "INVALID_DATE" } };
    const fields = { ...expense(checking.id, "2026-02-31"), idempotencyKey: "a:b:1" };
    expect(await callTool("create_transaction", fields)).toMatchObject(rejected);
    const created = await callTool("create_transaction", { ...fields, transactionDate: "2026-02-28" });
    expect(await callTool("update_transaction", { id: created.structuredContent.data.id, transactionDate: "2026-02-99" })).toMatchObject(rejected);
    expect(await callTool("create_credit_card_charge", { ...purchase(card.id, category.id, "2026-02-31"), kind: "purchase", idempotencyKey: "a:b:2" })).toMatchObject(rejected);
    const filtered = await callTool("list_transactions", { fromDate: "2026-02-31" });
    expect(filtered).toMatchObject({ isError: true });
    expect(filtered.content[0].text).toContain("Use a valid calendar date.");
    expect((await callTool("list_transactions", { toDate: "2026-02-28" })).structuredContent.data).toHaveLength(1);
  });
});
