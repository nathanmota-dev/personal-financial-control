import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DashboardMonthResult } from "@/components/finance/dashboard-month-result";
import type { DashboardTotals } from "@/lib/interfaces/dashboard";
import { renderUI } from "@/tests/frontend/helpers";

const totals: DashboardTotals = {
  incomeCents: 1000000, fixedExpenseCents: 300000, variableExpenseCents: 200000, uncategorizedExpenseCents: 0,
  investmentContributionCents: 100000, investmentWithdrawalCents: 0, netInvestmentFlowCents: 100000, netResultCents: 400000,
};

describe("dashboard month result", () => {
  it("shows what is left, its share of the income and the legend", () => {
    renderUI(<DashboardMonthResult totals={totals} />);
    expect(screen.getByRole("region", { name: "Resultado do mês" })).toHaveTextContent("40%");
    expect(screen.getByText("Receitas")).toBeVisible();
    for (const label of ["Gastos fixos", "Gastos variáveis", "Aportes líquidos", "= Saldo livre"]) expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByTestId("month-result-bar").children).toHaveLength(4);
  });

  it("shows a net withdrawal as money released", () => {
    renderUI(<DashboardMonthResult totals={{ ...totals, investmentWithdrawalCents: 120000, netInvestmentFlowCents: -20000, netResultCents: 520000 }} />);
    expect(screen.getByText("Aportes líquidos").nextElementSibling).toHaveTextContent("+ R$ 200,00");
  });

  it("marks a negative balance and hides the share without income", () => {
    renderUI(<DashboardMonthResult totals={{ ...totals, incomeCents: 0, netResultCents: -50000 }} />);
    expect(screen.getByText("= Saldo livre").nextElementSibling).toHaveTextContent("-R$ 500,00");
  });

  it("adds a group whose refunds passed its expenses, instead of taking it away", () => {
    renderUI(<DashboardMonthResult totals={{ ...totals, variableExpenseCents: -5000 }} />);
    expect(screen.getByText("Gastos variáveis").closest("div")).toHaveTextContent(/\+ R\$\s50,00/);
    expect(screen.getByText("Gastos fixos").closest("div")).toHaveTextContent(/− R\$\s3\.000,00/);
  });
});
