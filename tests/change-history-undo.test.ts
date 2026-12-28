import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";
import { runWithChangeOrigin } from "@/lib/db/change-origin";
import { recurringOccurrenceLinks, recurringTemplates } from "@/lib/db/schema";
import { archiveAccount, createAccount } from "@/lib/server/accounts";
import { archiveCategory, createCategory } from "@/lib/server/categories";
import { listChangeHistory } from "@/lib/server/change-history/list";
import { undoChange } from "@/lib/server/change-history/undo";
import { createCreditCardBillPayment } from "@/lib/server/credit-card-bills";
import { configureInvestmentPortfolio } from "@/lib/server/investments";
import { createCreditCardCharge } from "@/lib/server/credit-card";
import { createRecurringTemplate } from "@/lib/server/recurring";
import { createTransaction, deleteTransaction, updateTransaction } from "@/lib/server/transactions";
import { createTransfer, deleteTransfer, updateTransfer } from "@/lib/server/transfers";
import { createTestDatabase } from "@/tests/helpers/database";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checking: string;
let savings: string;
let food: string;
let rent: string;

const db = () => database.db;
const changes = async (recordId?: string) => (await listChangeHistory({ page: 1, recordId }, db())).changes;
const latest = async () => (await changes())[0];
const undoLatest = async () => undoChange((await latest()).id, db());
const rows = () => db().query.transactions.findMany();
const expense = (overrides: Record<string, unknown> = {}) => createTransaction({
  accountId: checking, categoryId: food, type: "expense", amountCents: 1000, transactionDate: "2026-07-10", competenceMonth: "2026-07", description: "Mercado", ...overrides,
}, db());
const transfer = () => createTransfer({ fromAccountId: checking, toAccountId: savings, amountCents: 500, transferDate: "2026-07-10", competenceMonth: "2026-07", description: "Reserva" }, db());

beforeEach(async () => {
  database = await createTestDatabase();
  checking = (await createAccount({ name: "Corrente", type: "checking", initialBalanceCents: 0 }, db())).id;
  savings = (await createAccount({ name: "Poupança", type: "savings", initialBalanceCents: 0 }, db())).id;
  food = (await createCategory({ name: "Mercado teste", group: "variable_expense" }, db())).id;
  rent = (await createCategory({ name: "Aluguel teste", group: "fixed_expense" }, db())).id;
});

afterEach(async () => {
  db().$client.close();
  await database.cleanup();
});

describe("undoing a transaction change", () => {
  it("restores only what an edit changed, records it and allows undoing it again", async () => {
    const row = await expense({ notes: "Original" });
    await updateTransaction({ id: row.id, amountCents: 2500, categoryId: rent, notes: "" }, db());
    const edit = await latest();
    await runWithChangeOrigin("screen", () => undoChange(edit.id, db()));
    expect(await rows()).toMatchObject([{ id: row.id, amountCents: 1000, categoryId: food, notes: "Original" }]);
    expect(await changes()).toMatchObject([{ action: "update", origin: "screen", isUndo: true, refusal: null }, { id: edit.id, refusal: "undone" }, { action: "create", refusal: null }]);
    await expect(undoChange(edit.id, db())).rejects.toMatchObject({ code: "UNDO_ALREADY_DONE" });
    await undoLatest();
    expect(await rows()).toMatchObject([{ amountCents: 2500, categoryId: rent, notes: "" }]);
  });

  it("brings a deleted entry back with its id, bank fingerprint and recurrence links", async () => {
    const template = await createRecurringTemplate({ accountId: checking, categoryId: food, type: "expense", amountCents: 1000, dayOfMonth: 10, startMonth: "2026-07", description: "Aluguel" }, db());
    const row = await expense({ importFingerprint: "pluggy:bank:1" });
    await db().insert(recurringOccurrenceLinks).values({ recurringTemplateId: template.id, competenceMonth: "2026-07", transactionId: row.id, kind: "manual" });
    const before = await rows();
    await deleteTransaction(row.id, db());
    expect(await db().query.recurringOccurrenceLinks.findMany()).toEqual([]);
    await undoLatest();
    expect(await rows()).toEqual([{ ...before[0], updatedAt: expect.any(Date) }]);
    expect(await db().query.recurringOccurrenceLinks.findMany()).toMatchObject([{ recurringTemplateId: template.id, transactionId: row.id, kind: "manual" }]);
    await undoLatest();
    expect(await rows()).toEqual([]);
  });

  it("removes what was created", async () => {
    await expense();
    await undoLatest();
    expect(await rows()).toEqual([]);
    expect(await latest()).toMatchObject({ action: "delete", isUndo: true });
  });

  it("refuses when the entry changed or disappeared since then", async () => {
    const row = await expense();
    const creation = await latest();
    await updateTransaction({ id: row.id, amountCents: 1 }, db());
    const edit = await latest();
    await updateTransaction({ id: row.id, amountCents: 2 }, db());
    for (const { id } of [creation, edit]) await expect(undoChange(id, db())).rejects.toMatchObject({ code: "UNDO_CHANGED_SINCE" });
    await deleteTransaction(row.id, db());
    await expect(undoChange(edit.id, db())).rejects.toMatchObject({ code: "UNDO_CHANGED_SINCE" });
    await expect(undoChange(crypto.randomUUID(), db())).rejects.toMatchObject({ code: "CHANGE_NOT_FOUND" });
    expect(await changes()).toHaveLength(4);
  });

  it("refuses to restore into an archived account or category", async () => {
    const row = await expense();
    await updateTransaction({ id: row.id, categoryId: rent }, db());
    const edit = await latest();
    await archiveCategory(food, db());
    await expect(undoChange(edit.id, db())).rejects.toMatchObject({ code: "UNDO_CATEGORY_GONE" });
    await deleteTransaction(row.id, db());
    await archiveAccount(checking, db());
    await expect(undoLatest()).rejects.toMatchObject({ code: "UNDO_ACCOUNT_GONE" });
    expect(await rows()).toEqual([]);
  });

  it("refuses when the recurrence is gone or another entry took the place", async () => {
    const template = await createRecurringTemplate({ accountId: checking, categoryId: food, type: "expense", amountCents: 1000, dayOfMonth: 10, startMonth: "2026-07", description: "Aluguel" }, db());
    const generated = await expense({ recurringTemplateId: template.id });
    await deleteTransaction(generated.id, db());
    const deletion = await latest();
    const other = await expense({ recurringTemplateId: template.id });
    await expect(undoChange(deletion.id, db())).rejects.toMatchObject({ code: "UNDO_REPLACED" });
    await deleteTransaction(other.id, db());
    await db().delete(recurringTemplates).where(eq(recurringTemplates.id, template.id));
    await expect(undoChange(deletion.id, db())).rejects.toMatchObject({ code: "UNDO_RECURRENCE_GONE" });
    const imported = await expense({ importFingerprint: "key" });
    await deleteTransaction(imported.id, db());
    const removal = await latest();
    await expense({ importFingerprint: "key" });
    await expect(undoChange(removal.id, db())).rejects.toMatchObject({ code: "UNDO_REPLACED" });
  });

  it("refuses investment movements and card purchases", async () => {
    const investment = (await db().query.categories.findMany()).find((category) => category.name === "Investimentos")!;
    await expense({ type: "investment_contribution", categoryId: investment.id });
    await expect(undoLatest()).rejects.toMatchObject({ code: "UNDO_INVESTMENT" });
    const card = (await createAccount({ name: "Cartão", type: "credit", initialBalanceCents: 0, creditClosingDay: 25, creditDueDay: 5 }, db())).id;
    await createCreditCardCharge({ accountId: card, categoryId: food, description: "Loja", purchaseDate: "2026-07-02", totalAmountCents: 3000, installmentCount: 1, firstInvoiceMonth: "2026-08" }, db());
    expect(await latest()).toMatchObject({ entityType: "credit_card_charge", refusal: "card" });
    await expect(undoLatest()).rejects.toMatchObject({ code: "UNDO_CARD_CHARGE" });
  });

  it("refuses entries that pay a card bill or were paid with investments", async () => {
    const card = (await createAccount({ name: "Cartão", type: "credit", initialBalanceCents: 0, creditClosingDay: 25, creditDueDay: 5 }, db())).id;
    await createCreditCardBillPayment({ accountId: card, invoiceMonth: "2026-07", paymentAccountId: checking, amountCents: 1000, paymentDate: "2026-07-05", kind: "unlinked", idempotencyKey: "k" }, db());
    expect(await latest()).toMatchObject({ refusal: "linked" });
    await expect(undoLatest()).rejects.toMatchObject({ code: "UNDO_LINKED" });

    await configureInvestmentPortfolio({ checkpointBalanceCents: 80000, expectedMonthlyRateBps: 0, checkpointDate: "2026-07-31" }, db());
    const funded = await expense({ fundingSource: "investments" });
    expect((await changes(funded.id))[0]).toMatchObject({ refusal: "linked" });
    await deleteTransaction(funded.id, db());
    expect((await changes(funded.id))[0]).toMatchObject({ action: "delete", refusal: "linked" });
    await expect(undoChange((await changes(funded.id))[0].id, db())).rejects.toMatchObject({ code: "UNDO_LINKED" });
    expect((await rows()).filter((row) => row.type === "investment_withdrawal" || row.id === funded.id)).toEqual([]);
  });

  it("changes nothing when the undo cannot be recorded", async () => {
    await expense();
    await db().$client.execute("CREATE TRIGGER fail_history BEFORE INSERT ON change_history BEGIN SELECT RAISE(ABORT, 'history failed'); END");
    await expect(undoLatest()).rejects.toThrow();
    expect(await rows()).toHaveLength(1);
  });
});

describe("undoing a transfer change", () => {
  it("restores an edit and a deletion", async () => {
    const row = await transfer();
    await updateTransfer({ id: row.id, amountCents: 900, description: "Outra" }, db());
    await undoLatest();
    expect(await db().query.transfers.findMany()).toMatchObject([{ id: row.id, amountCents: 500, description: "Reserva" }]);
    await deleteTransfer(row.id, db());
    await undoLatest();
    expect(await db().query.transfers.findMany()).toMatchObject([{ id: row.id, amountCents: 500 }]);
    await undoLatest();
    await archiveAccount(savings, db());
    await expect(undoLatest()).rejects.toMatchObject({ code: "UNDO_ACCOUNT_GONE" });
    expect(await db().query.transfers.findMany()).toEqual([]);
  });

  it("removes a created transfer", async () => {
    await transfer();
    await undoLatest();
    expect(await db().query.transfers.findMany()).toEqual([]);
  });
});

describe("reading the history", () => {
  it("shows names and labels, newest first, and only the fields that changed", async () => {
    const row = await expense();
    await updateTransaction({ id: row.id, categoryId: rent, status: "pending" }, db());
    const [edit, creation] = await changes();
    expect(edit.fields).toEqual([
      { field: "status", label: "Status", kind: "choice", previous: "Lançado", next: "Pendente", isEdit: true },
      { field: "categoryId", label: "Categoria", kind: "text", previous: "Mercado teste", next: "Aluguel teste", isEdit: true },
    ]);
    expect(creation).toMatchObject({ description: "Mercado", action: "create", origin: "system" });
    expect(creation.fields.map((field) => field.field)).not.toContain("notes");
    expect(creation.fields).toContainEqual({ field: "amountCents", label: "Valor", kind: "money", previous: null, next: 1000, isEdit: false });
  });

  it("filters by record, kind and origin, and stays inside the existing pages", async () => {
    const row = await expense();
    await runWithChangeOrigin("mcp", () => expense({ description: "Outro" }));
    await transfer();
    expect(await changes(row.id)).toHaveLength(1);
    expect((await listChangeHistory({ page: 1, entityType: "transfer" }, db())).changes).toMatchObject([{ description: "Reserva" }]);
    expect((await listChangeHistory({ page: 1, origin: "mcp" }, db())).changes).toMatchObject([{ description: "Outro" }]);
    for (let index = 0; index < 30; index++) await expense();
    expect(await listChangeHistory({ page: 1 }, db())).toMatchObject({ total: 33, pageCount: 2 });
    const last = await listChangeHistory({ page: 99 }, db());
    expect(last.page).toBe(2);
    expect(last.changes).toHaveLength(3);
  });
});
