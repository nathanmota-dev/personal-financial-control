import { afterEach, expect, it, vi } from "vitest";
import { getFinanceDefaultMonth, getFinanceToday } from "@/lib/server/runtime";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("uses the real Brazilian date in demo and regular modes", () => {
  vi.stubEnv("DEMO_MODE", "true");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
  expect(getFinanceToday()).toBe("2026-12-31");
  expect(getFinanceDefaultMonth()).toBe("2026-12");
  vi.setSystemTime(new Date("2027-01-01T03:00:00Z"));
  expect(getFinanceToday()).toBe("2027-01-01");
  expect(getFinanceDefaultMonth()).toBe("2027-01");
  vi.stubEnv("DEMO_MODE", "false");
  expect(getFinanceDefaultMonth()).toBe("2027-01");
});
