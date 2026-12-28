import type { BalanceLedger } from "@/lib/interfaces/account-balance";
import type { TransactionType } from "@/lib/db/schema";

const emptyMetrics = () => ({
  postedIncomeCents: 0,
  postedExpenseCents: 0,
  postedInvestmentContributionCents: 0,
  postedInvestmentWithdrawalCents: 0,
  outgoingTransferCents: 0,
  incomingTransferCents: 0,
});

const METRIC_BY_TYPE = {
  income: "postedIncomeCents",
  expense: "postedExpenseCents",
  investment_contribution: "postedInvestmentContributionCents",
  investment_withdrawal: "postedInvestmentWithdrawalCents",
} as const satisfies Record<TransactionType, keyof ReturnType<typeof emptyMetrics>>;

/** Gross totals of each account, for detail views. The balance itself comes from `accountBalances`. */
export function accountMetrics(accountIds: string[], ledger: BalanceLedger) {
  const metrics = new Map(accountIds.map((id) => [id, emptyMetrics()]));
  for (const entry of ledger.transactions) {
    const target = metrics.get(entry.accountId);
    if (target && entry.status === "posted") target[METRIC_BY_TYPE[entry.type]] += entry.amountCents;
  }
  for (const transfer of ledger.transfers) {
    const from = metrics.get(transfer.fromAccountId);
    const to = metrics.get(transfer.toAccountId);
    if (from) from.outgoingTransferCents += transfer.amountCents;
    if (to) to.incomingTransferCents += transfer.amountCents;
  }
  return metrics;
}
