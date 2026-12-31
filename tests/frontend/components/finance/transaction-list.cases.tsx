import { act, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { deleteTransactionAction, deleteTransferAction, updateTransactionsCategoryAction, updateTransferAction } from "@/app/actions/finance";
import { TransactionsView } from "@/components/finance/transactions-view";
import type { TransactionsViewProps } from "@/lib/interfaces/transactions";
import fixtures from "../../fixtures/finance.json";
import { chooseOption, renderUI } from "../../helpers";
import { navigation } from "../../setup";

const idOf = (description: string) => fixtures.transactions.find((item) => item.description === description)!.id;
const lazer = fixtures.categories.find((category) => category.name === "Lazer")!;

function view(overrides: Partial<TransactionsViewProps> = {}) {
  return renderUI(<TransactionsView {...({
    accounts: fixtures.accounts.filter((account) => account.type !== "credit"), categories: fixtures.categories,
    transactions: fixtures.transactions as never, transfers: fixtures.transfers, filters: { month: "2026-07" }, ...overrides,
  } as TransactionsViewProps)} />);
}
const list = () => within(screen.getByRole("table", { name: "Lançamentos do período" }));

describe("searching the entries", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("filters the list and the totals and keeps the text in the address", async () => {
    window.history.replaceState(null, "", "/transactions?month=2026-07");
    const { user } = view();
    await user.type(screen.getByLabelText("Buscar lançamentos"), "CAFES");
    expect(list().getAllByRole("row")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Resultado do período" })).toHaveTextContent("470,00");
    await waitFor(() => expect(window.location.search).toBe("?month=2026-07&q=CAFES"));
    await user.click(screen.getByRole("tab", { name: "Transferências" }));
    expect(screen.getByText("Nenhuma transferência corresponde à busca.")).toBeVisible();
    await user.clear(screen.getByLabelText("Buscar lançamentos"));
    await waitFor(() => expect(window.location.search).toBe("?month=2026-07"));
    expect(screen.getByText("Reforço da reserva")).toBeVisible();
  });

  it("starts with the address and sends the text along with the other filters", async () => {
    navigation.search = new URLSearchParams("month=2026-07&q=470,00");
    navigation.pathname = "/transactions";
    const { user } = view({ filters: { month: "2026-07" } });
    expect(list().getAllByRole("row")).toHaveLength(1);
    await chooseOption(user, screen.getAllByRole("combobox").find((item) => item.textContent === "Todos os status")!, "Lançado");
    expect(navigation.replace).toHaveBeenCalledWith("/transactions?month=2026-07&status=posted&section=transactions&q=470%2C00");
  });

  it("explains an empty result", async () => {
    const { user } = view();
    await user.type(screen.getByLabelText("Buscar lançamentos"), "zzz");
    expect(screen.getByText("Nenhum lançamento corresponde à busca.")).toBeVisible();
  });
});

describe("changing several entries", () => {
  it("changes only what is selected and visible", async () => {
    const { user } = view();
    await user.click(screen.getByRole("button", { name: "Selecionar vários" }));
    expect(screen.getByRole("button", { name: "Alterar categoria" })).toBeDisabled();
    expect(screen.getByLabelText("Selecionar Aporte mensal")).toBeDisabled();
    await user.click(screen.getByLabelText("Selecionar Aluguel"));
    await user.click(screen.getByLabelText("Selecionar Mercado do mês"));
    await user.click(screen.getByLabelText("Selecionar Contas da casa"));
    await user.click(screen.getByLabelText("Selecionar Contas da casa"));
    expect(screen.getByRole("status")).toHaveTextContent("2 selecionados");
    await user.click(screen.getByRole("button", { name: "Alterar categoria" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("radio")).toBeNull();
    await chooseOption(user, dialog.getByLabelText("Nova categoria"), "Lazer");
    await user.click(dialog.getByRole("button", { name: "Alterar categoria" }));
    await waitFor(() => expect(updateTransactionsCategoryAction).toHaveBeenCalledWith({ ids: [idOf("Mercado do mês"), idOf("Aluguel")], categoryId: lazer.id, categoryScope: "single" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Selecionar vários" })).toBeVisible());
    expect(navigation.refresh).toHaveBeenCalled();
  });

  it("refuses a mix of income and expenses, and selects or clears everything", async () => {
    const { user } = view();
    await user.click(screen.getByRole("button", { name: "Selecionar vários" }));
    await user.click(screen.getByLabelText("Selecionar todos"));
    await user.click(screen.getByRole("button", { name: "Alterar categoria" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Selecione só receitas ou só despesas.");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByLabelText("Selecionar todos"));
    expect(screen.getByRole("status")).toHaveTextContent("0 selecionados");
    await user.click(screen.getByRole("button", { name: "Cancelar seleção" }));
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("asks for the scope of bank entries and shows why the server refused", async () => {
    vi.mocked(updateTransactionsCategoryAction).mockResolvedValueOnce({ ok: false, error: { code: "X", message: "Conta arquivada." } }).mockRejectedValueOnce(new Error("Sem conexão."));
    const { user } = view({ transactions: [{ ...fixtures.transactions.find((item) => item.description === "Aluguel")!, importFingerprint: "pluggy:bank:1" }] as never });
    await user.click(screen.getByRole("button", { name: "Selecionar vários" }));
    await user.click(screen.getByLabelText("Selecionar Aluguel"));
    await user.click(screen.getByRole("button", { name: "Alterar categoria" }));
    const dialog = within(screen.getByRole("dialog"));
    await chooseOption(user, dialog.getByLabelText("Nova categoria"), "Lazer");
    expect(dialog.getByRole("radio", { name: "Este e os próximos" })).toBeChecked();
    await user.click(dialog.getByRole("button", { name: "Alterar categoria" }));
    expect(await dialog.findByText("Conta arquivada.")).toBeVisible();
    expect(updateTransactionsCategoryAction).toHaveBeenCalledWith(expect.objectContaining({ categoryScope: "future" }));
    await user.click(dialog.getByRole("button", { name: "Alterar categoria" }));
    expect(await dialog.findByText("Sem conexão.")).toBeVisible();
  });
});

describe("rows", () => {
  it("shows a refund with the category that it lowers", () => {
    view({ transactions: [{ ...fixtures.transactions.find((item) => item.type === "income")!, refundCategoryId: lazer.id, refundCategory: lazer }] as never });
    const row = list().getByRole("row");
    expect(within(row).getByText("Estorno")).toBeVisible();
    expect(within(row).getByText("Lazer")).toBeVisible();
    expect(within(row).queryByText("Salário")).toBeNull();
    expect(screen.queryByRole("button", { name: "Selecionar vários" })).toBeNull();
  });

  it("deletes after a confirmation", async () => {
    vi.mocked(deleteTransactionAction).mockResolvedValueOnce({ ok: false, error: { code: "X", message: "Recusado." } });
    const showError = vi.spyOn(toast, "error");
    const { user } = view();
    await user.click(screen.getAllByRole("button", { name: "Excluir lançamento" })[0]);
    expect(deleteTransactionAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Recusado."));
    vi.mocked(deleteTransactionAction).mockRejectedValueOnce(new Error("Sem conexão."));
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Sem conexão."));
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps an archived account in the transfer, so saving never moves it to another one", async () => {
    const transfer = { ...fixtures.transfers[0], toAccountId: "archived", toAccount: { id: "archived", name: "Conta antiga" } };
    const { user } = view({ filters: { month: "2026-07", section: "transfers" }, transfers: [transfer] as never });
    await user.click(screen.getByRole("button", { name: "Editar transferência" }));
    const dialog = within(screen.getByRole("dialog", { name: "Editar transferência" }));
    expect(dialog.getByLabelText("Conta de destino")).toHaveTextContent("Conta antiga");
    await user.click(dialog.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(updateTransferAction).toHaveBeenCalledWith(expect.objectContaining({ toAccountId: "archived" })));
  });

  it("edits and deletes a transfer", async () => {
    const [transfer] = fixtures.transfers;
    const { user } = view({ filters: { month: "2026-07", section: "transfers" }, transfers: [transfer] as never });
    await user.click(screen.getByRole("button", { name: "Editar transferência" }));
    const dialog = within(screen.getByRole("dialog", { name: "Editar transferência" }));
    expect(dialog.getByLabelText("Valor (R$)")).toHaveValue("1.000,00");
    expect(dialog.getByRole("link", { name: "Ver histórico deste registro" })).toHaveAttribute("href", `/settings/history?record=${transfer.id}`);
    await user.clear(dialog.getByLabelText("Descrição"));
    await user.type(dialog.getByLabelText("Descrição"), "Outra reserva");
    await user.click(dialog.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(updateTransferAction).toHaveBeenCalledWith({
      id: transfer.id, fromAccountId: transfer.fromAccountId, toAccountId: transfer.toAccountId, amountCents: transfer.amountCents,
      transferDate: transfer.transferDate, competenceMonth: transfer.competenceMonth, description: "Outra reserva",
    }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Excluir transferência" }));
    await act(async () => { await user.click(screen.getByRole("button", { name: "Excluir" })); });
    expect(deleteTransferAction).toHaveBeenCalledWith(transfer.id);
  });
});
