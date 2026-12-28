import type { NetWorthHistory } from "@/lib/interfaces/net-worth";

export const netWorthFixture: NetWorthHistory = {
  source: { accountCount: 2, bankAccountCount: 1, collectedAt: "2026-07-16T12:00:00.000Z" },
  points: [
    { month: "2026-05", endDate: "2026-05-31", accountsCents: 500_000, investmentsCents: null, invoicesCents: 80_000, totalCents: null },
    { month: "2026-06", endDate: "2026-06-30", accountsCents: 520_000, investmentsCents: 1_000_000, invoicesCents: 100_000, totalCents: 1_420_000 },
    { month: "2026-07", endDate: "2026-07-16", accountsCents: 480_000, investmentsCents: 1_050_000, invoicesCents: 90_000, totalCents: 1_440_000 },
  ],
};
