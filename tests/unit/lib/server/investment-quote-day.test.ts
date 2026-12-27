import { afterEach, expect, it, vi } from "vitest";

import { createOperationalInvestmentAsset, getInvestmentAssetDetails, refreshInvestmentQuotes } from "@/lib/server/investment-operations";
import { createTestDatabase } from "@/tests/helpers/database";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("dates an evening quote with the same Brazilian day as its snapshot", async () => {
  const now = new Date("2026-12-31T22:30:00-03:00");
  vi.stubEnv("DEMO_MODE", "false");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  const { db, cleanup } = await createTestDatabase();
  try {
    const asset = await createOperationalInvestmentAsset({ name: "Teste", ticker: "TEST3", assetClass: "equities", instrumentType: "stock", valuationMode: "market_quote" }, db);
    expect(asset.valueAsOf).toBe("2026-12-31");

    const getQuote = vi.fn().mockResolvedValue({ symbol: "TEST3", unitPriceCents: 1500, currency: "BRL", quotedAt: now, marketState: "regular" });
    const result = await refreshInvestmentQuotes({ provider: { name: "brapi", getQuote }, now, cooldownMinutes: 0 }, db);

    expect(result).toMatchObject({ updated: 1, snapshotDate: "2026-12-31" });
    const details = await getInvestmentAssetDetails(asset.id, db);
    expect(details?.valueAsOf).toBe("2026-12-31");
    expect(details?.quotes.map((quote) => quote.quotedOn)).toEqual(["2026-12-31"]);
  } finally {
    await cleanup();
  }
});
