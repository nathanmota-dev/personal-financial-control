import { afterEach, describe, expect, it } from "vitest";

import type { PluggyInvoicedCardRow } from "@/lib/interfaces/pluggy-card-import";
import { createAccount } from "@/lib/server/accounts";
import { createCategory } from "@/lib/server/categories";
import { createCreditCardCharge, getCreditCardCharge, getCreditCardOverview, updateCreditCardCharge } from "@/lib/server/credit-card";
import { splitInstallmentAmounts } from "@/lib/server/credit-card/validation";
import { groupCardPurchases } from "@/lib/server/pluggy/group-card-installments";
import { createTestDatabase } from "@/tests/helpers/database";

const cleanups: Array<() => Promise<void>> = [];
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

async function setup() {
  const { db, cleanup } = await createTestDatabase();
  cleanups.push(cleanup);
  const card = await createAccount({ name: "Card", type: "credit", initialBalanceCents: 0, creditClosingDay: 4, creditDueDay: 10 }, db);
  const category = await createCategory({ name: "Shopping", group: "variable_expense" }, db);
  const create = (totalAmountCents: number, installmentCount: number) =>
    createCreditCardCharge({ accountId: card.id, categoryId: category.id, description: "Refund", purchaseDate: "2026-05-01", totalAmountCents, installmentCount }, db);
  const storedAmounts = async (id: string) => (await getCreditCardCharge(id, db)).installments.map((item) => item.amountCents);
  return { db, create, storedAmounts };
}

describe("splitting a total into installments", () => {
  it.each([
    [10000, 3, [3334, 3333, 3333]],
    [-10000, 3, [-3334, -3333, -3333]],
    [-9999, 3, [-3333, -3333, -3333]],
    [-10001, 3, [-3334, -3334, -3333]],
    [-10000, 1, [-10000]],
    [-1, 1, [-1]],
    [2, 3, [1, 1, 0]],
    [-2, 3, [-1, -1, 0]],
    [0, 2, [0, 0]],
  ])("splits %i cents in %i", (total, count, expected) => {
    // toEqual tells 0 from -0.
    expect(splitInstallmentAmounts(total, count)).toEqual(expected);
  });

  it("adds up to the total and mirrors the opposite sign for every allowed count", () => {
    for (let count = 1; count <= 60; count += 1) {
      for (const total of [1, 59, 60, 61, 10000, 99999, 123456789, Number.MAX_SAFE_INTEGER]) {
        const positive = splitInstallmentAmounts(total, count);
        const negative = splitInstallmentAmounts(-total, count);
        expect(sum(positive)).toBe(total);
        expect(sum(negative)).toBe(-total);
        expect(negative).toEqual(positive.map((amount) => (amount === 0 ? 0 : -amount)));
        expect(positive[0] - positive[count - 1]).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("refunds in installments", () => {
  it("reduces each invoice by its own part", async () => {
    const { db, create } = await setup();
    await create(30000, 3);
    await create(-10000, 3);
    const invoices = await Promise.all(["2026-05", "2026-06", "2026-07", "2026-08"].map((month) => getCreditCardOverview(month, db)));
    expect(invoices.map((invoice) => (invoice.state === "ready" ? invoice.invoice.totalAmountCents : null))).toEqual([6666, 6667, 6667, 0]);
  });

  it("stores parts of zero when the refund has fewer cents than installments", async () => {
    const { create, storedAmounts } = await setup();
    const charge = await create(-2, 3);
    expect(await storedAmounts(charge.id)).toEqual([-1, -1, 0]);
  });

  it("rebuilds the parts when the total, the sign or the count changes", async () => {
    const { db, create, storedAmounts } = await setup();
    const { id } = await create(10000, 3);
    await updateCreditCardCharge({ id, totalAmountCents: -10000 }, db);
    expect(await storedAmounts(id)).toEqual([-3334, -3333, -3333]);
    await updateCreditCardCharge({ id, totalAmountCents: -10001 }, db);
    expect(await storedAmounts(id)).toEqual([-3334, -3334, -3333]);
    await updateCreditCardCharge({ id, installmentCount: 4 }, db);
    expect(await storedAmounts(id)).toEqual([-2501, -2500, -2500, -2500]);
    await updateCreditCardCharge({ id, totalAmountCents: 10001 }, db);
    expect(await storedAmounts(id)).toEqual([2501, 2500, 2500, 2500]);
  });
});

describe("Pluggy installment plans", () => {
  it("matches the total when the observed installments exceed it", () => {
    const row = (installmentNumber: number, amountCents: number): PluggyInvoicedCardRow => ({
      remoteId: `r${installmentNumber}`, kind: "purchase", status: "posted", amountCents, date: "2026-03-20", purchaseDate: "2026-03-20",
      description: "Loja", installmentNumber, totalInstallments: 6, billId: null, invoiceMonth: `2026-0${3 + installmentNumber}`, billed: true,
    });
    const [purchase] = groupCardPurchases([row(1, 6), row(2, 6), row(3, 1)], { accountId: "account-1", closingDay: 5 });
    expect(sum(purchase.installmentPlan!.map((item) => item.amountCents))).toBe(purchase.totalCents);
  });
});
