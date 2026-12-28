import { accountBalances, sumBalances } from "@/lib/account-balance";
import { summarizeBalanceForecast } from "@/lib/balance-forecast";
import type { AppDb } from "@/lib/db";
import type { BalanceForecast } from "@/lib/interfaces/balance-forecast";
import { readAnchoredAccounts } from "@/lib/server/balances/readings";
import { getProjectedBalance, projectionDefaults } from "@/lib/server/projected-balance";
import { resolveProjectionAccounts } from "@/lib/server/projected-balance/accounts";
import { daysBetweenInclusive, endOfMonth, MAX_PROJECTION_DAYS } from "@/lib/server/projected-balance/filters";

async function readClosedMonth(endDate: string, db: AppDb): Promise<BalanceForecast> {
  const { selectedAccounts } = await resolveProjectionAccounts(db, [], []);
  if (!selectedAccounts.length) return { state: "no_accounts", endDate };
  const { accounts, ledger } = await readAnchoredAccounts(db, selectedAccounts);
  const hasHistory = ledger.transactions.some((row) => row.transactionDate <= endDate) || ledger.transfers.some((row) => row.transferDate <= endDate);
  if (!hasHistory) return { state: "no_history", endDate };
  return { state: "closed", endDate, balanceCents: sumBalances(accountBalances(accounts, ledger, ({ date }) => date <= endDate)) };
}

/**
 * Balance at the end of `month`: the projection from today for the current and the coming months, and the balance the
 * entries lead to for a month that is over.
 */
export async function getBalanceForecast(month: string, today: string, db: AppDb): Promise<BalanceForecast> {
  const endDate = endOfMonth(`${month}-01`);
  if (month < today.slice(0, 7)) return readClosedMonth(endDate, db);
  if (daysBetweenInclusive(today, endDate) > MAX_PROJECTION_DAYS) return { state: "too_far", endDate };
  const projection = await getProjectedBalance({ ...projectionDefaults, period: "custom", startDate: today, endDate, today }, db);
  if (!projection.filters.accountIds.length) return { state: "no_accounts", endDate };
  return summarizeBalanceForecast(projection, today);
}
