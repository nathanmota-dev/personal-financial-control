import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ProjectedBalanceFilterState } from "@/app/interfaces/projected-balance";
import { ProjectionFilters } from "@/components/finance/projected-balance-components/filters";
import { ProjectionFiltersUpdateFilters } from "@/lib/utils/component-actions/filters-update-filters";
import { renderUI } from "@/tests/frontend/helpers";

const filters: ProjectedBalanceFilterState = {
  period: "next_income", startDate: "2026-07-16", endDate: "2026-07-31", minimumReserveCents: 0,
  includeCreditCard: true, includeInvestments: false, includeSavings: false, includeTransfers: true,
};
const urlFor = (next: Partial<ProjectedBalanceFilterState>) => {
  const replace = vi.fn();
  ProjectionFiltersUpdateFilters({ filters, startTransition: (run: () => void) => run(), router: { replace }, pathname: "/projected-balance" } as never, next);
  return replace.mock.calls[0][0] as string;
};

describe("projection filters", () => {
  it("leaves the reserve and the investments out unless the user turns them on", () => {
    expect(urlFor({})).not.toMatch(/includeSavings|includeInvestments/);
    expect(urlFor({ includeSavings: true })).toContain("includeSavings=true");
    expect(urlFor({ includeInvestments: true })).toContain("includeInvestments=true");
    expect(urlFor({ includeSavings: true, accountId: "a" })).not.toContain("includeSavings");
  });

  it("offers the reserve only when there is a savings account", () => {
    const checking = { id: "a", name: "Conta", type: "checking" as const, currentBalanceCents: 0 };
    renderUI(<ProjectionFilters accounts={[checking]} creditAccounts={[]} filters={filters} />);
    expect(screen.getByText("Nenhuma conta poupança")).toBeVisible();
    expect(screen.getByRole("switch", { name: /Reserva/ })).toBeDisabled();
    expect(screen.getByRole("switch", { name: /Investimentos/ })).not.toBeChecked();
  });
});
