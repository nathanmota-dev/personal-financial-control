import type { TransactionType } from "@/lib/db/schema";
import type { BalanceAccount, BalanceFilter, BalanceLedger, BalanceMovement, BalanceSource, BankBalanceCheck, BankReading } from "@/lib/interfaces/account-balance";

/** Income and withdrawals bring money into the account; expenses and contributions take it out. */
export function signedAmountCents(type: TransactionType, amountCents: number) {
  return type === "income" || type === "investment_withdrawal" ? amountCents : -amountCents;
}

export function isInvestmentType(type: TransactionType) {
  return type === "investment_contribution" || type === "investment_withdrawal";
}

/**
 * The only balance rule of the app: initial balance, plus what came in, minus what went out, with transfers on both sides.
 * Only posted entries count. Movements of accounts that were not given are ignored.
 */
export function accountBalances(accounts: readonly BalanceAccount[], ledger: BalanceLedger, isCounted: BalanceFilter = () => true) {
  const balances = new Map(accounts.map((account) => [account.id, account.initialBalanceCents]));
  const add = (movement: BalanceMovement, amountCents: number) => {
    const balance = balances.get(movement.accountId);
    if (balance !== undefined && isCounted(movement)) balances.set(movement.accountId, balance + amountCents);
  };
  for (const entry of ledger.transactions) {
    if (entry.status !== "posted") continue;
    const isFromBank = entry.importFingerprint?.startsWith("pluggy:") ?? false;
    add({ accountId: entry.accountId, date: entry.transactionDate, createdAt: entry.createdAt, isFromBank, isInvestment: isInvestmentType(entry.type) }, signedAmountCents(entry.type, entry.amountCents));
  }
  for (const transfer of ledger.transfers) {
    const movement = { date: transfer.transferDate, createdAt: transfer.createdAt, isFromBank: false, isInvestment: false };
    add({ ...movement, accountId: transfer.fromAccountId }, -transfer.amountCents);
    add({ ...movement, accountId: transfer.toAccountId }, transfer.amountCents);
  }
  return balances;
}

/**
 * Whether the bank already had this movement when it reported the balance. On the day of the reading, an entry the user
 * typed after the app stored it is later than the reading; an entry that came from the bank is part of it.
 */
export function isCoveredByReading(movement: BalanceMovement, reading: BankReading) {
  if (movement.date !== reading.day) return movement.date < reading.day;
  return movement.isFromBank || movement.createdAt.getTime() <= reading.savedAt.getTime();
}

/** Compares each account with its bank reading. Accounts without one are left out, so nothing shows a false zero. */
export function checkBankBalances(accounts: readonly BalanceAccount[], ledger: BalanceLedger, readings: ReadonlyMap<string, BankReading>) {
  const read = accounts.filter((account) => readings.has(account.id));
  const balances = accountBalances(read, ledger, (movement) => isCoveredByReading(movement, readings.get(movement.accountId)!));
  return new Map(read.map((account): [string, BankBalanceCheck] => {
    const reading = readings.get(account.id)!;
    const appCents = balances.get(account.id)!;
    return [account.id, { bankCents: reading.balanceCents, appCents, differenceCents: reading.balanceCents - appCents, collectedAt: reading.collectedAt.toISOString() }];
  }));
}

/**
 * Accounts whose starting point is what the bank says. Adding the difference to the initial balance keeps every later entry
 * on top of the reading, exactly once, for any date.
 */
export function anchorToBank<T extends BalanceAccount>(accounts: readonly T[], checks: ReadonlyMap<string, BankBalanceCheck>): T[] {
  return accounts.map((account) => ({ ...account, initialBalanceCents: account.initialBalanceCents + (checks.get(account.id)?.differenceCents ?? 0) }));
}

export function sumBalances(balances: ReadonlyMap<string, number>) {
  return [...balances.values()].reduce((total, balance) => total + balance, 0);
}

export function describeBalanceSource(accounts: readonly BalanceAccount[], checks: ReadonlyMap<string, BankBalanceCheck>): BalanceSource {
  const dates = accounts.flatMap((account) => checks.get(account.id)?.collectedAt ?? []).sort();
  return { accountCount: accounts.length, bankAccountCount: dates.length, collectedAt: dates[0] ?? null };
}
