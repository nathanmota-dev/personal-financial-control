import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Page from "@/app/(finance)/projected-balance/page";
import { getProjectedBalance } from "@/lib/server/projected-balance";
import { renderUI } from "@/tests/frontend/helpers";

describe.each(["America/Sao_Paulo", "UTC"])("projection page start date in %s", (timeZone) => {
  beforeEach(() => {
    vi.stubEnv("TZ", timeZone);
    vi.stubEnv("DEMO_MODE", "false");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T15:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("starts the period today, on the first day of the month", async () => {
    renderUI(await Page({ searchParams: Promise.resolve({ period: "end_of_month" }) }));
    expect(getProjectedBalance).toHaveBeenLastCalledWith(
      expect.objectContaining({ startDate: "2026-12-01", endDate: "2026-12-31" }),
    );
    expect(screen.getByRole("button", { name: /Selecionar data inicial: 01/ })).toBeVisible();
  });

  it("falls back to today when the filters are invalid", async () => {
    renderUI(await Page({ searchParams: Promise.resolve({ startDate: "2026-02-30" }) }));
    expect(screen.getByRole("button", { name: /Selecionar data inicial: 01/ })).toBeVisible();
    expect(screen.getByText(/Não foi possível calcular a projeção/)).toBeVisible();
  });
});
