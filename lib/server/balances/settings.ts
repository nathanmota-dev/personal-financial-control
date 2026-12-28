import { checkBankBalances } from "@/lib/account-balance";
import { getFinanceDatabase, type AppDb } from "@/lib/db";
import type { AccountBankInfo } from "@/lib/interfaces/account-balance";
import { getOtherOwnAccountId } from "@/lib/server/balances/own-accounts";
import { readBalanceLedger, readBankReadings } from "@/lib/server/balances/readings";

/** What Settings says about the bank side of each account. Accounts without anything to say are left out. */
export async function readAccountBankInfo(database?: AppDb): Promise<Record<string, AccountBankInfo>> {
  const db = database ?? await getFinanceDatabase();
  const [accounts, links, readings, otherOwnAccountId] = await Promise.all([
    db.query.accounts.findMany(),
    db.query.pluggyAccountLinks.findMany(),
    readBankReadings(db),
    getOtherOwnAccountId(db),
  ]);
  const linkedIds = new Set(links.filter((link) => link.isEnabled && link.kind === "bank").map((link) => link.accountId));
  const read = accounts.filter((account) => readings.has(account.id));
  const checks = checkBankBalances(read, await readBalanceLedger(db, read.map((account) => account.id)), readings);
  return Object.fromEntries(accounts
    .filter((account) => linkedIds.has(account.id) || account.id === otherOwnAccountId)
    .map((account): [string, AccountBankInfo] => [account.id, {
      isLinked: linkedIds.has(account.id),
      check: checks.get(account.id) ?? null,
      isTransferDestination: account.id === otherOwnAccountId,
    }]));
}
