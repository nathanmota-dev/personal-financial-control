import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CategoryRulesPage from "@/app/(finance)/settings/rules/page";
import { deleteCategoryRuleAction, updateCategoryRuleAction } from "@/app/actions/finance";
import { listCategoryRules } from "@/lib/server/pluggy/category-rule-management";
import type { CategoryRuleView } from "@/lib/interfaces/pluggy-category-rules";
import fixtures from "../../../../fixtures/finance.json";
import { chooseOption, renderUI } from "../../../../helpers";

const category = (name: string) => fixtures.categories.find((item) => item.name === name)!;
const rule = (id: string, text: string, name: string, overrides: Partial<CategoryRuleView> = {}): CategoryRuleView => ({
  id, normalizedDescription: text, direction: "expense", matchType: "exact", categoryId: category(name).id, categoryName: name, categoryGroup: "variable_expense", isUsable: true, updatedAt: "2026-07-01T00:00:00.000Z", ...overrides,
});
const market = rule("rule-1", "MERCADO BOM", "Mercado");
const old = rule("rule-2", "ACADEMIA", "Saúde", { matchType: "contains", categoryId: "archived", isUsable: false });

describe("category rules page", () => {
  beforeEach(() => { vi.mocked(listCategoryRules).mockReset().mockResolvedValue([market, old]); });

  it("lists, explains the order and searches ignoring accents", async () => {
    const { user } = renderUI(await CategoryRulesPage());
    expect(screen.getByText(/vale a de texto mais longo/)).toBeVisible();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([expect.stringContaining("Igual · Despesa"), expect.stringContaining("Sem efeito")]);
    await user.type(screen.getByLabelText("Buscar regras"), "saude");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    await user.type(screen.getByLabelText("Buscar regras"), "zz");
    expect(screen.getByText("Nenhuma regra corresponde à busca.")).toBeVisible();
  });

  it("edits a rule and keeps the dialog open when the server refuses", async () => {
    vi.mocked(updateCategoryRuleAction).mockResolvedValueOnce({ ok: false, error: { code: "X", message: "Texto curto." } }).mockRejectedValueOnce(new Error("Sem conexão."));
    const { user } = renderUI(await CategoryRulesPage());
    await user.click(screen.getAllByRole("button", { name: "Editar regra" })[0]);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(/a descrição inteira do banco/)).toBeVisible();
    await chooseOption(user, dialog.getByLabelText("Tipo de comparação"), "Contém");
    expect(dialog.getByText(/pelo menos 3 letras/)).toBeVisible();
    await chooseOption(user, dialog.getByLabelText("Categoria da regra"), "Lazer");
    await user.clear(dialog.getByLabelText("Texto do banco"));
    await user.type(dialog.getByLabelText("Texto do banco"), "bom");
    const save = dialog.getByRole("button", { name: "Salvar regra" });
    await user.click(save);
    expect(await dialog.findByText("Texto curto.")).toBeVisible();
    await user.click(save);
    expect(await dialog.findByText("Sem conexão.")).toBeVisible();
    await user.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(updateCategoryRuleAction).toHaveBeenLastCalledWith({ id: "rule-1", text: "bom", matchType: "contains", categoryId: category("Lazer").id });
  });

  it("asks for another category when the current one no longer fits", async () => {
    const { user } = renderUI(await CategoryRulesPage());
    await user.click(screen.getAllByRole("button", { name: "Editar regra" })[1]);
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Salvar regra" })).toBeDisabled();
  });

  it("deletes after a confirmation", async () => {
    const { user } = renderUI(await CategoryRulesPage());
    await user.click(screen.getAllByRole("button", { name: "Excluir regra" })[0]);
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(deleteCategoryRuleAction).toHaveBeenCalledWith("rule-1"));
  });

  it("explains an empty list and a failed load", async () => {
    vi.mocked(listCategoryRules).mockResolvedValueOnce([]);
    renderUI(await CategoryRulesPage());
    expect(screen.getByText("Nenhuma regra ainda")).toBeVisible();
    vi.mocked(listCategoryRules).mockRejectedValueOnce(new Error("db"));
    renderUI(await CategoryRulesPage());
    expect(screen.getByText(/Não foi possível carregar as regras/)).toBeVisible();
  });
});
