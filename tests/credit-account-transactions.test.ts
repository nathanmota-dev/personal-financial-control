import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppDb } from "@/lib/db";
import { accounts, transactions } from "@/lib/db/schema";
import { requireNonCreditAccount } from "@/lib/mcp/tool-support";
import { archiveAccount, createAccount, updateAccount } from "@/lib/server/accounts";
import { createCategory } from "@/lib/server/categories";
import { getCreditCardOverview } from "@/lib/server/credit-card";
import { createRecurringTemplate, generateRecurringTransactions, markRecurringExpensePaid } from "@/lib/server/recurring";
import { createTransaction, deleteTransaction, updateTransaction } from "@/lib/server/transactions";
import { createTestDatabase } from "@/tests/helpers/database";

const mismatch = { code: "ACCOUNT_TYPE_MISMATCH", status: 400 };
let db: AppDb;
let cleanup: () => Promise<void>;
let checking: string;
let card: string;
let category: Record<"income" | "expense" | "investment", string>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-07-16T12:00:00Z"));
  ({ db, cleanup } = await createTestDatabase());
  checking = (await createAccount({ name: "Conta", type: "checking" }, db)).id;
  card = (await createAccount({ name: "Cartão", type: "credit", creditClosingDay: 5, creditDueDay: 12 }, db)).id;
  category = {
    income: (await createCategory({ name: "Renda", group: "income" }, db)).id,
    expense: (await createCategory({ name: "Feira", group: "variable_expense" }, db)).id,
    investment: (await createCategory({ name: "Aportes", group: "investment" }, db)).id,
  };
});

afterEach(async () => {
  vi.useRealTimers();
  await cleanup();
});

function values(accountId: string, overrides: Record<string, unknown> = {}) {
  return { accountId, categoryId: category.expense, type: "expense" as const, amountCents: 1000, transactionDate: "2026-07-02", competenceMonth: "2026-07", description: "Compra", ...overrides };
}

/** A row stored before the rule existed. */
async function legacyRow(overrides: Record<string, unknown> = {}) {
  const [row] = await db.insert(transactions).values({ ...values(card), status: "posted", ...overrides }).returning();
  return row;
}

const stored = (id: string) => db.query.transactions.findFirst({ where: eq(transactions.id, id) });

describe("common transactions on a credit card account", () => {
  it.each([
    ["expense", "expense"],
    ["income", "income"],
    ["investment_contribution", "investment"],
    ["investment_withdrawal", "investment"],
  ] as const)("refuses to create an %s", async (type, group) => {
    await expect(createTransaction(values(card, { type, categoryId: category[group] }), db)).rejects.toMatchObject(mismatch);
    await expect(createTransaction(values(card, { type, categoryId: null }), db)).rejects.toMatchObject(mismatch);
    expect(await db.query.transactions.findMany()).toEqual([]);
  });

  it("refuses an expense funded by investments and a caller that names a recurring rule", async () => {
    const template = await createRecurringTemplate({ accountId: card, categoryId: category.expense, type: "expense", amountCents: 3990, dayOfMonth: 2, startMonth: "2026-07", description: "Streaming" }, db);
    await expect(createTransaction(values(card, { fundingSource: "investments" }), db)).rejects.toMatchObject(mismatch);
    await expect(createTransaction(values(card, { recurringTemplateId: template.id }), db)).rejects.toMatchObject(mismatch);
  });

  it("shares the rule with the MCP tools", async () => {
    await expect(requireNonCreditAccount(card, db)).rejects.toMatchObject(mismatch);
    expect((await requireNonCreditAccount(checking, db)).id).toBe(checking);
  });

  it("refuses to move a transaction to a card and keeps it where it was", async () => {
    const row = await createTransaction(values(checking), db);
    await expect(updateTransaction({ id: row.id, accountId: card }, db)).rejects.toMatchObject(mismatch);
    expect((await stored(row.id))?.accountId).toBe(checking);
  });
});

describe("older transactions stored on a credit card account", () => {
  it("stay on the invoice and accept edits that keep the account", async () => {
    const row = await legacyRow();
    await updateTransaction({ id: row.id, description: "Compra antiga" }, db);
    // The edit dialog sends every field, including the unchanged account.
    await updateTransaction({ id: row.id, ...values(card, { description: "Compra antiga", amountCents: 1500 }) }, db);
    const overview = await getCreditCardOverview("2026-07", db);
    expect(overview).toMatchObject({ invoice: { totalAmountCents: 1500, entries: [{ source: "legacy_transaction", description: "Compra antiga" }] } });
  });

  it("can move to a valid account, but not to another card or back", async () => {
    const row = await legacyRow();
    const otherCard = await createAccount({ name: "Outro cartão", type: "credit", creditClosingDay: 5 }, db);
    await expect(updateTransaction({ id: row.id, accountId: otherCard.id }, db)).rejects.toMatchObject(mismatch);
    expect((await updateTransaction({ id: row.id, accountId: checking }, db)).accountId).toBe(checking);
    await expect(updateTransaction({ id: row.id, accountId: card }, db)).rejects.toMatchObject(mismatch);
  });

  it("can leave an archived card and be deleted from it", async () => {
    const [moved, removed] = [await legacyRow(), await legacyRow()];
    await archiveAccount(card, db);
    await expect(createTransaction(values(card), db)).rejects.toMatchObject({ code: "ACCOUNT_ARCHIVED" });
    expect((await updateTransaction({ id: moved.id, accountId: checking }, db)).accountId).toBe(checking);
    await deleteTransaction(removed.id, db);
    expect(await stored(removed.id)).toBeUndefined();
  });

  it("do not turn into investment movements", async () => {
    const row = await legacyRow();
    await expect(updateTransaction({ id: row.id, type: "investment_withdrawal", categoryId: category.investment }, db)).rejects.toMatchObject({ code: "INVALID_INVESTMENT_ACCOUNT" });
  });
});

describe("recurring rules on a credit card account", () => {
  const rule = (accountId: string, description: string, startMonth = "2026-07") =>
    createRecurringTemplate({ accountId, categoryId: category.expense, type: "expense", amountCents: 3990, dayOfMonth: 2, startMonth, description }, db);

  it("keep reaching the invoice without stopping the other rules of the month", async () => {
    await rule(card, "Streaming");
    await rule(checking, "Aluguel");
    expect((await generateRecurringTransactions("2026-07", db)).map((row) => row.accountId).sort()).toEqual([card, checking].sort());
    expect(await getCreditCardOverview("2026-07", db)).toMatchObject({ invoice: { totalAmountCents: 3990 } });
  });

  it("can be marked as paid before and after the month is generated", async () => {
    const early = await rule(card, "Curso", "2026-08");
    expect(await markRecurringExpensePaid(early.id, "2026-08", db)).toMatchObject({ accountId: card, status: "posted" });
    const pending = await rule(card, "Streaming", "2026-09");
    await generateRecurringTransactions("2026-09", db);
    expect(await markRecurringExpensePaid(pending.id, "2026-09", db)).toMatchObject({ accountId: card, status: "posted" });
  });
});

describe("changing an account to credit card", () => {
  it("is refused while the account has transactions", async () => {
    const row = await createTransaction(values(checking), db);
    await expect(updateAccount({ id: checking, type: "credit" }, db)).rejects.toMatchObject({ code: "ACCOUNT_HAS_TRANSACTIONS", status: 400 });
    expect((await db.query.accounts.findFirst({ where: eq(accounts.id, checking) }))?.type).toBe("checking");
    await deleteTransaction(row.id, db);
    expect((await updateAccount({ id: checking, type: "credit" }, db)).type).toBe("credit");
  });

  it("does not block editing a card that has older transactions", async () => {
    await legacyRow();
    expect(await updateAccount({ id: card, type: "credit", creditDueDay: 20 }, db)).toMatchObject({ creditDueDay: 20 });
  });
});
