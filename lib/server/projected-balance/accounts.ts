import { accountBalances,describeBalanceSource,sumBalances } from "@/lib/account-balance";
import type { AppDb } from "@/lib/db";
import type {
ProjectedBalanceAccountRow
} from "@/lib/interfaces/projected-balance-server";
import { getOtherOwnAccountId } from "@/lib/server/balances/own-accounts";
import { readAnchoredAccounts } from "@/lib/server/balances/readings";
import { invariant } from "@/lib/server/errors";
import { projectableAccountTypes } from "./filters";

export function ensureProjectableAccount(
  account: ProjectedBalanceAccountRow,
  requestedId?: string
) {
  invariant(!account.isArchived, "ACCOUNT_ARCHIVED", "Account is archived.");
  invariant(
    projectableAccountTypes.has(account.type),
    "ACCOUNT_TYPE_NOT_PROJECTABLE",
    requestedId
      ? "accountId must reference a checking, savings, or cash account."
      : "Only checking, savings, and cash accounts are included in projections."
  );
}

export function accountIdSet(accountsToProject: ProjectedBalanceAccountRow[]) {
  return new Set(accountsToProject.map((account) => account.id));
}

/**
 * Accounts of a projection that names none: checking and cash, the money available to pay bills. The reserve (savings) only
 * enters when asked for, or when there is nothing else to project. "Outras contas próprias" never enters by itself.
 */
export function defaultProjectionAccounts(
  accounts: ProjectedBalanceAccountRow[],
  otherOwnAccountId: string | null,
  includeSavings = false
) {
  const eligible = accounts.filter(
    (account) =>
      !account.isArchived && account.id !== otherOwnAccountId && projectableAccountTypes.has(account.type)
  );
  const available = eligible.filter((account) => account.type !== "savings");

  return includeSavings || !available.length ? eligible : available;
}

export async function resolveProjectionAccounts(
  db: AppDb,
  requestedAccountIds: string[],
  requestedCreditAccountIds: string[],
  options: { includeSavings?: boolean } = {}
) {
  const [allAccounts, otherOwnAccountId] = await Promise.all([
    db.query.accounts.findMany(),
    getOtherOwnAccountId(db),
  ]);
  const accountsById = new Map(allAccounts.map((account) => [account.id, account]));

  const selectedAccounts = requestedAccountIds.length
    ? requestedAccountIds.map((id) => {
        const account = accountsById.get(id);
        invariant(account, "ACCOUNT_NOT_FOUND", "Projection account does not exist.", 404);
        ensureProjectableAccount(account, id);
        return account;
      })
    : defaultProjectionAccounts(allAccounts, otherOwnAccountId, options.includeSavings);

  const selectedCreditAccounts = requestedCreditAccountIds.length
    ? requestedCreditAccountIds.map((id) => {
        const account = accountsById.get(id);
        invariant(account, "ACCOUNT_NOT_FOUND", "Credit card account does not exist.", 404);
        invariant(!account.isArchived, "ACCOUNT_ARCHIVED", "Credit card account is archived.");
        invariant(
          account.type === "credit",
          "ACCOUNT_TYPE_NOT_CREDIT",
          "creditAccountId must reference a credit account."
        );
        return account;
      })
    : requestedAccountIds.length
      ? []
      : allAccounts.filter((account) => !account.isArchived && account.type === "credit");

  return {
    selectedAccounts,
    selectedCreditAccounts,
  };
}

/**
 * Balance before `startDate` and today's balance, both starting from what the bank reported when there is a reading.
 * An investment movement dated after today is only a plan, so it stays out unless the projection includes them.
 */
export async function readProjectionBalances(
  db: AppDb,
  { startDate, today, includeInvestments }: { startDate: string; today: string; includeInvestments: boolean },
  selectedAccounts: ProjectedBalanceAccountRow[]
) {
  const { accounts, ledger, checks } = await readAnchoredAccounts(db, selectedAccounts);
  const balanceWhile = (isWithin: (date: string) => boolean) =>
    sumBalances(
      accountBalances(
        accounts,
        ledger,
        ({ date, isInvestment }) => isWithin(date) && (includeInvestments || !isInvestment || date <= today)
      )
    );

  return {
    initialBalanceCents: balanceWhile((date) => date < startDate),
    currentBalanceCents: balanceWhile((date) => date <= today),
    balanceSource: describeBalanceSource(selectedAccounts, checks),
  };
}
