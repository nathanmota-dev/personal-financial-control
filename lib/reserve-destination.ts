import type { BankPurchase, InvestedMovement, InvestedTotalDates, ReserveDestinationRow } from "@/lib/interfaces/reserve-destination";

/** Days before the reserve was typed in which a contribution may still be missing from it: the bank can report a new position days after the movement. */
export const NEW_POSITION_LOOKBACK_DAYS = 7;
/** Days a bank may take to date the purchase of a contribution, such as one made on a weekend. */
export const PURCHASE_DATE_LAG_DAYS = 3;

/**
 * Whether a classified share still sits on top of the reserve. A reserve amount typed on or after the day
 * of the classification is a new total that already includes it.
 */
export function isShareAbsorbed(row: Pick<ReserveDestinationRow, "reserveShareCents" | "reserveClassifiedOn">, configuredOn: string | null) {
  if (row.reserveShareCents === null) return false;
  return configuredOn !== null && (row.reserveClassifiedOn === null || row.reserveClassifiedOn < configuredOn);
}

/** The part of a contribution the reserve currently counts. */
export function effectiveReserveShare(row: ReserveDestinationRow | null, configuredOn: string | null) {
  if (!row || row.type !== "investment_contribution" || row.status !== "posted" || row.reserveShareCents === null) return 0;
  if (configuredOn === null || isShareAbsorbed(row, configuredOn)) return 0;
  return Math.min(Math.max(row.reserveShareCents, 0), row.amountCents);
}

/** The reserve never goes below zero when a contribution's share is taken back. */
export function reserveAfterShareChange(reserveCents: number, deltaCents: number) {
  return Math.max(reserveCents + deltaCents, 0);
}

/** A share kept after an edit: it follows a lower amount down, and disappears when the row is no longer a posted contribution. */
export function keptReserveShare(previousShareCents: number | null, row: Pick<ReserveDestinationRow, "type" | "status" | "amountCents">) {
  if (previousShareCents === null || row.type !== "investment_contribution" || row.status !== "posted") return null;
  return Math.min(previousShareCents, row.amountCents);
}

/**
 * Yield of the positions that already existed, without the contributions that grew them. Contributions that
 * opened new positions are covered by those positions' values and are not taken out.
 */
export function yieldWithoutContributions(yieldCents: number, contributionsCents: number, newPositionsCents: number) {
  return yieldCents - Math.max(contributionsCents - newPositionsCents, 0);
}

/**
 * Bank movements the invested total does not include yet. Anything dated after the bank's latest value is missing from it.
 * Banks that open a position per contribution may report it days later, while the older positions already carry newer dates:
 * there, a contribution since `lagSince` is missing until a position with its principal shows up.
 */
export function investedOutsideTotal(rows: InvestedMovement[], purchases: BankPurchase[], { valueAsOf, lagSince }: InvestedTotalDates) {
  const known = purchases.filter(({ principalCents, purchasedOn }) => principalCents && purchasedOn);
  const since = known.length ? lagSince : valueAsOf;
  const unused = [...known];
  return rows.reduce((total, row) => {
    if (row.status !== "posted") return total;
    if (row.type === "investment_withdrawal") return row.transactionDate > valueAsOf ? total - row.amountCents : total;
    if (row.type !== "investment_contribution" || row.transactionDate <= since) return total;
    const reported = unused.findIndex(({ principalCents, purchasedOn }) => principalCents === row.amountCents && purchasedOn! >= row.transactionDate);
    if (reported < 0) return total + row.amountCents;
    unused.splice(reported, 1);
    return total;
  }, 0);
}
