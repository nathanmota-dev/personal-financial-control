import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { updateCreditCardChargeAction, updateTransactionAction } from "@/app/actions/finance";
import { CreditCardPurchaseDialog } from "@/components/finance/credit-card-purchase-dialog";
import { TransactionDialog } from "@/components/finance/transaction-dialog";
import fixtures from "../../fixtures/finance.json";
import { chooseOption, renderUI } from "../../helpers";

const accounts = fixtures.accounts.filter((account) => account.type !== "credit") as never;
const categories = fixtures.categories as never;
const idOf = (name: string) => fixtures.categories.find((category) => category.name === name)!.id;
const market = { ...fixtures.transactions.find((item) => item.description === "Mercado do mês")!, importFingerprint: "pluggy:bank:1" };
const salary = { ...fixtures.transactions.find((item) => item.type === "income")!, importFingerprint: "pluggy:bank:2" };

async function edit(transaction: object) {
  const { user } = renderUI(<TransactionDialog accounts={accounts} categories={categories} month="2026-07" transaction={transaction as never} trigger={<button>Editar</button>} />);
  await user.click(screen.getByRole("button", { name: "Editar" }));
  const dialog = within(screen.getByRole("dialog", { name: "Editar lançamento" }));
  const save = async () => {
    await user.click(dialog.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(updateTransactionAction).toHaveBeenCalledOnce());
    return vi.mocked(updateTransactionAction).mock.calls[0][0];
  };
  return { user, dialog, save };
}

describe("category of an entry", () => {
  it("asks for the scope only when the category of a bank entry changes", async () => {
    const { user, dialog, save } = await edit(market);
    expect(dialog.queryByText("Aplicar a categoria a")).toBeNull();
    await chooseOption(user, dialog.getByLabelText("Categoria"), "Lazer");
    expect(dialog.getByRole("radio", { name: "Este e os próximos" })).toBeChecked();
    expect(await save()).toMatchObject({ id: market.id, categoryId: idOf("Lazer"), categoryScope: "future" });
  });

  it("starts a Pix with only this one, and keeps the choice of the user", async () => {
    const { user, dialog, save } = await edit({ ...market, description: "PIX ENVIADO JOANA" });
    await chooseOption(user, dialog.getByLabelText("Categoria"), "Lazer");
    expect(dialog.getByRole("radio", { name: "Só este" })).toBeChecked();
    await user.click(dialog.getByRole("radio", { name: "Este e os próximos" }));
    expect(await save()).toMatchObject({ categoryScope: "future" });
  });

  it("keeps what was typed when the server refuses the change", async () => {
    vi.mocked(updateTransactionAction).mockResolvedValueOnce({ ok: false, error: { code: "VALIDATION", message: "Recusado." } } as never);
    const { user, dialog, save } = await edit(market);
    const description = dialog.getByLabelText("Descrição");
    await user.clear(description);
    await user.type(description, "Texto novo");
    await save();
    expect(await dialog.findByText("Recusado.")).toBeVisible();
    expect(description).toHaveValue("Texto novo");
  });

  it("offers no rule for the category that marks an entry as not classified", async () => {
    const pending = { id: "pending", name: "A classificar", group: "variable_expense", isActive: true };
    const { user } = renderUI(<TransactionDialog accounts={accounts} categories={[...categories as never[], pending as never]} month="2026-07" transaction={market as never} trigger={<button>Editar</button>} />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    await chooseOption(user, screen.getByLabelText("Categoria"), "A classificar");
    expect(screen.queryByText("Aplicar a categoria a")).toBeNull();
  });

  it("does not ask about an entry typed by hand", async () => {
    const { user, dialog, save } = await edit({ ...market, importFingerprint: null });
    await chooseOption(user, dialog.getByLabelText("Categoria"), "Lazer");
    expect(dialog.queryByRole("radio", { name: "Só este" })).toBeNull();
    const input = await save();
    expect(input).not.toHaveProperty("categoryScope");
    expect(input).not.toHaveProperty("refundCategoryId");
  });

  it("marks an income as a refund, keeps its category and can clear the mark", async () => {
    const { user, dialog, save } = await edit(salary);
    await user.click(dialog.getByRole("combobox", { name: "Estorno" }));
    expect(screen.queryByRole("option", { name: "Salário" })).toBeNull();
    await user.click(screen.getByRole("option", { name: "Mercado" }));
    expect(dialog.queryByRole("combobox", { name: "Categoria" })).toBeNull();
    expect(dialog.getByText(/O saldo da conta não muda/)).toBeVisible();
    expect(await save()).toMatchObject({ refundCategoryId: idOf("Mercado"), categoryId: salary.categoryId });
  });

  it("clears the refund mark", async () => {
    const { user, dialog, save } = await edit({ ...salary, refundCategoryId: idOf("Mercado"), refundCategory: { id: idOf("Mercado"), name: "Mercado" } });
    await chooseOption(user, dialog.getByRole("combobox", { name: "Estorno" }), "Não é estorno");
    expect(dialog.getByRole("combobox", { name: "Categoria" })).toBeVisible();
    expect(await save()).toMatchObject({ refundCategoryId: null });
  });

  it("asks the same about a card purchase from the bank", async () => {
    const charge = { id: "charge", accountId: "card", categoryId: idOf("Mercado"), description: "LOJA", purchaseDate: "2026-07-02", totalAmountCents: 5000, installmentCount: 1, isBankImported: true };
    const { user } = renderUI(<CreditCardPurchaseDialog accountId="card" categories={categories} month="2026-07" charge={charge} />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.queryByRole("radio")).toBeNull();
    await chooseOption(user, screen.getByLabelText("Categoria"), "Lazer");
    await user.click(screen.getByRole("radio", { name: "Só este" }));
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(updateCreditCardChargeAction).toHaveBeenCalledWith(expect.objectContaining({ id: "charge", categoryId: idOf("Lazer"), categoryScope: "single" })));
  });
});
