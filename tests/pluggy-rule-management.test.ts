import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { defaultCategoryScope, isPersonTransfer } from "@/lib/category-scope";
import { pluggyCategoryRules } from "@/lib/db/schema";
import { createAccount } from "@/lib/server/accounts";
import { archiveCategory, createCategory } from "@/lib/server/categories";
import { assertContainsText } from "@/lib/server/pluggy/category-rule-matching";
import { deleteCategoryRule, listCategoryRules, updateCategoryRule } from "@/lib/server/pluggy/category-rule-management";
import { loadCategoryRuleIndex, resolveRuleCategory, upsertCategoryRule } from "@/lib/server/pluggy/category-rules";
import { createTransaction, deleteTransaction, updateTransactionsCategory } from "@/lib/server/transactions";
import { createTestDatabase } from "@/tests/helpers/database";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let food: string;
let rent: string;
let salary: string;

const db = () => database.db;
const bank = (id: string | null, description: string, overrides: Record<string, unknown> = {}) => createTransaction({
  accountId: checking, type: "expense", amountCents: 1000, transactionDate: "2026-03-10", competenceMonth: "2026-03", description, ...(id ? { importFingerprint: `pluggy:bank:${id}` } : {}), ...overrides,
}, db());
const categoryOf = async (id: string) => (await db().query.transactions.findFirst({ where: (table, { eq }) => eq(table.id, id) }))?.categoryId;
const rule = async (normalizedDescription: string, categoryId = food, direction: "income" | "expense" = "expense") => {
  const id = await upsertCategoryRule(db(), { normalizedDescription, direction, categoryId });
  return { id, contains: (text = normalizedDescription) => updateCategoryRule({ id, text, matchType: "contains", categoryId }, db()) };
};
const resolve = async (description: string, direction: "income" | "expense" = "expense") => resolveRuleCategory(await loadCategoryRuleIndex(db()), description, direction);

beforeEach(async () => {
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 0 }, db())).id;
  food = (await createCategory({ name: "Mercado teste", group: "variable_expense" }, db())).id;
  rent = (await createCategory({ name: "Aluguel teste", group: "fixed_expense" }, db())).id;
  salary = (await createCategory({ name: "Renda teste", group: "income" }, db())).id;
});

afterEach(async () => {
  db().$client.close();
  await database.cleanup();
});

describe("the preselected scope", () => {
  it.each(["Pix enviado - Maria", "PIX TRANSF JOSE 10/03", "TED 123 LOJA", "Transferência enviada|João", "TRANSF ENTRE CONTAS", "DOC RECEBIDO"])("treats %s as a transfer", (text) => {
    expect(isPersonTransfer(text)).toBe(true);
    expect(defaultCategoryScope(["Mercado", text])).toBe("single");
  });

  it.each(["Mercado Bom", "TEDDY LANCHES", "DOCERIA DA ANA", "PIXEL STORE", "TRANSPORTE URBANO"])("treats %s as a regular entry", (text) => {
    expect(isPersonTransfer(text)).toBe(false);
    expect(defaultCategoryScope([text])).toBe("future");
  });
});

describe("rule precedence", () => {
  it("prefers the exact rule, then the longest contains text", async () => {
    await (await rule("POSTO", rent)).contains();
    await (await rule("POSTO SHELL", food)).contains();
    const other = (await createCategory({ name: "Outra", group: "variable_expense" }, db())).id;
    await rule("POSTO SHELL CENTRO", other);
    expect(await resolve("Posto Shell Centro 10/03")).toBe(other);
    expect(await resolve("Posto Shell Norte")).toBe(food);
    expect(await resolve("Auto Posto Azul")).toBe(rent);
    expect(await resolve("Padaria")).toBeNull();
  });

  it("breaks a tie by the text and keeps directions apart", async () => {
    await (await rule("BBB", rent)).contains();
    await (await rule("AAA", food)).contains();
    await (await rule("CCC", salary, "income")).contains();
    expect(await resolve("AAA BBB")).toBe(food);
    expect(await resolve("LOJA CCC")).toBeNull();
    expect(await resolve("LOJA CCC", "income")).toBe(salary);
  });

  it("falls through a rule whose category can no longer be used", async () => {
    await rule("POSTO SHELL", food);
    await (await rule("POSTO", rent)).contains();
    await archiveCategory(food, db());
    expect(await resolve("Posto Shell")).toBe(rent);
    expect((await listCategoryRules(db())).map(({ normalizedDescription, isUsable }) => [normalizedDescription, isUsable])).toEqual([["POSTO", true], ["POSTO SHELL", false]]);
  });
});

describe("managing rules", () => {
  it("lists learned rules as exact", async () => {
    await rule("MERCADO BOM");
    expect(await listCategoryRules(db())).toMatchObject([{ normalizedDescription: "MERCADO BOM", matchType: "exact", direction: "expense", categoryName: "Mercado teste", categoryGroup: "variable_expense", isUsable: true }]);
  });

  it("applies an edited rule to waiting entries only", async () => {
    const { id } = await rule("POSTO SHELL");
    const [waiting, chosen, manual] = [await bank("1", "Auto Posto Azul"), await bank("2", "Posto Verde", { categoryId: rent }), await bank(null, "Posto Manual")];
    await expect(updateCategoryRule({ id, text: "  pósto ", matchType: "contains", categoryId: food }, db())).resolves.toEqual({ id, applied: 1 });
    expect([await categoryOf(waiting.id), await categoryOf(chosen.id), await categoryOf(manual.id)]).toEqual([food, rent, null]);
    expect(await listCategoryRules(db())).toMatchObject([{ normalizedDescription: "POSTO", matchType: "contains" }]);
    await updateCategoryRule({ id, text: "POSTO", matchType: "exact", categoryId: rent }, db());
    expect(await db().query.pluggyCategoryRules.findMany()).toMatchObject([{ matchType: null, categoryId: rent }]);
  });

  it("does not take the entries of a more specific rule", async () => {
    await rule("POSTO SHELL", rent);
    const { id } = await rule("OUTRA");
    const waiting = await bank("1", "Posto Shell");
    await expect(updateCategoryRule({ id, text: "POSTO", matchType: "contains", categoryId: food }, db())).resolves.toMatchObject({ applied: 0 });
    expect(await categoryOf(waiting.id)).toBeNull();
  });

  it.each([["  ", "invalid"], ["AB", "CATEGORY_RULE_TEXT_TOO_SHORT"], ["- / *", "CATEGORY_RULE_TEXT_TOO_SHORT"], ["PIX", "CATEGORY_RULE_TEXT_TOO_GENERIC"], ["Pix enviado para", "CATEGORY_RULE_TEXT_TOO_GENERIC"]])("refuses the contains text %j", async (text, code) => {
    const { id } = await rule("MERCADO");
    await expect(updateCategoryRule({ id, text, matchType: "contains", categoryId: food }, db())).rejects.toMatchObject(code === "invalid" ? { name: "ZodError" } : { code });
    expect(await listCategoryRules(db())).toMatchObject([{ normalizedDescription: "MERCADO", matchType: "exact" }]);
  });

  it("accepts a name next to the word Pix", () => {
    expect(() => assertContainsText("PIX MARIA")).not.toThrow();
  });

  it("refuses a duplicate, a wrong category and a missing rule", async () => {
    await rule("MERCADO");
    const { id } = await rule("PADARIA");
    await expect(updateCategoryRule({ id, text: "mercado", matchType: "exact", categoryId: food }, db())).rejects.toMatchObject({ code: "CATEGORY_RULE_DUPLICATE" });
    await expect(updateCategoryRule({ id, text: "PADARIA", matchType: "exact", categoryId: salary }, db())).rejects.toMatchObject({ code: "PLUGGY_CATEGORY_RULE_INVALID" });
    // The same text can exist once in each match type.
    await expect(updateCategoryRule({ id, text: "MERCADO", matchType: "contains", categoryId: food }, db())).resolves.toMatchObject({ id });
    const missing = crypto.randomUUID();
    await expect(updateCategoryRule({ id: missing, text: "X", matchType: "exact", categoryId: food }, db())).rejects.toMatchObject({ code: "CATEGORY_RULE_NOT_FOUND" });
    await expect(deleteCategoryRule(missing, db())).rejects.toMatchObject({ code: "CATEGORY_RULE_NOT_FOUND" });
  });

  it("keeps the categories already given when a rule is deleted", async () => {
    const waiting = await bank("1", "Mercado");
    await updateTransactionsCategory({ ids: [waiting.id], categoryId: food, categoryScope: "future" }, db());
    const [{ id }] = await listCategoryRules(db());
    await deleteCategoryRule(id, db());
    expect(await categoryOf(waiting.id)).toBe(food);
    expect(await listCategoryRules(db())).toEqual([]);
  });

  it("lets the database refuse a second rule of the same type and text", async () => {
    await db().insert(pluggyCategoryRules).values({ normalizedDescription: "X", direction: "expense", matchType: "contains", categoryId: food });
    await expect(db().insert(pluggyCategoryRules).values({ normalizedDescription: "X", direction: "expense", matchType: "contains", categoryId: rent })).rejects.toThrow();
    await expect(db().insert(pluggyCategoryRules).values({ normalizedDescription: "X", direction: "expense", categoryId: rent })).resolves.toBeDefined();
  });
});

describe("changing several entries at once", () => {
  it("changes every selected entry and creates no rule by default", async () => {
    const rows = [await bank("1", "Pix Maria"), await bank(null, "Manual"), await bank("2", "Padaria", { categoryId: rent })];
    await expect(updateTransactionsCategory({ ids: [...rows, rows[0]].map((row) => row.id), categoryId: food }, db())).resolves.toEqual({ updated: 3 });
    expect(await Promise.all(rows.map((row) => categoryOf(row.id)))).toEqual([food, food, food]);
    expect(await listCategoryRules(db())).toEqual([]);
  });

  it("keeps one rule per imported description when asked", async () => {
    const rows = [await bank("1", "Mercado 10/03"), await bank("2", "MERCADO"), await bank("3", "Padaria"), await bank(null, "Manual")];
    const waiting = await bank("4", "padaria");
    await updateTransactionsCategory({ ids: rows.map((row) => row.id), categoryId: food, categoryScope: "future" }, db());
    expect((await listCategoryRules(db())).map((item) => item.normalizedDescription)).toEqual(["MERCADO", "PADARIA"]);
    expect(await categoryOf(waiting.id)).toBe(food);
  });

  it("changes nothing when one entry cannot take the category", async () => {
    const [first, income, gone] = [await bank("1", "Mercado"), await bank("2", "Salário", { type: "income" }), await bank("3", "Padaria")];
    await expect(updateTransactionsCategory({ ids: [first.id, income.id], categoryId: food }, db())).rejects.toMatchObject({ code: "BULK_CATEGORY_TYPES" });
    await expect(updateTransactionsCategory({ ids: [first.id], categoryId: salary }, db())).rejects.toMatchObject({ code: "CATEGORY_TYPE_MISMATCH" });
    await deleteTransaction(gone.id, db());
    await expect(updateTransactionsCategory({ ids: [first.id, gone.id], categoryId: food }, db())).rejects.toMatchObject({ code: "TRANSACTION_NOT_FOUND" });
    await expect(updateTransactionsCategory({ ids: [], categoryId: food }, db())).rejects.toMatchObject({ name: "ZodError" });
    await db().$client.execute("CREATE TRIGGER fail_rules BEFORE INSERT ON pluggy_category_rules BEGIN SELECT RAISE(ABORT, 'rule write failed'); END");
    await expect(updateTransactionsCategory({ ids: [first.id], categoryId: food, categoryScope: "future" }, db())).rejects.toThrow();
    expect(await categoryOf(first.id)).toBeNull();
    expect((await db().query.changeHistory.findMany()).filter((row) => row.action === "update")).toEqual([]);
  });
});
