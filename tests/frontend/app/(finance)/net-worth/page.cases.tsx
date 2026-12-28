import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import NetWorthLoading from "@/app/(finance)/net-worth/loading";
import Page from "@/app/(finance)/net-worth/page";
import { FinancialPrivacyContext } from "@/components/finance/privacy/privacy-context";
import { requirePageSession } from "@/lib/auth/server";
import { getNetWorthHistory } from "@/lib/server/net-worth";
import { netWorthFixture } from "@/tests/frontend/fixtures/net-worth";
import { renderUI } from "@/tests/frontend/helpers";

const [may, june, july] = netWorthFixture.points;
const show = async (points: typeof netWorthFixture.points) => {
  vi.mocked(getNetWorthHistory).mockResolvedValueOnce({ ...netWorthFixture, points });
  return renderUI(await Page());
};

describe("net worth page", () => {
  it("shows the current total, its parts and every month", async () => {
    const { user } = renderUI(await Page());
    const hero = screen.getByRole("region", { name: "Patrimônio líquido" });
    expect(hero).toHaveTextContent("14.400,00");
    expect(hero).toHaveTextContent("Valor em 16/07/2026");
    expect(within(hero).getByText(/^Desde o fim de jun/)).toBeVisible();
    const months = within(screen.getByRole("region", { name: "Detalhe por mês" })).getAllByRole("listitem");
    expect(months).toHaveLength(3);
    expect(screen.getByText("Contas sem saldo do banco usam o calculado pelos lançamentos do app.")).toBeVisible();
    expect(months[0]).toHaveTextContent("+R$ 200,00");
    // May has no investment record: it says so and is not compared.
    expect(months[2]).toHaveTextContent("Sem dados de investimento");
    expect(months[2]).toHaveTextContent("Sem total");
    expect(months[1]).not.toHaveTextContent("+");
    const chart = screen.getByRole("region", { name: "Patrimônio mês a mês" });
    await user.click(within(chart).getByRole("radio", { name: "Tudo" }));
    expect(within(chart).getByRole("radio", { name: "Tudo" })).toHaveAttribute("data-state", "on");
  });

  it("shows accounts minus invoices when the investments are still unknown", async () => {
    await show([may]);
    const hero = screen.getByRole("region", { name: "Patrimônio líquido" });
    expect(within(hero).getByRole("heading", { name: "Contas menos faturas" })).toBeVisible();
    expect(hero).toHaveTextContent("4.200,00");
    expect(hero).toHaveTextContent("Sem comparação");
    expect(screen.getByText("Histórico em formação")).toBeVisible();
  });

  it("shows a debt larger than the money, and a drop", async () => {
    await show([june, { ...july, accountsCents: -10_000, investmentsCents: 0, totalCents: -100_000 }]);
    expect(screen.getByRole("region", { name: "Patrimônio líquido" })).toHaveTextContent("-R$ 1.000,00");
    expect(screen.getAllByRole("listitem").some((row) => row.textContent?.includes("15.200,00"))).toBe(true);
  });

  it("hides every amount", async () => {
    renderUI(<FinancialPrivacyContext.Provider value={{ hidden: true, setHidden: () => {} }}>{await Page()}</FinancialPrivacyContext.Provider>);
    const months = screen.getByRole("region", { name: "Detalhe por mês" });
    expect(months).toHaveTextContent("Valor oculto");
    for (const name of ["Patrimônio líquido", "Detalhe por mês"]) expect(screen.getByRole("region", { name })).not.toHaveTextContent(/R\$|object/);
  });

  it("explains the calculation without a bank reading", async () => {
    vi.mocked(getNetWorthHistory).mockResolvedValueOnce({ ...netWorthFixture, source: { ...netWorthFixture.source, collectedAt: null } });
    renderUI(await Page());
    expect(screen.getByText("As contas usam o saldo calculado pelos lançamentos do app.")).toBeVisible();
    expect(screen.queryByText(/sem saldo do banco/)).not.toBeInTheDocument();
  });

  it("handles no data, a failure and a missing session", async () => {
    const empty = await show([]);
    expect(screen.getByText("Nada para somar ainda")).toBeVisible();
    empty.unmount();
    vi.mocked(getNetWorthHistory).mockRejectedValueOnce(new Error("offline"));
    renderUI(await Page());
    expect(screen.getByText("Não foi possível carregar o patrimônio agora.")).toBeVisible();
    vi.mocked(requirePageSession).mockRejectedValueOnce(new Error("REDIRECT:/login"));
    await expect(Page()).rejects.toThrow("REDIRECT:/login");
  });

  it("keeps a matching loading skeleton", () => {
    renderUI(<NetWorthLoading />);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando patrimônio líquido.");
  });
});
