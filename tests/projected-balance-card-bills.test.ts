import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { transactions } from "@/lib/db/schema";
import type { ProjectedBalanceRequest } from "@/lib/interfaces/projected-balance-server";
import { createAccount } from "@/lib/server/accounts";
import { createCategory } from "@/lib/server/categories";
import { createCreditCardCharge } from "@/lib/server/credit-card";
import { createCreditCardBillPayment, upsertCreditCardBill } from "@/lib/server/credit-card-bills";
import { getPredictability } from "@/lib/server/predictability";
import { getProjectedBalance } from "@/lib/server/projected-balance";
import { createRecurringTemplate } from "@/lib/server/recurring";
import { createTestDatabase } from "@/tests/helpers/database";
import {
  buildProjectedBalanceRequest,
  createProjectionAccount,
  createProjectionCreditAccount,
} from "@/tests/helpers/projected-balance";

const INVOICE_CENTS = 100_000;
const INITIAL_CENTS = 500_000;

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let checkingId: string;
let cardId: string;
let marketId: string;
let paymentCount = 0;
const db = () => database.db;

beforeEach(async () => {
  database = await createTestDatabase();
  checkingId = (await createProjectionAccount(db(), { initialBalanceCents: INITIAL_CENTS })).id;
  cardId = (await createProjectionCreditAccount(db())).id;
  marketId = (await createCategory({ name: "Mercado", group: "variable_expense" }, db())).id;
});
afterEach(async () => { await database.cleanup(); });

// Closing day 4 and due day 10: a purchase on the 2nd falls in the invoice of the same month.
function purchase(totalAmountCents = INVOICE_CENTS, overrides = {}) {
  return createCreditCardCharge(
    { accountId: cardId, categoryId: marketId, description: "Compra", purchaseDate: "2026-07-02", totalAmountCents, installmentCount: 1, ...overrides },
    db()
  );
}

function bill(overrides: Partial<Parameters<typeof upsertCreditCardBill>[0]> = {}) {
  return upsertCreditCardBill(
    { accountId: cardId, invoiceMonth: "2026-07", dueDate: "2026-07-10", statementTotalCents: INVOICE_CENTS, currentChargesTotalCents: INVOICE_CENTS, ...overrides },
    db()
  );
}

function pay(amountCents: number, paymentDate: string, overrides: Partial<Parameters<typeof createCreditCardBillPayment>[0]> = {}) {
  paymentCount += 1;
  return createCreditCardBillPayment(
    { accountId: cardId, invoiceMonth: "2026-07", paymentAccountId: checkingId, amountCents, paymentDate, idempotencyKey: `payment-${paymentCount}`, ...overrides },
    db()
  );
}

function setStatus(transactionId: string, status: "pending" | "cancelled") {
  return db().update(transactions).set({ status }).where(eq(transactions.id, transactionId));
}

async function project(overrides: Partial<ProjectedBalanceRequest> = {}) {
  const { summary, daily } = await getProjectedBalance(buildProjectedBalanceRequest({ startDate: "2026-07-05", ...overrides }), db());
  const invoices = daily.flatMap((day) => day.events).filter((event) => event.source === "credit_card");
  return { initial: summary.initialBalanceCents, final: summary.finalProjectedBalanceCents, invoices: invoices.map((event) => [event.date, event.amountCents]) };
}

describe("projected balance of a stored card bill", () => {
  it("does not subtract again a bill paid before its due date", async () => {
    await purchase();
    await bill();
    expect(await project()).toEqual({ initial: 500_000, final: 400_000, invoices: [["2026-07-10", INVOICE_CENTS]] });

    await pay(INVOICE_CENTS, "2026-07-04");

    expect(await project()).toEqual({ initial: 400_000, final: 400_000, invoices: [] });
  });

  it.each([
    ["on the start date", "2026-07-05"],
    ["later in the period", "2026-07-08"],
    ["after the due date", "2026-07-15"],
  ])("counts a payment made %s once, posted or pending", async (_, paymentDate) => {
    await purchase();
    await bill();
    const payment = await pay(INVOICE_CENTS, paymentDate);
    expect(await project()).toEqual({ initial: 500_000, final: 400_000, invoices: [] });

    await setStatus(payment.transactionId, "pending");
    expect(await project()).toEqual({ initial: 500_000, final: 400_000, invoices: [] });
  });

  it("keeps the bill owed when its payment never leaves the account", async () => {
    await purchase();
    await bill();
    const payment = await pay(INVOICE_CENTS, "2026-07-04");
    const owed = { initial: 500_000, final: 400_000, invoices: [["2026-07-10", INVOICE_CENTS]] };

    await setStatus(payment.transactionId, "cancelled");
    expect(await project()).toEqual(owed);
    // A pending payment dated before the period is in neither the initial balance nor the events.
    await setStatus(payment.transactionId, "pending");
    expect(await project()).toEqual(owed);
  });

  it("subtracts only what a partial payment left unpaid", async () => {
    await purchase();
    await bill();
    const partial = await pay(30_000, "2026-07-04");
    expect(await project()).toEqual({ initial: 470_000, final: 400_000, invoices: [["2026-07-10", 70_000]] });

    await pay(20_000, "2026-07-07");
    expect(await project()).toEqual({ initial: 470_000, final: 400_000, invoices: [["2026-07-10", 50_000]] });

    await setStatus(partial.transactionId, "cancelled");
    expect(await project()).toEqual({ initial: 500_000, final: 400_000, invoices: [["2026-07-10", 80_000]] });
  });

  it("uses the statement total, which is already net of payments made before closing", async () => {
    await purchase();
    await bill({ statementTotalCents: 60_000, preStatementPaymentsCents: 40_000 });
    await pay(40_000, "2026-07-03", { kind: "pre_statement" });

    expect(await project()).toEqual({ initial: 460_000, final: 400_000, invoices: [["2026-07-10", 60_000]] });
  });

  it("projects a bill that has no imported purchase", async () => {
    await bill({ statementTotalCents: 45_000, currentChargesTotalCents: 0, priorBalanceCents: 45_000 });
    expect((await project()).invoices).toEqual([["2026-07-10", 45_000]]);
  });
});

describe("due date of a stored card bill", () => {
  it("uses the due date of the bill instead of the due day of the card", async () => {
    await purchase();
    await bill({ dueDate: "2026-07-13" });
    expect((await project()).invoices).toEqual([["2026-07-13", INVOICE_CENTS]]);
    expect((await project({ endDate: "2026-07-12" })).invoices).toEqual([]);
    expect((await project({ endDate: "2026-07-13" })).invoices).toEqual([["2026-07-13", INVOICE_CENTS]]);
    expect((await project({ startDate: "2026-07-13" })).invoices).toEqual([["2026-07-13", INVOICE_CENTS]]);
    expect((await project({ startDate: "2026-07-14" })).invoices).toEqual([]);
  });

  it("follows a due date that falls in another month", async () => {
    await purchase();
    await bill({ dueDate: "2026-08-03" });
    expect((await project()).invoices).toEqual([]);
    expect((await project({ startDate: "2026-08-01", endDate: "2026-08-31" })).invoices).toEqual([["2026-08-03", INVOICE_CENTS]]);
    expect((await project({ endDate: "2026-08-31" })).invoices).toEqual([["2026-08-03", INVOICE_CENTS]]);
  });
});

describe("card invoice estimate", () => {
  it("still estimates the months without a bill from the purchases", async () => {
    await purchase(300_000, { installmentCount: 3 });
    await bill();
    await pay(INVOICE_CENTS, "2026-07-04");

    expect((await project({ endDate: "2026-09-30" })).invoices).toEqual([["2026-08-10", 100_000], ["2026-09-10", 100_000]]);
  });

  it("does not project a card credit as money entering the account", async () => {
    await purchase(-20_000, { kind: "adjustment" });
    expect(await project()).toEqual({ initial: 500_000, final: 500_000, invoices: [] });
  });
});

describe("card bills across cards and accounts", () => {
  it("skips only the paid card and respects the account filters", async () => {
    const other = await createAccount({ name: "Outro", type: "credit", initialBalanceCents: 0, creditClosingDay: 4, creditDueDay: 20 }, db());
    const savings = await createProjectionAccount(db(), { name: "Reserva", type: "savings", initialBalanceCents: 200_000 });
    await purchase();
    await purchase(25_000, { accountId: other.id });
    await bill();
    await pay(INVOICE_CENTS, "2026-07-08", { paymentAccountId: savings.id });

    expect(await project({ includeSavings: true })).toEqual({ initial: 700_000, final: 575_000, invoices: [["2026-07-20", 25_000]] });
    expect(await project({ accountIds: [checkingId] })).toEqual({ initial: 500_000, final: 500_000, invoices: [] });
    expect(await project({ accountIds: [checkingId], creditAccountIds: [cardId] })).toEqual({ initial: 500_000, final: 500_000, invoices: [] });
    expect(await project({ accountIds: [savings.id], creditAccountIds: [other.id] })).toEqual({ initial: 200_000, final: 75_000, invoices: [["2026-07-20", 25_000]] });
    expect(await project({ includeSavings: true, includeCreditCard: false })).toEqual({ initial: 700_000, final: 600_000, invoices: [] });
  });
});

describe("predictability of a stored card bill", () => {
  const budget = async (month = "2026-07") => {
    const { summary, budgetItems } = await getPredictability({ today: "2026-07-15", month }, db());
    return { card: summary.creditCardCents, budget: summary.budgetCents, spent: summary.spentCents, dates: budgetItems.filter((item) => item.kind === "credit_card").map((item) => item.date) };
  };

  beforeEach(async () => {
    const salary = await createCategory({ name: "Salário", group: "income" }, db());
    await createRecurringTemplate({ accountId: checkingId, categoryId: salary.id, type: "income", amountCents: 310_000, dayOfMonth: 1, startMonth: "2026-07", description: "Salário" }, db());
    await purchase();
  });

  it("keeps the budget of the cycle unchanged when the bill is paid", async () => {
    const expected = { card: INVOICE_CENTS, budget: 210_000, spent: 0, dates: ["2026-07-10"] };
    await bill();
    expect(await budget()).toEqual(expected);
    await pay(30_000, "2026-07-04");
    expect(await budget()).toEqual(expected);
    await pay(70_000, "2026-07-06");
    expect(await budget()).toEqual(expected);
  });

  it("counts what was paid before closing, which no longer is in the statement total", async () => {
    await bill({ statementTotalCents: 60_000, preStatementPaymentsCents: 40_000 });
    await pay(40_000, "2026-07-03", { kind: "pre_statement" });
    expect(await budget()).toMatchObject({ card: INVOICE_CENTS, budget: 210_000, spent: 0 });
  });

  it("puts the bill in the cycle of its own due date", async () => {
    await bill({ dueDate: "2026-08-03" });
    expect(await budget()).toMatchObject({ card: 0, dates: [] });
    expect(await budget("2026-08")).toMatchObject({ card: INVOICE_CENTS, dates: ["2026-08-03"] });
  });
});
