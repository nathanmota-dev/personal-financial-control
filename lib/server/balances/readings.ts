import { and, eq, inArray, or } from "drizzle-orm";

import { anchorToBank, checkBankBalances } from "@/lib/account-balance";
import type { AppDb } from "@/lib/db";
import type { FinanceDatabase } from "@/lib/interfaces/database";
import { transactions, transfers } from "@/lib/db/schema";
import type { BalanceAccount, BalanceLedger, BankReading } from "@/lib/interfaces/account-balance";
import { financeDayOf } from "@/lib/utils/finance-date";

/** Every posted movement of the accounts. */
export async function readBalanceLedger(db: FinanceDatabase, accountIds: string[]): Promise<BalanceLedger> {
  if (!accountIds.length) return { transactions: [], transfers: [] };
  const [transactionRows, transferRows] = await Promise.all([
    db.query.transactions.findMany({ where: and(inArray(transactions.accountId, accountIds), eq(transactions.status, "posted")) }),
    db.query.transfers.findMany({ where: or(inArray(transfers.fromAccountId, accountIds), inArray(transfers.toAccountId, accountIds)) }),
  ]);
  return { transactions: transactionRows, transfers: transferRows };
}

/**
 * Last bank reading of each app account. When several bank accounts feed the same one, their balances are summed,
 * the oldest reading gives the date, and one that was never read leaves the account without a reading.
 */
export async function readBankReadings(db: AppDb): Promise<Map<string, BankReading>> {
  const links = (await db.query.pluggyAccountLinks.findMany()).filter((link) => link.isEnabled && link.kind === "bank");
  const readings = new Map<string, BankReading>();
  for (const accountId of new Set(links.map((link) => link.accountId))) {
    const group = links.filter((link) => link.accountId === accountId);
    if (group.some((link) => link.balanceCents === null || !link.balanceCollectedAt || !link.balanceSavedAt)) continue;
    const [oldest] = [...group].sort((left, right) => left.balanceCollectedAt!.getTime() - right.balanceCollectedAt!.getTime());
    readings.set(accountId, {
      balanceCents: group.reduce((total, link) => total + link.balanceCents!, 0),
      collectedAt: oldest.balanceCollectedAt!,
      savedAt: oldest.balanceSavedAt!,
      day: financeDayOf(oldest.balanceCollectedAt!),
    });
  }
  return readings;
}

/** The accounts anchored to their bank readings, with the ledger that explains them. Shared by every view of the money available. */
export async function readAnchoredAccounts<T extends BalanceAccount>(db: AppDb, accounts: readonly T[]) {
  const [ledger, readings] = await Promise.all([readBalanceLedger(db, accounts.map((account) => account.id)), readBankReadings(db)]);
  const checks = checkBankBalances(accounts, ledger, readings);
  return { accounts: anchorToBank(accounts, checks), ledger, checks };
}
