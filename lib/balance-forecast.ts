import type { OpenBalanceForecast } from "@/lib/interfaces/balance-forecast";
import type { ProjectionEvent } from "@/lib/interfaces/projected-balance";
import type { ProjectedBalanceResult } from "@/lib/interfaces/projected-balance-server";
import { isSettledEvent } from "@/lib/projected-balance";

/** A recurring expense, whether the app only expects it or already created its pending entry. */
export function isBillEvent(event: ProjectionEvent) {
  return event.type === "expense" && Boolean(event.metadata?.templateId);
}

/** Splits a projection that starts today into the parts of the forecast, so both always end in the same number. */
export function summarizeBalanceForecast(projection: ProjectedBalanceResult, today: string): OpenBalanceForecast {
  const parts = { incomeCents: 0, billsCents: 0, invoicesCents: 0, otherCents: 0 };
  for (const event of projection.daily.flatMap((day) => day.events)) {
    if (isSettledEvent(event, today)) continue;
    if (event.type === "income") parts.incomeCents += event.amountCents;
    else if (event.type === "credit_card") parts.invoicesCents += event.amountCents;
    else if (isBillEvent(event)) parts.billsCents += event.amountCents;
    else parts.otherCents += event.netImpactCents;
  }
  return {
    state: "open",
    today,
    endDate: projection.summary.endDate,
    currentCents: projection.summary.currentBalanceCents,
    ...parts,
    finalCents: projection.summary.finalProjectedBalanceCents,
    excludedInvestmentCents: projection.excludedInvestmentCents,
    source: projection.balanceSource,
  };
}
