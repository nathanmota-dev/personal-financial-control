import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as actions from "@/app/actions/finance";
import { InvestmentAssetDetailView } from "@/components/finance/investment-asset-detail-view";
import { emptyGoalForm, formatGoalTargetMonth, normalizeGoalMonth } from "@/components/finance/goals/goals-utils";
import { InvestmentsView } from "@/components/finance/investments-view";
import { DatePickerField } from "@/components/ui/date-picker-field";
import { YearPickerField } from "@/components/ui/year-picker-field";
import fixtures from "../../fixtures/finance.json";
import { renderUI } from "../../helpers";

describe.each(["UTC", "America/Sao_Paulo"])("default dates on the last evening of the year with TZ=%s", (timeZone) => {
  beforeEach(() => {
    vi.stubEnv("TZ", timeZone);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T22:30:00-03:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("registers an operation on the current Brazilian day", async () => {
    const { user } = renderUI(<InvestmentAssetDetailView asset={fixtures.stockAsset as never} />);
    await user.click(screen.getByRole("button", { name: "Operação" }));
    const dialog = screen.getByRole("dialog", { name: "Registrar operação" });
    fireEvent.change(within(dialog).getByLabelText("Quantidade"), { target: { value: "1" } });
    fireEvent.change(within(dialog).getByLabelText("Preço unitário"), { target: { value: "2000" } });
    await user.click(within(dialog).getByRole("button", { name: "Salvar operação" }));
    await waitFor(() => expect(actions.createInvestmentOperationAction).toHaveBeenCalledWith(expect.objectContaining({ operatedOn: "2026-12-31" })));
  });

  it.each([
    ["stockAsset", "Cotação", actions.registerManualInvestmentQuoteAction, { quotedOn: "2026-12-31" }],
    ["fixedAsset", "Saldo", actions.updateManualInvestmentBalanceAction, { valueAsOf: "2026-12-31" }],
  ] as const)("updates the valuation of %s on the current Brazilian day", async (key, button, action, expected) => {
    const { user } = renderUI(<InvestmentAssetDetailView asset={fixtures[key] as never} />);
    await user.click(screen.getByRole("button", { name: button }));
    const dialog = screen.getByRole("dialog", { name: "Atualizar valoração" });
    fireEvent.change(within(dialog).getByLabelText("Valor em reais"), { target: { value: "2500" } });
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(action).toHaveBeenCalledWith(expect.objectContaining(expected)));
  });

  it("starts the reserve simulation one year after the current Brazilian month and follows the picked month", async () => {
    const projection = { ...fixtures.projection, asOfDate: "2026-12-31", plannedMovements: [] };
    const { user } = renderUI(<InvestmentsView projection={projection as never} contributionHistory={fixtures.history as never} />);
    const trigger = screen.getByRole("button", { name: "dezembro de 2027" });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Mar" }));
    expect(screen.getByRole("button", { name: "março de 2027" })).toBeVisible();
    expect(screen.getByText(/Até março de 2027/)).toBeVisible();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("defaults goals to the current Brazilian month", () => {
    expect(emptyGoalForm().targetDate).toBe("2026-12");
    expect(normalizeGoalMonth(null)).toBe("2026-12");
    expect(formatGoalTargetMonth(null)).toBe("Sem prazo definido");
  });

  it("opens the pickers on the current Brazilian day and year", async () => {
    const { user } = renderUI(<><DatePickerField /><YearPickerField onYearChange={vi.fn()} /></>);
    await user.click(screen.getByRole("button", { name: "Selecione a data" }));
    expect(document.querySelector("[data-today=true]")).toHaveAttribute("data-day", "2026-12-31");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Selecione o ano" }));
    expect(screen.getByRole("button", { name: "2026" })).toBeVisible();
  });
});
