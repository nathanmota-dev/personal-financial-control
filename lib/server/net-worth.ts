import { inArray } from "drizzle-orm";

import { accountBalances, describeBalanceSource, isInvestmentType, sumBalances } from "@/lib/account-balance";
import { getFinanceDatabase, type AppDb } from "@/lib/db";
import { creditCardBills, creditCardCharges, transactions } from "@/lib/db/schema";
import type { NetWorthCards, NetWorthHistory, NetWorthInvestments, NetWorthPoint } from "@/lib/interfaces/net-worth";
import type { ProjectedBalanceAccountRow } from "@/lib/interfaces/projected-balance-server";
import { buildInvestmentHistory, listHistoryMonths } from "@/lib/investment-history";
import { calculateInvestmentBalance } from "@/lib/investment-projection";
import { investmentsCents, openInvoicesCents } from "@/lib/net-worth";
import { getOtherOwnAccountId } from "@/lib/server/balances/own-accounts";
import { readAnchoredAccounts } from "@/lib/server/balances/readings";
import { listReserveHoldingIds } from "@/lib/server/investment-operations/queries";
import { isBankReserveMode } from "@/lib/server/investments/bank-reserve";
import { toInvestmentMovement } from "@/lib/server/investments/projection";
import { endOfMonth, projectableAccountTypes } from "@/lib/server/projected-balance/filters";
import { getFinanceToday } from "@/lib/server/runtime";

const MAX_MONTHS = 120;

/** An archived account keeps its past, unless money was left in it: the app leaves that out of every total. */
async function readMoneyAccounts(db: AppDb, rows: ProjectedBalanceAccountRow[], today: string) {
  const otherOwnAccountId = await getOtherOwnAccountId(db);
  const candidates = rows.filter((account) => projectableAccountTypes.has(account.type) && account.id !== otherOwnAccountId);
  const { accounts, ledger, checks } = await readAnchoredAccounts(db, candidates);
  const current = accountBalances(accounts, ledger, ({ date }) => date <= today);
  const included = accounts.filter((account) => !account.isArchived || current.get(account.id) === 0);
  return {
    hasAccounts: included.length > 0,
    ledger,
    source: describeBalanceSource(included.filter((account) => !account.isArchived), checks),
    balanceAt: (endDate: string) => sumBalances(accountBalances(included, ledger, ({ date }) => date <= endDate)),
  };
}

async function readInvestmentAccounts(db: AppDb, rows: ProjectedBalanceAccountRow[]) {
  const selected = rows.filter((account) => account.type === "investment" && !account.isArchived);
  if (!selected.length) return null;
  const { accounts, ledger } = await readAnchoredAccounts(db, selected);
  return (endDate: string) => sumBalances(accountBalances(accounts, ledger, ({ date }) => date <= endDate));
}

/**
 * The positions already hold what the investment accounts and, with linked positions, the reserve would repeat.
 * Without linked positions the reserve is the manual checkpoint, and the positions allocated to it stay out.
 */
async function readInvestments(db: AppDb, rows: ProjectedBalanceAccountRow[], today: string): Promise<NetWorthInvestments> {
  const [allHoldings, snapshots, portfolio, movements, accountsAt] = await Promise.all([
    db.query.investmentHoldings.findMany(),
    db.query.investmentPositionSnapshots.findMany(),
    db.query.investmentPortfolio.findFirst(),
    db.query.transactions.findMany({ where: inArray(transactions.type, ["investment_contribution", "investment_withdrawal"]) }),
    readInvestmentAccounts(db, rows),
  ]);
  const active = allHoldings.filter((holding) => !holding.isArchived);
  const reserveIds = await listReserveHoldingIds(db, active);
  const holdings = allHoldings.filter((holding) => !reserveIds.has(holding.id));
  const { points } = buildInvestmentHistory({ holdings, snapshots: snapshots.filter((row) => !reserveIds.has(row.holdingId)), operations: [], transactions: [], today });
  const positions = new Map(points.map((point) => [point.month, point.valueCents]));
  positions.set(today.slice(0, 7), holdings.filter((holding) => !holding.isArchived).reduce((total, holding) => total + holding.currentValueCents, 0));
  const posted = movements.filter((row) => row.status === "posted" && isInvestmentType(row.type));
  const manualReserve = portfolio && !isBankReserveMode(active) ? portfolio : null;
  const reserveMovements = manualReserve ? posted.filter((row) => !row.isIncludedInInvestmentCheckpoint && row.transactionDate >= manualReserve.checkpointDate) : [];
  return {
    positions,
    hasPositions: holdings.length > 0,
    reserveAt: manualReserve && ((date) => date < manualReserve.checkpointDate ? null : calculateInvestmentBalance({
      checkpointBalanceCents: manualReserve.checkpointBalanceCents,
      checkpointDate: manualReserve.checkpointDate,
      expectedMonthlyRateBps: manualReserve.expectedMonthlyRateBps,
      asOfDate: date,
      movements: reserveMovements.filter((row) => row.transactionDate <= date).map((row) => toInvestmentMovement(row)),
    }).balanceCents),
    accountsAt,
    firstContributionDate: posted.map((row) => row.transactionDate).sort()[0] ?? null,
  };
}

async function readCards(db: AppDb, rows: ProjectedBalanceAccountRow[]): Promise<NetWorthCards> {
  const cards = rows.filter((account) => account.type === "credit" && !account.isArchived);
  const ids = cards.map((card) => card.id);
  if (!ids.length) return { dueDays: new Map(), bills: [], entries: [] };
  const [bills, charges, legacy] = await Promise.all([
    db.query.creditCardBills.findMany({ where: inArray(creditCardBills.accountId, ids), with: { payments: { with: { transaction: true } } } }),
    db.query.creditCardCharges.findMany({ where: inArray(creditCardCharges.accountId, ids), with: { installments: true } }),
    db.query.transactions.findMany({ where: inArray(transactions.accountId, ids) }),
  ]);
  return {
    dueDays: new Map(cards.map((card) => [card.id, card.creditDueDay])),
    bills: bills.map((bill) => {
      const settlements = bill.payments.filter((payment) => payment.kind === "settlement");
      return {
        accountId: bill.accountId, invoiceMonth: bill.invoiceMonth, dueDate: bill.dueDate, totalCents: bill.statementTotalCents, priorBalanceCents: bill.priorBalanceCents,
        settledOn: bill.status === "paid" ? [bill.paidAt ?? bill.dueDate, ...settlements.map((payment) => payment.transaction.transactionDate)].sort().at(-1)! : null,
        payments: settlements.filter((payment) => payment.transaction.status === "posted").map((payment) => ({ date: payment.transaction.transactionDate, amountCents: payment.amountCents })),
      };
    }),
    entries: [
      ...charges.flatMap((charge) => charge.installments.map((part) => ({ accountId: charge.accountId, invoiceMonth: part.invoiceMonth, date: charge.purchaseDate, amountCents: part.amountCents }))),
      ...legacy.filter((row) => row.type === "expense" && row.status !== "cancelled").map((row) => ({ accountId: row.accountId, invoiceMonth: row.competenceMonth, date: row.transactionDate, amountCents: row.amountCents })),
    ],
  };
}

/** Accounts plus investments minus open invoices at the end of each month, from the first entry to today. */
export async function getNetWorthHistory(database?: AppDb): Promise<NetWorthHistory> {
  const db = database ?? await getFinanceDatabase();
  const today = getFinanceToday();
  const todayMonth = today.slice(0, 7);
  const rows = await db.query.accounts.findMany();
  const [money, investments, cards] = await Promise.all([readMoneyAccounts(db, rows, today), readInvestments(db, rows, today), readCards(db, rows)]);
  const hasAnything = money.hasAccounts || investments.hasPositions || investments.reserveAt || investments.accountsAt || cards.dueDays.size;
  if (!hasAnything) return { points: [], source: money.source };
  const dates = [...money.ledger.transactions.map((row) => row.transactionDate), ...money.ledger.transfers.map((row) => row.transferDate), ...cards.entries.map((entry) => entry.date)];
  const firstMonth = dates.filter((date) => date <= today).sort()[0]?.slice(0, 7) ?? todayMonth;
  const points = listHistoryMonths(firstMonth, todayMonth).slice(-MAX_MONTHS).map((month): NetWorthPoint => {
    const endDate = month === todayMonth ? today : endOfMonth(`${month}-01`);
    const accountsCents = money.balanceAt(endDate);
    const invested = investmentsCents(investments, month, endDate);
    const invoicesCents = openInvoicesCents(cards, endDate);
    return { month, endDate, accountsCents, investmentsCents: invested, invoicesCents, totalCents: invested === null ? null : accountsCents + invested - invoicesCents };
  });
  return { points, source: money.source };
}
