import { screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { expect, it, vi } from "vitest";

import { updateCategoryAction } from "@/app/actions/finance";
import { CategorySetupDialog } from "@/components/finance/setup-dialogs";
import type { CategoryRow } from "@/lib/interfaces/finance-fields";
import { renderUI } from "../../helpers";

const category = { id: "food", name: "Comida", group: "variable_expense", isArchived: false } as CategoryRow;
const warning = /divisão entre gastos fixos e variáveis dos meses anteriores/;

async function openEditor(row?: CategoryRow) {
  const { user } = renderUI(<CategorySetupDialog category={row} />);
  await user.click(screen.getByRole("button", { name: "Nova categoria" }));
  const dialog = within(screen.getByRole("dialog"));
  return { user, dialog, pick: (name: string) => user.click(dialog.getByRole("radio", { name })) };
}

it("warns about past months only between fixed and variable", async () => {
  // Recent browsers return a promise here, which must not end up as the effect cleanup.
  vi.mocked(Element.prototype.scrollIntoView).mockReturnValue(Promise.resolve() as never);
  const { dialog, pick } = await openEditor(category);
  expect(dialog.queryByText(warning)).toBeNull();
  await pick("Gastos fixos");
  expect(dialog.getByRole("status")).toHaveTextContent(warning);
  await pick("Receitas");
  expect(dialog.queryByText(warning)).toBeNull();
  await pick("Gastos fixos");
  await pick("Gastos variáveis");
  expect(dialog.queryByText(warning)).toBeNull();
});

it("does not warn when creating a category", async () => {
  const { dialog, pick } = await openEditor();
  await pick("Gastos fixos");
  expect(dialog.queryByText(warning)).toBeNull();
});

it("shows why a change was refused and keeps what was typed for a second try", async () => {
  const error = vi.spyOn(toast, "error");
  vi.mocked(updateCategoryAction).mockResolvedValueOnce({ ok: false, error: { code: "CATEGORY_GROUP_IN_USE", message: "Categoria em uso." } });
  const { user, dialog, pick } = await openEditor(category);
  await user.clear(dialog.getByLabelText("Nome"));
  await user.type(dialog.getByLabelText("Nome"), "Refeições");
  await user.type(dialog.getByRole("textbox", { name: /Descrição/ }), "almoço");
  await pick("Receitas");
  await user.click(dialog.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() => expect(error).toHaveBeenCalledWith("Categoria em uso."));
  expect(dialog.getByLabelText("Nome")).toHaveValue("Refeições");
  expect(dialog.getByRole("textbox", { name: /Descrição/ })).toHaveValue("almoço");
  expect(dialog.getByRole("radio", { name: "Receitas" })).toBeChecked();
  await pick("Gastos variáveis");
  await user.click(dialog.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() => expect(updateCategoryAction).toHaveBeenLastCalledWith({ id: "food", name: "Refeições", group: "variable_expense", description: "almoço" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
