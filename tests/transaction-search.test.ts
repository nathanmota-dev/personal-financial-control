import { describe, expect, it } from "vitest";

import { canChangeInBulk, defaultCategoryScope, isPersonTransfer } from "@/lib/category-scope";
import type { TransactionRow, TransferRow } from "@/lib/interfaces/transactions";
import { readTransactionSearch, searchTransactions, searchTransfers } from "@/lib/transaction-search";
import { buildTransactionsFlow, buildTransactionsSpending, matchesTransactionType, sumTransactions } from "@/lib/transactions-summary";

const row = (id: string, values: Partial<TransactionRow> = {}) => ({
  id, type: "expense", status: "posted", amountCents: 1000, description: id, notes: null, category: null, account: { id: "a", name: "Itaú" }, ...values,
}) as TransactionRow;
const food = { id: "food", name: "Alimentação", group: "variable_expense" as const };
const rows = [
  row("Açaí da praça", { amountCents: 4590, category: food }),
  row("Mercado", { amountCents: 4500, notes: "Presente da Ângela" }),
  row("Aluguel", { amountCents: 123456 }),
  row("Pedido 45", { amountCents: 100 }),
  row("Devolução", { type: "income", amountCents: 3000, refundCategory: food, refundCategoryId: "food" }),
];
const find = (search: string) => searchTransactions(rows, search).map((item) => item.id);

describe("transaction search", () => {
  it("ignores case, accents and surrounding spaces in every shown text", () => {
    expect(find("  ACAI ")).toEqual(["Açaí da praça"]);
    expect(find("angela")).toEqual(["Mercado"]);
    expect(find("alimentacao")).toEqual(["Açaí da praça", "Devolução"]);
    expect(find("itau")).toHaveLength(5);
    expect(find(" ")).toHaveLength(5);
    expect(find("nada disso")).toEqual([]);
  });

  it.each([
    ["45,90", ["Açaí da praça"]], ["45,9", ["Açaí da praça"]], ["45.90", ["Açaí da praça"]], ["R$ 45,90", ["Açaí da praça"]], ["-45,90", ["Açaí da praça"]],
    ["45,00", ["Mercado"]], ["45", ["Açaí da praça", "Mercado", "Pedido 45"]], ["1.234,56", ["Aluguel"]], ["1234,56", ["Aluguel"]], ["1.234", ["Aluguel"]],
    ["4", ["Pedido 45"]], ["45,91", []], ["45,900", []], ["12.34,5", []],
  ])("finds the value %s", (search, expected) => expect(find(search)).toEqual(expected));

  it("searches transfers by description, account and value", () => {
    const transfer = { id: "t", description: "Reserva", amountCents: 4590, fromAccount: { id: "a", name: "Itaú" }, toAccount: null } as TransferRow;
    for (const search of ["reserva", "itau", "45,90", ""]) expect(searchTransfers([transfer], search)).toHaveLength(1);
    expect(searchTransfers([transfer], "10")).toEqual([]);
  });

  it("reads the address safely", () => {
    expect(readTransactionSearch(["a", "b"])).toBe("");
    expect(readTransactionSearch(null)).toBe("");
    expect(readTransactionSearch("x".repeat(300))).toHaveLength(100);
  });
});

describe("refunds in the list", () => {
  it("lower the expenses instead of raising the income", () => {
    expect(sumTransactions([...rows, row("x", { status: "cancelled" }), row("i", { type: "income", amountCents: 7 }), row("c", { type: "investment_contribution", amountCents: 5 }), row("w", { type: "investment_withdrawal", amountCents: 3 })]))
      .toEqual({ income: 7, expense: 4590 + 4500 + 123456 + 100 - 3000, investment: 5, withdrawal: 3 });
    expect(buildTransactionsSpending(rows)).toContainEqual({ categoryId: "food", categoryName: "Alimentação", amountCents: 1590 });
    expect(buildTransactionsFlow({ income: 100, expense: -50, investment: 0, withdrawal: 0 }).map((segment) => segment.width)).toEqual([100, 0, 0, 0]);
  });

  it("follow the expenses in the type filter", () => {
    const refund = rows[4];
    expect(["refund", "expense", undefined, "unknown"].every((type) => matchesTransactionType(refund, type))).toBe(true);
    expect(["income", "investment_contribution", "investment_withdrawal"].some((type) => matchesTransactionType(refund, type))).toBe(false);
    expect(matchesTransactionType(rows[0], "refund")).toBe(false);
  });
});

describe("category scope", () => {
  it.each(["PIX ENVIADO JOAO", "Transferência recebida", "TED 001", "Pagamento PIX QR"])("treats %s as a transfer between people", (text) => expect(isPersonTransfer(text)).toBe(true));
  it.each(["Mercado Pixel", "TEDDY LANCHES", "Doceria", "Estorno loja"])("does not treat %s as one", (text) => expect(isPersonTransfer(text)).toBe(false));

  it("starts as a one-time choice when any entry is a transfer", () => {
    expect(defaultCategoryScope(["Mercado", "PIX Maria"])).toBe("single");
    expect(defaultCategoryScope(["Mercado"])).toBe("future");
  });

  it("leaves investments, refunds and automatic withdrawals out of the bulk change", () => {
    expect([row("a"), row("b", { type: "investment_contribution" }), rows[4], row("d", { isGeneratedByFunding: true })].map(canChangeInBulk)).toEqual([true, false, false, false]);
  });
});
