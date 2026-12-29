import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildIsoDate, emptyGoalForm } from "@/components/finance/goals/goals-utils";
import { getDefaultMonth } from "@/lib/finance-ui";
import { pluggyToday } from "@/lib/pluggy-ui";
import { getFinanceDefaultMonth, getFinanceToday } from "@/lib/server/runtime";
import { reserveConfiguredOn } from "@/lib/server/investments/reserve-withdrawals";
import { emptyAllocationForm } from "@/lib/utils/components/investment-portfolio-view";
import { financeDayOf, todayCalendarDate, todayDate } from "@/lib/utils/finance-date";

const instants = [
  ["just before 21:00", "2026-12-30T20:59:59-03:00", "2026-12-30"],
  ["at 21:00, when UTC changes day", "2026-12-30T21:00:00-03:00", "2026-12-30"],
  ["on the last evening of a month", "2026-11-30T22:30:00-03:00", "2026-11-30"],
  ["on the last evening of the year", "2026-12-31T22:30:00-03:00", "2026-12-31"],
  ["just before midnight", "2026-12-31T23:59:59-03:00", "2026-12-31"],
  ["at midnight", "2027-01-01T00:00:00-03:00", "2027-01-01"],
  ["on the evening before a leap day", "2028-02-28T22:30:00-03:00", "2028-02-28"],
  ["on the evening of a leap day", "2028-02-29T22:30:00-03:00", "2028-02-29"],
] as const;

describe.each(["UTC", "America/Sao_Paulo", "Pacific/Kiritimati", "America/Los_Angeles"])("finance today with TZ=%s", (timeZone) => {
  beforeEach(() => {
    vi.stubEnv("TZ", timeZone);
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("DATABASE_URL", "file:test.db");
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each(instants)("uses the Brazilian calendar %s", (_label, instant, day) => {
    vi.setSystemTime(new Date(instant));
    const month = day.slice(0, 7);

    expect(financeDayOf(new Date(instant))).toBe(day);
    expect([getFinanceToday(), todayDate(), pluggyToday(), buildIsoDate()]).toEqual([day, day, day, day]);
    expect([getFinanceDefaultMonth(), getDefaultMonth(), emptyGoalForm().targetDate]).toEqual([month, month, month]);
    expect(emptyAllocationForm({ holdings: [], purposes: [] } as never).allocatedOn).toBe(day);

    const calendarDate = todayCalendarDate();
    expect([calendarDate.getFullYear(), calendarDate.getMonth() + 1, calendarDate.getDate()]).toEqual(day.split("-").map(Number));
  });

  it("uses the Brazilian date in demo mode", () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.setSystemTime(new Date("2026-12-31T22:30:00-03:00"));
    expect([getFinanceToday(), getFinanceDefaultMonth()]).toEqual(["2026-12-31", "2026-12"]);
  });

  it("dates a reserve without a stored date by the Brazilian day of its last update", () => {
    const updatedAt = new Date("2026-12-31T22:30:00-03:00");
    expect(reserveConfiguredOn({ reserveConfiguredOn: null, updatedAt } as never)).toBe("2026-12-31");
    expect(reserveConfiguredOn({ reserveConfiguredOn: "2026-07-01", updatedAt } as never)).toBe("2026-07-01");
  });
});
