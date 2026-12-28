import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SettingsAccountsPanel } from "@/components/finance/settings/settings-accounts-panel";
import type { AccountBankInfo } from "@/lib/interfaces/account-balance";
import type { AccountRow } from "@/lib/interfaces/components/settings-view";
import { renderUI } from "@/tests/frontend/helpers";

const account = (id: string, currentBalanceCents: number): AccountRow => ({ id, name: id, type: "checking", initialBalanceCents: 0, currentBalanceCents, creditClosingDay: null, creditDueDay: 10, isArchived: false });
const renderPanel = (accounts: AccountRow[], bankInfo?: Record<string, AccountBankInfo>) => renderUI(
  <SettingsAccountsPanel title="Contas" description="d" emptyTitle="v" emptyDescription="v" newLabel="Nova conta" illustrationSrc="/images/balance-wallet.webp" allowedTypes={["checking"]} accounts={accounts} bankInfo={bankInfo} />,
);

describe("bank balance check in Settings", () => {
  it("shows app, bank, difference and the date of the reading, and nothing to adjust it", () => {
    renderPanel([account("Banco A", 90_000)], { "Banco A": { isLinked: true, isTransferDestination: false, check: { appCents: 100_000, bankCents: 95_000, differenceCents: -5_000, collectedAt: "2026-07-16T12:00:00.000Z" } } });
    const row = screen.getByRole("listitem", { name: "Banco A" });
    expect([...row.querySelectorAll("dl > div")].map((item) => item.textContent?.replace(/\u00a0/g, " "))).toEqual(["AppR$ 1.000,00", "BancoR$ 950,00", "Diferença-R$ 50,00"]);
    expect(row).toHaveTextContent("Saldos comparados em 16/07/2026, 09:00.");
    expect(within(row).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Editar", expect.stringMatching(/Arquivar/)]);
  });

  it("says when the bank has not reported a balance, instead of a zero", () => {
    renderPanel([account("Banco A", 90_000), account("Carteira", 1_000)], { "Banco A": { isLinked: true, isTransferDestination: false, check: null } });
    expect(screen.getAllByText("O banco ainda não informou o saldo desta conta.")).toHaveLength(1);
    expect(screen.queryByText("Diferença")).toBeNull();
  });

  it("leaves the transfer destination out of the total", () => {
    renderPanel([account("Banco A", 90_000), account("Outras", 12_345)], { Outras: { isLinked: false, isTransferDestination: true, check: null } });
    expect(screen.getByRole("region", { name: "Contas" })).toHaveTextContent(/^ContasR\$\s?900,00/);
    expect(screen.getByRole("listitem", { name: "Outras" })).toHaveTextContent("Fica fora dos totais.");
  });
});
