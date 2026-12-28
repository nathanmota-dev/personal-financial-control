import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { markRecurringExpensePaidAction, unmarkRecurringExpensePaidAction, updateRecurringTemplateAction } from "@/app/actions/finance";
import { RecurringCard } from "@/components/finance/recurring-card";
import { RecurringDialog } from "@/components/finance/recurring-dialog";
import { emptyRecurringOccurrences } from "@/lib/recurring-status";
import fixtures from "../../fixtures/finance.json";
import { renderUI } from "../../helpers";

const accounts = fixtures.accounts as never;
const categories = fixtures.categories as never;
const rent = fixtures.recurring.find((template) => template.description === "Aluguel")!;
const key = `${rent.id}:2026-07`;

const renderCard = (occurrences = emptyRecurringOccurrences("2026-07"), overrides = {}) => renderUI(
  <ul><RecurringCard template={{ ...rent, ...overrides } as never} accounts={accounts} categories={categories} month="2026-07" occurrences={occurrences} /></ul>,
);

describe("paid control of a recurrence", () => {
  it("marks an unrecorded expense as paid", async () => {
    vi.mocked(markRecurringExpensePaidAction).mockResolvedValue({ ok: true, data: { canUndo: true } });
    const { user } = renderCard();
    await user.click(screen.getByRole("button", { name: /Marcar Aluguel como paga em julho/ }));
    expect(markRecurringExpensePaidAction).toHaveBeenCalledWith(rent.id, "2026-07");
  });

  it("shows the mark, keeps linking available and undoes it", async () => {
    const { user } = renderCard({ ...emptyRecurringOccurrences("2026-07"), recordedKeys: [key], markedKeys: [key] });
    expect(screen.getByRole("button", { name: /Marcada como paga em julho de 2026.*Vincular/ })).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Desfazer pagamento de Aluguel/ }));
    expect(unmarkRecurringExpensePaidAction).toHaveBeenCalledWith(rent.id, "2026-07");
  });

  it.each([{ type: "income" }, { status: "paused" }, { startMonth: "2026-08" }, { endMonth: "2026-06" }])("is not offered for %o", (overrides) => {
    renderCard(undefined, overrides);
    expect(screen.queryByRole("button", { name: /como paga/ })).toBeNull();
  });

  it("is not offered once the payment is recorded", () => {
    renderCard({ ...emptyRecurringOccurrences("2026-07"), recordedKeys: [key] });
    expect(screen.queryByRole("button", { name: /como paga/ })).toBeNull();
  });
});

describe("payment recognition limits", () => {
  const openForm = async (template = rent) => {
    const { user } = renderUI(<RecurringDialog accounts={accounts} categories={categories} month="2026-07" template={template as never} trigger={<button type="button">Editar</button>} />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = screen.getByRole("dialog");
    return { user, percent: within(dialog).getByLabelText("Diferença de valor aceita (%)"), days: within(dialog).getByLabelText("Diferença de dias aceita"), save: within(dialog).getByRole("button", { name: /Salvar/ }) };
  };

  it("sends the limits, and the default as empty", async () => {
    const { user, percent, days, save } = await openForm();
    expect(percent).toHaveAttribute("placeholder", "10");
    expect(days).toHaveAttribute("placeholder", "7");
    await user.type(percent, "25");
    await user.click(save);
    await waitFor(() => expect(updateRecurringTemplateAction).toHaveBeenCalledWith(expect.objectContaining({ matchAmountPercent: 25, matchDayWindow: null })));
  });

  it("shows the saved limits, including zero", async () => {
    const { percent, days } = await openForm({ ...rent, matchAmountPercent: 0, matchDayWindow: 12 } as never);
    expect(percent).toHaveValue(0);
    expect(days).toHaveValue(12);
  });
});
