import type {
accounts,
creditCardBillPayments,
creditCardBills,
recurringTemplates,
transactions,
transfers,
} from "@/lib/db/schema";
import type { BalanceSource } from "@/lib/interfaces/account-balance";
import type {
ProjectedBalancePeriod,
ProjectionCalculationResult,
} from "@/lib/interfaces/projected-balance";

export type ProjectedBalanceAccountRow = typeof accounts.$inferSelect;

export type ProjectedBalanceTransactionRow = typeof transactions.$inferSelect & {
  account: ProjectedBalanceAccountRow | null;
  category: { id: string; name: string; group: string } | null;
};

export type ProjectedBalanceRecurringTemplateRow =
  typeof recurringTemplates.$inferSelect & {
    account: ProjectedBalanceAccountRow | null;
    category: { id: string; name: string; group: string } | null;
  };

export type ProjectedBalanceTransferRow = typeof transfers.$inferSelect & {
  fromAccount: ProjectedBalanceAccountRow | null;
  toAccount: ProjectedBalanceAccountRow | null;
};

export type ProjectedBalanceCardBillRow = typeof creditCardBills.$inferSelect & {
  payments: Array<
    typeof creditCardBillPayments.$inferSelect & { transaction: typeof transactions.$inferSelect }
  >;
};

export type ProjectedInvoice = {
  accountId: string;
  month: string;
  dueDate: string;
  amountCents: number;
  /** Purchases behind an estimate; a stored bill has none. */
  entryCount?: number;
};

export type ProjectedBalanceRequest = {
  period: ProjectedBalancePeriod;
  startDate: string;
  endDate?: string;
  accountIds: string[];
  creditAccountIds: string[];
  minimumReserveCents: number;
  includeCreditCard: boolean;
  /** Contributions and withdrawals still to happen. What already moved is part of the balance either way. */
  includeInvestments: boolean;
  /** Adds the reserve (savings accounts) to the default accounts. Ignored when `accountIds` names them. */
  includeSavings?: boolean;
  includeTransfers: boolean;
  /** Splits what already happened from what is still expected. Defaults to `startDate`. */
  today?: string;
};

export type ProjectedBalanceResult = ProjectionCalculationResult & {
  /** Contributions minus withdrawals scheduled in the period and left out by `includeInvestments`. */
  excludedInvestmentCents: number;
  balanceSource: BalanceSource;
  filters: {
    period: ProjectedBalancePeriod;
    startDate: string;
    endDate: string;
    accountIds: string[];
    creditAccountIds: string[];
    minimumReserveCents: number;
    includeCreditCard: boolean;
    includeInvestments: boolean;
    includeSavings: boolean;
    includeTransfers: boolean;
  };
};
