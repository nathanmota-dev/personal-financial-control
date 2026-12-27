import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CreditCardTransactionRow } from "@/components/finance/credit-card-transaction-row";
import type { CreditCardEntry } from "@/lib/interfaces/credit-card-view";
import { renderUI } from "../../helpers";

function renderInstallment(amountCents: number, totalAmountCents: number) {
  const entry: CreditCardEntry = {
    id: "installment-3", chargeId: "charge-1", source: "installment", kind: "purchase", amountCents, totalAmountCents, description: "Estorno",
    expenseDate: "2026-08-05", purchaseDate: "2026-08-05", installmentNumber: 3, installmentCount: 3, category: null,
  };
  renderUI(<CreditCardTransactionRow accountId="card-1" categories={[]} month="2026-10" entry={entry} />);
}

describe("credit card transaction row", () => {
  it("marks every part of a refund as an adjustment, even a part of zero", () => {
    renderInstallment(0, -2);
    expect(screen.getByText("3/3")).toBeVisible();
    expect(screen.getByText("Ajuste")).toBeVisible();
  });

  it("does not mark a purchase part of zero as an adjustment", () => {
    renderInstallment(0, 2);
    expect(screen.queryByText("Ajuste")).not.toBeInTheDocument();
  });
});
