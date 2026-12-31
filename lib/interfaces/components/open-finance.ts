import type { CategoryScope } from "@/lib/interfaces/category-scope";
import type { AccountRow, CategoryRow } from "@/lib/interfaces/components/settings-view";
import type { PluggyAccountRow, PluggyAttentionItem, PluggyIdentityDraft, PluggyIdentityView, PluggyInvoiceReconciliation, PluggyItemView, PluggyLinkDraft, PluggyOutdatedBanks, PluggySyncRunView } from "@/lib/interfaces/pluggy";
import type { PluggyPendingCategoryGroup } from "@/lib/interfaces/pluggy-category-rules";
import type { PluggyInvestmentHoldingOption, PluggyInvestmentView } from "@/lib/interfaces/pluggy-investments";

export type OpenFinanceSettingsProps = { configured: boolean; accounts: AccountRow[]; categories: CategoryRow[] };
export type OpenFinanceWorkspaceProps = { accounts: AccountRow[]; categories: CategoryRow[] };
export type OpenFinanceCategoryReviewProps = { categories: CategoryRow[]; refreshKey: string | null };
export type OpenFinanceCategoryReviewRowProps = {
  group: PluggyPendingCategoryGroup;
  categories: CategoryRow[];
  applying: boolean;
  disabled: boolean;
  onApply: (group: PluggyPendingCategoryGroup, categoryId: string, categoryScope: CategoryScope) => void;
};
export type OpenFinanceCategorySuggestionProps = { categoryName: string; reason: string | null; disabled: boolean; onAccept: () => void };
export type OpenFinanceItemFormProps ={ busy: boolean; onAdd: (externalItemId: string, label: string) => Promise<boolean> };
export type OpenFinanceSyncPanelProps = { run: PluggySyncRunView | null; syncing: boolean; onSync: () => void };
export type OpenFinanceRunSummaryProps = { run: PluggySyncRunView };
export type OpenFinanceRunAttentionProps = { items: PluggyAttentionItem[] };
export type OpenFinanceRunInvoicesProps = { invoices: PluggyInvoiceReconciliation[] };
export type OpenFinanceIdentityCardProps = { accounts: AccountRow[] };
export type OpenFinanceIdentityFieldsProps = { identity: PluggyIdentityView; accounts: AccountRow[]; saving: boolean; onSave: (draft: PluggyIdentityDraft) => void };
export type OpenFinanceRemoveItemProps = { label: string; busy: boolean; onRemove: () => void };

export type OpenFinanceInvestmentsProps = { refreshKey: string };
export type OpenFinanceInvestmentRowProps = {
  row: PluggyInvestmentView;
  holdings: PluggyInvestmentHoldingOption[];
  busy: boolean;
  onLink: (row: PluggyInvestmentView, holdingId: string | null) => void;
  onUnlink: (holdingId: string) => void;
};

export type OpenFinanceItemCardProps = {
  item: PluggyItemView;
  rows: PluggyAccountRow[];
  accounts: AccountRow[];
  busy: boolean;
  onRemove: (id: string) => void;
  onSaveLink: (itemId: string, row: PluggyAccountRow, draft: PluggyLinkDraft) => void;
};

export type OpenFinanceLinkRowProps = {
  row: PluggyAccountRow;
  accounts: AccountRow[];
  busy: boolean;
  onSave: (row: PluggyAccountRow, draft: PluggyLinkDraft) => void;
};

export type PluggyDailySyncProps = { demoMode: boolean };
export type PluggyPartialSyncDetailsProps = { banks: PluggyOutdatedBanks };
