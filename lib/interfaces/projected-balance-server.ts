import type {
accounts,
creditCardBillPayments,
creditCardBills,
recurringTemplates,
transactions,
transfers,
} from "@/lib/db/schema";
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
  includeInvestments: boolean;
  includeTransfers: boolean;
};

export type ProjectedBalanceResult = ProjectionCalculationResult & {
  filters: {
    period: ProjectedBalancePeriod;
    startDate: string;
    endDate: string;
    accountIds: string[];
    creditAccountIds: string[];
    minimumReserveCents: number;
    includeCreditCard: boolean;
    includeInvestments: boolean;
    includeTransfers: boolean;
  };
};
