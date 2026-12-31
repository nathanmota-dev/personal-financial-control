import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { categories, pluggyCategorySuggestions } from "@/lib/db/schema";
import { PENDING_CATEGORY_NAME } from "@/lib/pending-category";
import { createAccount } from "@/lib/server/accounts";
import { saveBudget } from "@/lib/server/budgets";
import { archiveCategory, createCategory, deleteCategory, getCategoryById, updateCategory } from "@/lib/server/categories";
import { createCreditCardCharge } from "@/lib/server/credit-card";
import { getOrCreatePendingCategory } from "@/lib/server/pending-category";
import { upsertCategoryRule } from "@/lib/server/pluggy/category-rules";
import { createRecurringTemplate } from "@/lib/server/recurring";
import { getReport } from "@/lib/server/reports";
import { createTransaction } from "@/lib/server/transactions";
import { createTestDatabase } from "@/tests/helpers/database";

type Group = typeof categories.$inferSelect["group"];

const MONTH = "2026-05";
let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let card: string;
let food: string;

const db = () => database.db;
const groupOf = async (id: string) => (await getCategoryById(id, db())).group;
const create = async (name: string, group: Group) => (await createCategory({ name, group }, db())).id;
const spend = (categoryId: string, status: "posted" | "cancelled" = "posted") => createTransaction({
  accountId: checking, categoryId, type: "expense", status, amountCents: 1000, transactionDate: `${MONTH}-10`, competenceMonth: MONTH, description: "Compra",
}, db());
const charge = (categoryId: string) => createCreditCardCharge({
  accountId: card, categoryId, description: "Compra", purchaseDate: `${MONTH}-02`, totalAmountCents: 3000, installmentCount: 1, firstInvoiceMonth: MONTH,
}, db());

const usages: Record<string, (categoryId: string) => Promise<unknown>> = {
  transactions: (id) => spend(id),
  "cancelled transactions": (id) => spend(id, "cancelled"),
  "recurring templates": (id) => createRecurringTemplate({ accountId: checking, categoryId: id, type: "expense", amountCents: 1000, dayOfMonth: 5, startMonth: MONTH, endMonth: "2026-12", name: "Assinatura" }, db()),
  "card purchases": (id) => charge(id),
  budgets: (id) => saveBudget({ categoryId: id, competenceMonth: MONTH, amountCents: 5000 }, db()),
  "learned import rules": (id) => upsertCategoryRule(db(), { normalizedDescription: "MERCADO", direction: "expense", categoryId: id }),
};

beforeEach(async () => {
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 0 }, db())).id;
  card = (await createAccount({ name: "Cartão", type: "credit", initialBalanceCents: 0, creditClosingDay: 25, creditDueDay: 5 }, db())).id;
  food = await create("Comida", "variable_expense");
});
afterEach(() => database.cleanup());

describe("changing the group of a category", () => {
  it.each(Object.keys(usages))("blocks another kind and deletion when used only by %s", async (usage) => {
    await usages[usage](food);
    for (const group of ["income", "investment"] as const) {
      await expect(updateCategory({ id: food, group }, db())).rejects.toMatchObject({ code: "CATEGORY_GROUP_IN_USE" });
    }
    await expect(deleteCategory(food, db())).rejects.toMatchObject({ code: "CATEGORY_IN_USE" });
    expect(await groupOf(food)).toBe("variable_expense");
  });

  it("keeps the fixed and variable totals and every other field when a change is refused", async () => {
    await spend(food);
    const before = await getReport({ mode: "monthly", period: MONTH }, db());
    await expect(updateCategory({ id: food, name: "Renda", description: "x", group: "income" }, db())).rejects.toThrow(/já está em uso/);
    expect(await getReport({ mode: "monthly", period: MONTH }, db())).toEqual(before);
    expect(await getCategoryById(food, db())).toMatchObject({ name: "Comida", description: null, group: "variable_expense" });
  });

  it("blocks used income and investment categories in every direction", async () => {
    const salary = await create("Bônus", "income");
    const funds = await create("Fundos", "investment");
    const base = { accountId: checking, status: "posted" as const, amountCents: 1000, transactionDate: `${MONTH}-10`, competenceMonth: MONTH, description: "Movimento" };
    await createTransaction({ ...base, categoryId: salary, type: "income" }, db());
    await createTransaction({ ...base, categoryId: funds, type: "investment_contribution" }, db());
    for (const [id, groups] of [[salary, ["fixed_expense", "variable_expense", "investment"]], [funds, ["fixed_expense", "variable_expense", "income"]]] as const) {
      for (const group of groups) await expect(updateCategory({ id, group }, db())).rejects.toMatchObject({ code: "CATEGORY_GROUP_IN_USE" });
    }
  });

  it("moves a used category between fixed and variable and back", async () => {
    await spend(food);
    expect((await updateCategory({ id: food, group: "fixed_expense" }, db())).group).toBe("fixed_expense");
    expect((await updateCategory({ id: food, group: "variable_expense" }, db())).group).toBe("variable_expense");
  });

  it("keeps other edits working on a used category, with or without the same group", async () => {
    await spend(food);
    expect(await updateCategory({ id: food, name: "Refeições", description: "almoço", group: "variable_expense" }, db())).toMatchObject({ name: "Refeições", description: "almoço" });
    expect((await updateCategory({ id: food, name: "Comidas" }, db())).group).toBe("variable_expense");
    expect((await archiveCategory(food, db())).isArchived).toBe(true);
  });

  it("changes an unused category freely, default ones and those with only an AI suggestion included", async () => {
    await db().insert(pluggyCategorySuggestions).values({ normalizedDescription: "LOJA", direction: "expense", categoryId: food, confidence: 90 });
    const seeded = (await db().query.categories.findMany()).find((category) => category.name === "Transporte")!;
    for (const id of [food, seeded.id]) {
      for (const group of ["income", "investment", "fixed_expense"] as const) expect((await updateCategory({ id, group }, db())).group).toBe(group);
    }
  });

  it("applies the same rule to archived and default categories", async () => {
    const seeded = (await db().query.categories.findMany()).find((category) => category.name === "Transporte")!;
    await spend(seeded.id);
    await spend(food);
    await archiveCategory(food, db());
    for (const id of [food, seeded.id]) await expect(updateCategory({ id, group: "income" }, db())).rejects.toMatchObject({ code: "CATEGORY_GROUP_IN_USE" });
    expect((await updateCategory({ id: food, group: "fixed_expense" }, db())).isArchived).toBe(true);
  });

  it("reports a missing category", async () => {
    await expect(updateCategory({ id: crypto.randomUUID(), group: "income" }, db())).rejects.toMatchObject({ code: "CATEGORY_NOT_FOUND" });
  });
});

describe("the pending category", () => {
  it("cannot leave its group while it holds records", async () => {
    const pending = await getOrCreatePendingCategory(db());
    await charge(pending.id);
    for (const group of ["fixed_expense", "income"] as const) {
      await expect(updateCategory({ id: pending.id, name: PENDING_CATEGORY_NAME, group }, db())).rejects.toMatchObject({ code: "PENDING_CATEGORY_GROUP_LOCKED" });
    }
    expect((await getOrCreatePendingCategory(db())).id).toBe(pending.id);
  });

  it("becomes a regular category once renamed, still bound to expenses", async () => {
    const pending = await getOrCreatePendingCategory(db());
    await charge(pending.id);
    await expect(updateCategory({ id: pending.id, name: "Diversos", group: "income" }, db())).rejects.toMatchObject({ code: "CATEGORY_GROUP_IN_USE" });
    expect(await updateCategory({ id: pending.id, name: "Diversos", group: "fixed_expense" }, db())).toMatchObject({ name: "Diversos", group: "fixed_expense" });
  });

  it("lets a used category take the pending group back", async () => {
    const wrong = await create(PENDING_CATEGORY_NAME, "fixed_expense");
    await spend(wrong);
    expect((await updateCategory({ id: wrong, group: "variable_expense" }, db())).group).toBe("variable_expense");
    expect((await getOrCreatePendingCategory(db())).id).toBe(wrong);
  });
});

it("knows every table that references a category", async () => {
  const { rows } = await db().$client.execute(`SELECT m.name AS name, f.on_delete AS on_delete FROM sqlite_master m, pragma_foreign_key_list(m.name) f WHERE m.type = 'table' AND f."table" = 'categories' ORDER BY m.name`);
  // A new "RESTRICT" table here also needs a check in isCategoryInUse.
  expect(rows.map((row) => `${row.name}:${row.on_delete}`)).toEqual([
    "credit_card_charges:RESTRICT", "monthly_budgets:RESTRICT", "pluggy_category_rules:RESTRICT",
    "pluggy_category_suggestions:CASCADE", "recurring_templates:RESTRICT", "transactions:RESTRICT", "transactions:RESTRICT",
  ]);
});
