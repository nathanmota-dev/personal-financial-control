import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ChangeHistoryPage from "@/app/(finance)/settings/history/page";
import { undoChangeAction } from "@/app/actions/finance";
import type { ChangeHistoryPage as HistoryPage, ChangeHistoryView } from "@/lib/interfaces/change-history";
import { listChangeHistory } from "@/lib/server/change-history/list";
import { chooseOption, renderUI } from "../../../../helpers";
import { navigation } from "../../../../setup";

const edit: ChangeHistoryView = {
  id: "change-1", entityType: "transaction", entityId: "entry-1", action: "update", origin: "screen", changedAt: "2026-07-10T15:00:00.000Z", description: "Mercado", isUndo: false, refusal: null,
  fields: [
    { field: "amountCents", label: "Valor", kind: "money", previous: 1000, next: 2500, isEdit: true },
    { field: "categoryId", label: "Categoria", kind: "text", previous: "Excluída", next: "Lazer", isEdit: true },
    { field: "notes", label: "Observações", kind: "text", previous: null, next: "Festa", isEdit: true },
    { field: "status", label: "Status", kind: "choice", previous: "Pendente", next: "Lançado", isEdit: true },
  ],
};
const removal: ChangeHistoryView = {
  ...edit, id: "change-2", entityType: "credit_card_charge", action: "delete", origin: "pluggy", description: "Loja", isUndo: true, refusal: "card",
  fields: [{ field: "purchaseDate", label: "Data da compra", kind: "date", previous: "2026-07-02", next: null, isEdit: false }, { field: "firstInvoiceMonth", label: "Primeira fatura", kind: "month", previous: "2026-08", next: null, isEdit: false }],
};
const page = (overrides: Partial<HistoryPage> = {}): HistoryPage => ({ changes: [edit, removal], total: 2, page: 1, pageCount: 1, ...overrides });
const open = async (params: Record<string, string> = {}) => renderUI(await ChangeHistoryPage({ searchParams: Promise.resolve(params) }));

describe("change history page", () => {
  beforeEach(() => { vi.mocked(listChangeHistory).mockReset().mockResolvedValue(page()); });

  it("shows what changed, where it came from and what cannot be undone", async () => {
    await open();
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent(/ValorR\$ 10,00paraR\$ 25,00/);
    expect(first).toHaveTextContent("vaziopara");
    expect(first).toHaveTextContent("Tela");
    expect(second).toHaveTextContent("Compras no cartão são só para consulta.");
    expect(second).toHaveTextContent("Pluggy");
    expect(within(second).queryByRole("button")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Páginas do histórico" })).toBeNull();
  });

  it("undoes after a confirmation", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(undoChangeAction).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("dialog", { name: "Desfazer alteração" })).getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(undoChangeAction).toHaveBeenCalledWith("change-1"));
    await waitFor(() => expect(navigation.refresh).toHaveBeenCalled());
  });

  it("keeps the filters in the address and moves between pages", async () => {
    vi.mocked(listChangeHistory).mockResolvedValue(page({ page: 2, pageCount: 3, total: 70 }));
    const { user } = await open({ type: "transfer", origin: "nope", record: "entry-1", page: "2" });
    expect(listChangeHistory).toHaveBeenCalledWith({ entityType: "transfer", origin: undefined, recordId: "entry-1", page: 2 });
    expect(screen.getByRole("link", { name: "Mais recentes" })).toHaveAttribute("href", "/settings/history?type=transfer&record=entry-1");
    expect(screen.getByRole("link", { name: "Mais antigas" })).toHaveAttribute("href", "/settings/history?type=transfer&record=entry-1&page=3");
    await user.click(screen.getByRole("button", { name: "Um registro só" }));
    expect(navigation.replace).toHaveBeenCalledWith("/settings/history?type=transfer");
    await chooseOption(user, screen.getAllByRole("combobox")[1], "MCP");
    expect(navigation.replace).toHaveBeenCalledWith("/settings/history?type=transfer&origin=mcp&record=entry-1");
    await chooseOption(user, screen.getAllByRole("combobox")[0], "Todos os registros");
    expect(navigation.replace).toHaveBeenLastCalledWith("/settings/history?record=entry-1");
  });

  it("explains an empty list and a failed load", async () => {
    vi.mocked(listChangeHistory).mockResolvedValueOnce(page({ changes: [], total: 0 }));
    await open({ page: "-3" });
    expect(screen.getByText("Nenhuma alteração encontrada")).toBeVisible();
    vi.mocked(listChangeHistory).mockRejectedValueOnce(new Error("db"));
    await open();
    expect(screen.getByText(/Não foi possível carregar o histórico/)).toBeVisible();
  });
});
