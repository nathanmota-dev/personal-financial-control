import { screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CreditCardNextInvoiceCardDialogContent1 } from "@/components/finance/credit-card-next-invoice-card-credit-card-next-invoice-card-dialog-content1";
import { LabeledDateField } from "@/components/finance/goals/components/labeled-date-field";
import { InvestmentField } from "@/components/finance/investment-field";
import { SettingsCategoryRow } from "@/components/finance/settings/settings-category-row";
import { TransactionDialogFieldset1 } from "@/components/finance/transaction-dialog-transaction-dialog-fieldset1";
import { Dialog } from "@/components/ui/dialog";
import { freezeFinanceDate, renderUI } from "../../helpers";

it.each([
  ["goal date", (onChange: (value: string) => void) => <LabeledDateField id="goal-date" label="Data" value="2026-07-16" onDateChange={onChange} />],
  ["investment date", (onChange: (value: string) => void) => <InvestmentField id="checkpoint-date" label="Data" type="date" value="2026-07-16" onChange={onChange} />],
] as const)("picks the %s from the app date picker", async (_name, field) => {
  freezeFinanceDate();
  const change = vi.fn();
  const { user } = renderUI(field(change));
  expect(screen.getByText("Data")).toHaveClass("text-xs");
  await user.click(screen.getByRole("button", { name: /16 de julho de 2026/ }));
  await user.click(screen.getByRole("button", { name: /sexta-feira, 17 de julho de 2026/i }));
  expect(change).toHaveBeenCalledWith("2026-07-17");
});

it("saves or cancels the card due day from the dialog footer", async () => {
  const setOpen = vi.fn();
  const setSelectedDay = vi.fn();
  const saveDueDay = vi.fn(async () => {});
  const { user } = renderUI(
    <Dialog open>
      <CreditCardNextInvoiceCardDialogContent1 selectedDay={15} setSelectedDay={setSelectedDay} setOpen={setOpen} isSaving={false} saveDueDay={saveDueDay} creditDueDay={10} />
    </Dialog>,
  );
  const dialog = screen.getByRole("dialog", { name: "Vencimento da fatura" });
  expect(within(dialog).getByText("Cartões")).toBeVisible();
  await user.click(within(dialog).getByRole("button", { name: "Dia 20" }));
  expect(setSelectedDay).toHaveBeenCalledWith(20);
  await user.click(within(dialog).getByRole("button", { name: "Salvar dia" }));
  expect(saveDueDay).toHaveBeenCalledOnce();
  await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
  expect(setOpen).toHaveBeenCalledWith(false);
});

it("switches the expense funding source between the two tiles", async () => {
  const setFundingSource = vi.fn();
  const { user, rerender } = renderUI(<TransactionDialogFieldset1 fundingSource="account" setFundingSource={setFundingSource} />);
  await user.click(screen.getByRole("radio", { name: /Investimentos/ }));
  expect(setFundingSource).toHaveBeenLastCalledWith("investments");
  rerender(<TransactionDialogFieldset1 fundingSource="investments" setFundingSource={setFundingSource} />);
  await user.click(screen.getByRole("radio", { name: /Saldo em conta/ }));
  expect(setFundingSource).toHaveBeenLastCalledWith("account");
});

it("draws an archived settings category with its muted marker", () => {
  const category = { id: "c1", name: "Academia", group: "fixed_expense", description: "", isArchived: true };
  renderUI(<ul><SettingsCategoryRow category={category as never} dotClassName="bg-chart-1" marker={{ kind: "emoji", emoji: "🏋️" }} /></ul>);
  const row = screen.getByRole("listitem", { name: "Academia" });
  expect(within(row).getByText("🏋️")).toHaveClass("grayscale");
  expect(within(row).getByText("Arquivada")).toBeVisible();
});
