import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OpenFinanceRunSummary } from "@/components/finance/open-finance/open-finance-run-summary";
import type { PluggyAttentionItem, PluggySyncRunView } from "@/lib/interfaces/pluggy";
import { renderUI } from "@/tests/frontend/helpers";

const entry = { accountLabel: "Corrente", date: "2026-03-10", amountCents: 10000 };

function runWith(attention: PluggyAttentionItem[]): PluggySyncRunView {
  return {
    id: "run-1", startedAt: "2026-07-16T12:00:00.000Z", finishedAt: "2026-07-16T12:00:01.000Z", status: "success", errorCode: null,
    summary: { dryRun: false, items: { total: 1, failed: 0 }, accounts: { total: 1, failed: 0, skipped: 0 }, counts: { bankCorrections: attention.length }, failures: [], attention },
  };
}

describe("Open Finance bank corrections", () => {
  it("shows the entry's values next to what the bank reports now", () => {
    renderUI(<OpenFinanceRunSummary run={runWith([{ ...entry, reason: "bank_entry_changed", description: "MERCADO", bank: { amountCents: 0, date: "2026-03-12" } }])} />);
    expect(screen.getByRole("status")).toHaveTextContent("1 correções do banco a conferir");
    expect(screen.getByText(/· Corrente · 2026-03-10/)).toHaveTextContent(/R\$\s*100,00/);
    expect(screen.getByText(/Valor no banco:/)).toHaveTextContent(/R\$\s*0,00/);
    expect(screen.getByText(/Data no banco:/)).toHaveTextContent("2026-03-12");
    expect(screen.getByText(/O banco alterou este lançamento depois da importação/)).toBeVisible();
  });

  it("shows only the field that changed, and none for a removed entry", () => {
    renderUI(<OpenFinanceRunSummary run={runWith([
      { ...entry, reason: "bank_entry_changed", description: "MERCADO", bank: { date: "2026-03-12" } },
      { ...entry, reason: "bank_entry_removed", description: "PADARIA" },
    ])} />);
    expect(screen.queryByText(/Valor no banco:/)).toBeNull();
    expect(screen.getAllByText(/Data no banco:/)).toHaveLength(1);
    expect(screen.getByText(/O banco não informa mais este lançamento/)).toBeVisible();
  });
});
