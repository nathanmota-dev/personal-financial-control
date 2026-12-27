import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEMO_REFERENCE_DATE } from "@/lib/demo/constants";
import type { ProjectedBalancePeriod } from "@/lib/interfaces/projected-balance";
import { parseProjectedBalanceSearchParams } from "@/lib/server/projected-balance";

function parse(params: Record<string, string>, today?: string) {
  const { startDate, endDate } = parseProjectedBalanceSearchParams(new URLSearchParams(params), today);
  return { startDate, endDate };
}

const periodEnds: Array<[string, ProjectedBalancePeriod, string | undefined]> = [
  ["2026-12-01", "next_income", undefined],
  ["2026-12-01", "end_of_month", "2026-12-31"],
  ["2026-12-31", "end_of_month", "2026-12-31"],
  ["2027-01-01", "end_of_month", "2027-01-31"],
  ["2028-02-29", "end_of_month", "2028-02-29"],
  ["2026-12-26", "next_30_days", "2027-01-24"],
  ["2026-12-26", "next_60_days", "2027-02-23"],
  ["2026-12-26", "next_90_days", "2027-03-25"],
];

describe.each([
  ["America/Sao_Paulo", 180],
  ["UTC", 0],
  ["Pacific/Kiritimati", -840],
])("projected balance start date in %s", (timeZone, offsetMinutes) => {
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

  it.each(periodEnds)("starts on %s for %s", (today, period, endDate) => {
    expect(new Date().getTimezoneOffset()).toBe(offsetMinutes);
    expect(parse({ period }, today)).toEqual({ startDate: today, endDate });
  });

  it("defaults to the finance date when the caller gives none", () => {
    expect(parse({})).toEqual({ startDate: "2026-12-01", endDate: undefined });
    expect(parse({ period: "end_of_month" })).toEqual({ startDate: "2026-12-01", endDate: "2026-12-31" });
  });

  it("defaults to the reference date in demo mode", () => {
    vi.stubEnv("DEMO_MODE", "true");
    expect(parse({}).startDate).toBe(DEMO_REFERENCE_DATE);
  });

  it("keeps explicit dates unchanged", () => {
    expect(parse({ period: "end_of_month", startDate: "2027-02-01" }, "2026-12-26"))
      .toEqual({ startDate: "2027-02-01", endDate: "2027-02-28" });
    expect(parse({ period: "custom", startDate: "2026-12-31", endDate: "2027-01-01" }, "2026-12-26"))
      .toEqual({ startDate: "2026-12-31", endDate: "2027-01-01" });
    expect(parse({ period: "custom", endDate: "2026-12-26" }, "2026-12-26"))
      .toEqual({ startDate: "2026-12-26", endDate: "2026-12-26" });
  });

  it("rejects invalid dates and ranges that end before today", () => {
    expect(() => parse({ startDate: "2026-02-30" })).toThrow(/valid calendar date/);
    expect(() => parse({ startDate: "" })).toThrow(/YYYY-MM-DD/);
    expect(() => parse({ period: "custom", endDate: "2026-12-25" }, "2026-12-26")).toThrow(/before or equal/);
  });
});
