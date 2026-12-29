import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { markRecurringExpensePaidAction, unmarkRecurringExpensePaidAction } from "@/app/actions/finance";
import { BankDataStatusNotice } from "@/components/finance/bank-data-status-notice";
import { DashboardForecast } from "@/components/finance/dashboard-forecast";
import { OverdueBillsNotice } from "@/components/finance/overdue-bills-notice";
import { FinancialPrivacyContext } from "@/components/finance/privacy/privacy-context";
import { dashboardFixture, openForecastFixture } from "@/tests/frontend/fixtures/dashboard";
import { renderUI } from "@/tests/frontend/helpers";

const summary = { totals: dashboardFixture.dashboard.totals, bankStatus: null };
const noEstimate = { monthlyAverageCents: null, monthCount: 0, spentCents: 0, remainingCents: 0 };
const estimate = { monthlyAverageCents: 90_000, monthCount: 3, spentCents: 50_000, remainingCents: 40_000 };
const bill = { templateId: "rent", month: "2026-07", description: "Aluguel", amountCents: 150_000, dueDate: "2026-07-10" };

describe("dashboard forecast card", () => {
  it("shows the final balance, its parts and what is left out", () => {
    renderUI(<DashboardForecast {...summary} month="2026-07" variable={estimate} forecast={{ ...openForecastFixture, excludedInvestmentCents: 20_000 }} />);
    const card = screen.getByRole("region", { name: "Saldo previsto" });
    expect(card).toHaveTextContent("R$ 3.900,00");
    fireEvent.click(screen.getByText("Ver detalhes"));
    for (const label of ["Saldo hoje", "A receber", "Contas fixas", "Faturas"]) expect(screen.getByText(label)).toBeVisible();
    expect(screen.queryByText("Outros agendados")).toBeNull();
    expect(card).toHaveTextContent("Parte do saldo calculado pelos lançamentos do app.");
    expect(card).toHaveTextContent("Aportes programados não descontados: R$ 200,00.");
    expect(card).toHaveTextContent("cerca de R$ 400,00 em gastos variáveis até o fim do mês. Não está descontada");
  });

  it("keeps bank alerts inside the forecast details", () => {
    const bankStatus = { collectedAt: null, isStale: true, attentionCount: 2, isAttentionCapped: false };
    renderUI(<DashboardForecast {...summary} bankStatus={bankStatus} month="2026-07" variable={estimate} forecast={openForecastFixture} />);
    expect(screen.getByText("Ver itens")).not.toBeVisible();
    fireEvent.click(screen.getByText("Ver detalhes"));
    expect(screen.getByText("Ver itens")).toBeVisible();
    expect(screen.getByText(/Resultado antes dos aportes/)).toBeVisible();
  });

  it("dates the bank balance and says when some accounts use the app's", () => {
    renderUI(<DashboardForecast {...summary} month="2026-08" variable={estimate} forecast={{ ...openForecastFixture, otherCents: -1000, source: { accountCount: 2, bankAccountCount: 1, collectedAt: "2026-07-16T12:00:00.000Z" } }} />);
    fireEvent.click(screen.getByText("Ver detalhes"));
    expect(screen.getByText(/Parte do saldo do banco de 16\/07\/2026, 09:00/)).toBeVisible();
    expect(screen.getByText("As contas sem leitura do banco usam o saldo do app.")).toBeVisible();
    expect(screen.getByText(/cerca de R\$ 900,00 por mês/)).toBeVisible();
    expect(screen.getByText("Outros agendados")).toBeVisible();
  });

  it("hides every amount, inside the sentences too", () => {
    const forecast = { ...openForecastFixture, excludedInvestmentCents: 20_000 };
    renderUI(<FinancialPrivacyContext.Provider value={{ hidden: true, setHidden: () => {} }}><DashboardForecast {...summary} month="2026-07" variable={estimate} forecast={forecast} /></FinancialPrivacyContext.Provider>);
    const card = screen.getByRole("region", { name: "Saldo previsto" });
    expect(card).toHaveTextContent("Aportes programados não descontados: Valor oculto.");
    expect(card).not.toHaveTextContent(/R\$|object/);
  });

  it("shows a closed month as a fact, with no estimate", () => {
    renderUI(<DashboardForecast {...summary} month="2026-06" variable={noEstimate} forecast={{ state: "closed", endDate: "2026-06-30", balanceCents: -5_000 }} />);
    expect(screen.getByRole("heading", { name: "Saldo no fim de junho de 2026" })).toBeVisible();
    expect(screen.queryByText("A receber")).toBeNull();
    expect(screen.queryByText(/Estimativa/)).toBeNull();
  });

  it.each([["no_accounts", "Nenhuma conta para somar"], ["no_history", "Sem lançamentos até este mês"], ["too_far", "Mês distante demais"]] as const)("explains %s instead of showing a zero", (state, title) => {
    renderUI(<DashboardForecast {...summary} month="2026-07" variable={noEstimate} forecast={{ state, endDate: "2026-07-31" }} />);
    expect(screen.getByText(title)).toBeVisible();
    expect(screen.getByText("Ver detalhes").closest("summary")).not.toHaveTextContent("R$");
  });

  it("says when there is no history to estimate from", () => {
    renderUI(<DashboardForecast {...summary} month="2026-07" variable={noEstimate} forecast={openForecastFixture} />);
    fireEvent.click(screen.getByText("Ver detalhes"));
    expect(screen.getByText("Sem meses anteriores para estimar os gastos variáveis.")).toBeVisible();
  });
});

describe("overdue bills notice", () => {
  it("shows nothing without overdue bills", () => {
    renderUI(<OverdueBillsNotice data={{ bills: [], invoices: [] }} />);
    expect(screen.queryByRole("region", { name: /Contas vencidas/ })).toBeNull();
  });

  it("marks a bill as paid and offers to undo it", async () => {
    vi.mocked(markRecurringExpensePaidAction).mockResolvedValue({ ok: true, data: { canUndo: true } });
    const { user } = renderUI(<OverdueBillsNotice data={{ bills: [bill], invoices: [] }} />);
    expect(screen.getByText("1 conta vencida sem pagamento reconhecido")).toBeVisible();
    expect(screen.getByText(/não foram descontadas do saldo previsto/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Marcar Aluguel como paga" }));
    expect(markRecurringExpensePaidAction).toHaveBeenCalledWith("rent", "2026-07");
    expect(screen.queryByText("Aluguel")).toBeNull();
    await user.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(unmarkRecurringExpensePaidAction).toHaveBeenCalledWith("rent", "2026-07");
    expect(await screen.findByText("Aluguel")).toBeVisible();
  });

  it("brings the bill back when the server refuses", async () => {
    vi.mocked(markRecurringExpensePaidAction).mockResolvedValue({ ok: false, error: { code: "X", message: "Recusado." } } as never);
    const { user } = renderUI(<OverdueBillsNotice data={{ bills: [bill], invoices: [] }} />);
    await user.click(screen.getByRole("button", { name: "Marcar Aluguel como paga" }));
    expect((await screen.findAllByText("Recusado."))[0]).toBeInTheDocument();
    expect(screen.getByText("Aluguel")).toBeVisible();
  });

  it("points an unpaid invoice to its page", () => {
    renderUI(<OverdueBillsNotice data={{ bills: [bill], invoices: [{ id: "i", accountName: "Visa", invoiceMonth: "2026-07", dueDate: "2026-07-05", amountCents: 100 }] }} />);
    expect(screen.getByText("2 contas vencidas sem pagamento reconhecido")).toBeVisible();
    expect(screen.getByRole("link", { name: "Ver fatura" })).toHaveAttribute("href", "/credit-card?month=2026-07");
  });
});

describe("bank data notice", () => {
  const status = { collectedAt: "2026-07-16T12:00:00.000Z", isStale: false, attentionCount: 0, isAttentionCapped: false };
  it("keeps bank alerts inside the forecast details", () => {
    const bankStatus = { collectedAt: null, isStale: true, attentionCount: 2, isAttentionCapped: false };
    renderUI(<DashboardForecast {...summary} bankStatus={bankStatus} month="2026-07" variable={estimate} forecast={openForecastFixture} />);
    expect(screen.getByText("Ver itens")).not.toBeVisible();
    fireEvent.click(screen.getByText("Ver detalhes"));
    expect(screen.getByText("Ver itens")).toBeVisible();
    expect(screen.getByText(/Resultado antes dos aportes/)).toBeVisible();
  });

  it("dates the bank data and stays quiet without pending items", () => {
    renderUI(<BankDataStatusNotice status={status} />);
    expect(screen.getByText("Dados do banco atualizados em 16/07/2026, 09:00")).toBeVisible();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it.each([[1, false, "1 item do banco precisa de atenção"], [3, false, "3 itens do banco precisam de atenção"], [50, true, "50 ou mais itens do banco precisam de atenção"]] as const)("links %s pending items to Settings", (attentionCount, isAttentionCapped, label) => {
    renderUI(<BankDataStatusNotice status={{ ...status, collectedAt: null, isStale: true, attentionCount, isAttentionCapped }} />);
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/settings?tab=open-finance");
    expect(screen.getByText("Um dos bancos ainda não enviou dados")).toBeVisible();
  });
});
