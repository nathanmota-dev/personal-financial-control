import type { InvestmentBenchmarkRates } from "@/lib/interfaces/investment-history";
import { createDemoCalendar } from "../calendar";

/** Illustrative monthly rates for the demo, so it never reaches the network. July is not published yet. */
export const demoBenchmarkRates = {
  cdi: {
    "2025-08": 0.0116, "2025-09": 0.0122, "2025-10": 0.0128, "2025-11": 0.0105, "2025-12": 0.0122, "2026-01": 0.0116,
    "2026-02": 0.0099, "2026-03": 0.0121, "2026-04": 0.0110, "2026-05": 0.0114, "2026-06": 0.0109,
  },
  ipca: {
    "2025-08": -0.0011, "2025-09": 0.0048, "2025-10": 0.0009, "2025-11": 0.0018, "2025-12": 0.0033, "2026-01": 0.0041,
    "2026-02": 0.0052, "2026-03": 0.0038, "2026-04": 0.0029, "2026-05": 0.0024, "2026-06": 0.0031,
  },
  ibov: {
    "2025-08": 0.0628, "2025-09": 0.0340, "2025-10": 0.0229, "2025-11": 0.0637, "2025-12": 0.0124, "2026-01": -0.0185,
    "2026-02": 0.0212, "2026-03": -0.0341, "2026-04": 0.0187, "2026-05": 0.0093, "2026-06": -0.0122, "2026-07": 0.0158,
  },
} satisfies InvestmentBenchmarkRates;

export function getDemoBenchmarkRates(currentMonth: string): InvestmentBenchmarkRates {
  const calendar = createDemoCalendar(currentMonth);
  const shift = (rates: Record<string, number>) =>
    Object.fromEntries(Object.entries(rates).map(([month, rate]) => [calendar.month(month), rate]));
  return { cdi: shift(demoBenchmarkRates.cdi), ipca: shift(demoBenchmarkRates.ipca), ibov: shift(demoBenchmarkRates.ibov) };
}
