import type {
AccountType,
CategoryGroup,
TransactionStatus,
TransactionType,
} from "@/lib/db/schema";
import type { CategoryScope } from "@/lib/interfaces/category-scope";
import type { InvestmentReductionSelection } from "@/lib/interfaces/investment-reconciliation";
import type {
TransactionFundingLink,
TransactionFundingSource,
} from "@/lib/interfaces/transaction-funding";
import type { ReactNode } from "react";
import type { TransactionDialogDiv3Props } from "@/lib/interfaces/render/transaction-dialog-transaction-dialog-div3";
import type { FinanceCommandIntent } from "@/lib/interfaces/finance-command";

export type { TransactionFundingLink,TransactionFundingSource } from "@/lib/interfaces/transaction-funding";

export type TransactionMutationPayload = {
  accountId: string;
  categoryId: string | null;
  categoryScope?: CategoryScope;
  refundCategoryId?: string | null;
  type: TransactionType;
  status: TransactionStatus;
  amountCents: number;
  transactionDate: string;
  competenceMonth: string;
  description: string;
  notes: string;
  fundingSource?: TransactionFundingSource;
  sourceSelections?: InvestmentReductionSelection[];
};

export type TransactionAccountOption = {
  id: string;
  name: string;
  type: AccountType;
  currentBalanceCents: number;
};

export type TransactionCategoryOption = {
  id: string;
  name: string;
  group: CategoryGroup;
};

export type TransactionRow = {
  id: string;
  accountId: string;
  categoryId: string | null;
  recurringTemplateId: string | null;
  type: TransactionType;
  status: TransactionStatus;
  amountCents: number;
  transactionDate: string;
  competenceMonth: string;
  description: string;
  notes?: string | null;
  fundingSource: TransactionFundingSource;
  fundingLink: TransactionFundingLink | null;
  isGeneratedByFunding: boolean;
  account: { id: string; name: string } | null;
  category: { id: string; name: string; group: CategoryGroup } | null;
  /** The expense category that an income entry gives back. */
  refundCategoryId?: string | null;
  refundCategory?: { id: string; name: string } | null;
  importFingerprint?: string | null;
  /** `pending` on a bank contribution that waits for its reserve destination. */
  investmentOrigin?: "reserve" | "portfolio" | "pending" | null;
  reserveShareCents?: number | null;
};

export type TransferRow = {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amountCents: number;
  transferDate: string;
  competenceMonth: string;
  description: string;
  fromAccount: { id: string; name: string } | null;
  toAccount: { id: string; name: string } | null;
};

export type TransactionFilters = {
  month: string;
  accountId?: string;
  categoryId?: string;
  uncategorized?: boolean;
  status?: string;
  type?: string;
  section?: string;
  search?: string;
};

export type TransactionsViewProps = {
  accounts: TransactionAccountOption[];
  categories: TransactionCategoryOption[];
  transactions: TransactionRow[];
  transfers: TransferRow[];
  filters: TransactionFilters;
  loadError?: boolean;
};

export type FilterSelectOption = {
  value: string;
  label: string;
};

export type TransactionFiltersProps = {
  accounts: TransactionAccountOption[];
  categories: TransactionCategoryOption[];
  filters: TransactionFilters;
};

export type FilterSelectProps = {
  value?: string;
  emptyLabel: string;
  options: FilterSelectOption[];
  onValueChange: (value?: string) => void;
};

export type TransactionDialogProps = {
  accounts: TransactionAccountOption[];
  categories: TransactionCategoryOption[];
  month: string;
  transaction?: TransactionRow;
  trigger?: ReactNode;
  afterCategorization?: string;
  command?: FinanceCommandIntent | null;
};

export type TransactionCategoryFieldsProps = TransactionDialogDiv3Props & {
  transaction: TransactionRow | undefined;
  /** Every active category, because a refund points at an expense one. */
  categories: TransactionCategoryOption[];
  selectedType: TransactionType;
};

export type TransactionTotals = {
  income: number;
  expense: number;
  investment: number;
  withdrawal: number;
};

export type TransactionsSummaryProps = {
  month: string;
  totals: TransactionTotals;
};

export type TransactionListProps = {
  transactions: TransactionRow[];
  accounts: TransactionAccountOption[];
  categories: TransactionCategoryOption[];
  filters: TransactionFilters;
  afterLastCategorization: string | undefined;
};

export type TransactionListRowProps = Omit<TransactionListProps, "transactions"> & {
  transaction: TransactionRow;
  /** Null when the list is not selecting. */
  isSelected: boolean | null;
  onSelect: (id: string, isSelected: boolean) => void;
};

export type TransferListProps = {
  transfers: TransferRow[];
  isSearching: boolean;
  accounts: TransactionAccountOption[];
  filters: TransactionFilters;
};

export type CategoryShare = {
  name: string | null;
  amountCents: number;
  percent: number;
};

export type TransferDialogProps = {
  accounts: TransactionAccountOption[];
  month: string;
  commandId?: string | null;
  /** Edits this transfer instead of creating one. */
  transfer?: TransferRow;
  trigger?: ReactNode;
};

export type TransactionSearchProps = { value: string; onChange: (search: string) => void };

export type TransactionSelectionBarProps = {
  selected: TransactionRow[];
  selectable: TransactionRow[];
  categories: TransactionCategoryOption[];
  onSelect: (ids: string[]) => void;
  onClose: () => void;
};

export type BulkCategoryDialogProps = {
  transactions: TransactionRow[];
  categories: TransactionCategoryOption[];
  onSaved: () => void;
};

export type ChangeHistoryLinkProps = { recordId: string };

export type TransactionsFlowSegment = {
  key: keyof TransactionTotals;
  label: string;
  amountCents: number;
  /** Share of the period's movement, in percent. */
  width: number;
  colorClassName: string;
};

export type TransactionsFlowBarProps = { segments: TransactionsFlowSegment[] };

export type TransactionTypeOptionProps = {
  type: TransactionRow["type"];
};
