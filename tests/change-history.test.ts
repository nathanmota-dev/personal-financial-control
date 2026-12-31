import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { runWithChangeOrigin, runWithoutChangeHistory } from "@/lib/db/change-origin";
import { createAccount } from "@/lib/server/accounts";
import { createCategory } from "@/lib/server/categories";
import { createCreditCardCharge, deleteCreditCardCharge, updateCreditCardCharge } from "@/lib/server/credit-card";
import { createTransaction, deleteTransaction, updateTransaction } from "@/lib/server/transactions";
import { createTransfer } from "@/lib/server/transfers";
import { createTestDatabase } from "@/tests/helpers/database";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let savings: string;
let card: string;
let food: string;

const db = () => database.db;
const history = async () => (await db().query.changeHistory.findMany()).map((row) => ({
  ...row,
  previous: row.previousValue ? JSON.parse(row.previousValue) : null,
  next: row.newValue ? JSON.parse(row.newValue) : null,
}));
const expense = (overrides: Record<string, unknown> = {}) => createTransaction({
  accountId: checking, categoryId: food, type: "expense", amountCents: 1000, transactionDate: "2026-07-10", competenceMonth: "2026-07", description: "Mercado", ...overrides,
}, db());

beforeEach(async () => {
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 0 }, db())).id;
  savings = (await createAccount({ name: "Poupança", type: "savings", initialBalanceCents: 0 }, db())).id;
  card = (await createAccount({ name: "Cartão", type: "credit", initialBalanceCents: 0, creditClosingDay: 25, creditDueDay: 5 }, db())).id;
  food = (await createCategory({ name: "Mercado teste", group: "variable_expense" }, db())).id;
});

afterEach(async () => {
  db().$client.close();
  await database.cleanup();
});

describe("recording changes", () => {
  it("keeps the previous and new values, the origin and the time of each change", async () => {
    const row = await runWithChangeOrigin("screen", () => expense());
    await runWithChangeOrigin("mcp", () => updateTransaction({ id: row.id, amountCents: 1500 }, db()));
    await deleteTransaction(row.id, db());
    const entries = await history();
    expect(entries).toMatchObject([
      { entityType: "transaction", entityId: row.id, action: "create", origin: "screen", previous: null, next: { amountCents: 1000, description: "Mercado" } },
      { action: "update", origin: "mcp", previous: { amountCents: 1000 }, next: { amountCents: 1500 } },
      { action: "delete", origin: "system", previous: { amountCents: 1500 }, next: null },
    ]);
    expect(entries[0].createdAt).toBeInstanceOf(Date);
  });

  it("encrypts everything a person typed", async () => {
    await expense({ description: "Segredo", notes: "Particular" });
    const { rows } = await db().$client.execute("SELECT * FROM change_history");
    expect(JSON.stringify(rows)).not.toMatch(/Segredo|Particular|system|"transaction"/);
    expect(rows[0].new_value).toMatch(/^pfc:v2:/);
  });

  it("does not record a save that changed nothing", async () => {
    const row = await expense();
    await updateTransaction({ id: row.id, amountCents: 1000 }, db());
    expect(await history()).toHaveLength(1);
  });

  it("records transfers and card purchases", async () => {
    const transfer = await createTransfer({ fromAccountId: checking, toAccountId: savings, amountCents: 500, transferDate: "2026-07-10", competenceMonth: "2026-07", description: "Reserva" }, db());
    const charge = await createCreditCardCharge({ accountId: card, categoryId: food, description: "Loja", purchaseDate: "2026-07-02", totalAmountCents: 3000, installmentCount: 3, firstInvoiceMonth: "2026-08" }, db());
    await updateCreditCardCharge({ id: charge.id, description: "Loja nova" }, db());
    await deleteCreditCardCharge(charge.id, db());
    expect(await history()).toMatchObject([
      { entityType: "transfer", entityId: transfer.id, action: "create" },
      { entityType: "credit_card_charge", entityId: charge.id, action: "create" },
      { entityType: "credit_card_charge", action: "update", previous: { description: "Loja" }, next: { description: "Loja nova" } },
      { entityType: "credit_card_charge", action: "delete", previous: { description: "Loja nova" } },
    ]);
  });

  it("skips the records a bulk import creates, but not what it changes later", async () => {
    const row = await runWithChangeOrigin("pluggy", () => expense());
    await runWithChangeOrigin("import", () => expense());
    expect(await history()).toEqual([]);
    await runWithChangeOrigin("pluggy", () => updateTransaction({ id: row.id, status: "cancelled" }, db()));
    expect(await history()).toMatchObject([{ action: "update", origin: "pluggy" }]);
  });

  it("records nothing for data that no person entered", async () => {
    await runWithoutChangeHistory(() => expense());
    expect(await history()).toEqual([]);
  });

  it("undoes the change when its history cannot be written", async () => {
    const row = await expense();
    await db().$client.execute("CREATE TRIGGER fail_history BEFORE INSERT ON change_history BEGIN SELECT RAISE(ABORT, 'history failed'); END");
    await expect(expense({ description: "Outro" })).rejects.toThrow();
    await expect(updateTransaction({ id: row.id, amountCents: 1 }, db())).rejects.toThrow();
    await expect(deleteTransaction(row.id, db())).rejects.toThrow();
    expect(await db().query.transactions.findMany()).toMatchObject([{ id: row.id, amountCents: 1000 }]);
  });
});
