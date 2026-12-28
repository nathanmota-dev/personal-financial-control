import type { InvestmentHistoryPeriod } from "@/lib/interfaces/investment-history";
import type { NetWorthBill, NetWorthCards, NetWorthInvestments, NetWorthPoint } from "@/lib/interfaces/net-worth";
import { addMonthsToMonth, buildDateInMonth } from "@/lib/utils/finance-month";

const PERIOD_MONTHS: Record<InvestmentHistoryPeriod, number> = { "12m": 12, "24m": 24, all: Number.POSITIVE_INFINITY };

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function unpaidCents(bill: NetWorthBill, date: string) {
  if (bill.settledOn && bill.settledOn <= date) return 0;
  const paid = sum(bill.payments.filter((payment) => payment.date <= date).map((payment) => payment.amountCents));
  return Math.max(0, bill.totalCents - paid);
}

/**
 * What one card owed on `date`: every invoice not due yet with the purchases made until then, up to the one being formed,
 * plus the last invoice already due if it was not paid. An older one is part of the statement that came after it, so
 * counting it would double the debt.
 */
function cardInvoicesCents(accountId: string, dueDay: number, cards: NetWorthCards, date: string) {
  const lastMonth = addMonthsToMonth(date.slice(0, 7), 1);
  const bills = cards.bills.filter((bill) => bill.accountId === accountId && bill.invoiceMonth <= lastMonth);
  const entries = cards.entries.filter((entry) => entry.accountId === accountId && entry.invoiceMonth <= lastMonth);
  const purchasesOf = (month: string, isCounted: (entryDate: string) => boolean) =>
    sum(entries.filter((entry) => entry.invoiceMonth === month && isCounted(entry.date)).map((entry) => entry.amountCents));

  const lastDue = bills.filter((bill) => bill.dueDate <= date).sort((left, right) => right.dueDate.localeCompare(left.dueDate))[0];
  const ahead = bills.filter((bill) => bill.dueDate > date).map((bill) => {
    // The statement also has the purchases made after `date`, and what was left of the invoice counted apart.
    const later = Math.max(0, purchasesOf(bill.invoiceMonth, (entryDate) => entryDate > date));
    return Math.max(0, unpaidCents(bill, date) - later - (lastDue ? bill.priorBalanceCents : 0));
  });
  const billedMonths = new Set(bills.map((bill) => bill.invoiceMonth));
  const formingMonths = [...new Set(entries.map((entry) => entry.invoiceMonth))].filter((month) => !billedMonths.has(month) && buildDateInMonth(month, dueDay) > date);
  const forming = formingMonths.map((month) => Math.max(0, purchasesOf(month, (entryDate) => entryDate <= date)));
  return (lastDue ? unpaidCents(lastDue, date) : 0) + sum(ahead) + sum(forming);
}

export function openInvoicesCents(cards: NetWorthCards, date: string) {
  return sum([...cards.dueDays].map(([accountId, dueDay]) => cardInvoicesCents(accountId, dueDay, cards, date)));
}

/** Null means there is no record, which is different from having nothing invested. */
export function investmentsCents(investments: NetWorthInvestments, month: string, date: string) {
  const { hasPositions, positions, reserveAt, accountsAt, firstContributionDate } = investments;
  if (hasPositions || reserveAt) {
    const positionCents = hasPositions ? positions.get(month) ?? null : 0;
    const reserveCents = reserveAt ? reserveAt(date) : 0;
    return positionCents === null || reserveCents === null ? null : positionCents + reserveCents;
  }
  if (accountsAt) return accountsAt(date);
  return firstContributionDate && firstContributionDate <= date ? null : 0;
}

export function sliceNetWorth(points: NetWorthPoint[], period: InvestmentHistoryPeriod) {
  const months = PERIOD_MONTHS[period];
  return Number.isFinite(months) ? points.slice(-(months + 1)) : points;
}

/** Change against the month before, or null when one of them is not complete. */
export function netWorthChange(point: NetWorthPoint, previous: NetWorthPoint | undefined) {
  return point.totalCents === null || previous?.totalCents == null ? null : point.totalCents - previous.totalCents;
}
