import type { categoryRuleMatchTypes, CategoryGroup, pluggyCategoryRuleDirections } from "@/lib/db/schema";

export type PluggyCategoryRuleDirection = (typeof pluggyCategoryRuleDirections)[number];
export type CategoryRuleMatchType = (typeof categoryRuleMatchTypes)[number];

export type PluggyCategoryRuleMatch = { ruleId: string; categoryId: string };
export type PluggyContainsRule = PluggyCategoryRuleMatch & PluggyCategoryRuleTarget;

/** Holds only rules that can be applied. An exact rule comes first, then the longest `contains` text. */
export type PluggyCategoryRuleIndex = {
  /** By direction and normalized description. */
  exact: Map<string, PluggyCategoryRuleMatch>;
  /** Already in the order to try. */
  contains: PluggyContainsRule[];
};

export type PluggyCategoryRuleTarget = { normalizedDescription: string; direction: PluggyCategoryRuleDirection };
export type PluggyCategoryRuleValues = PluggyCategoryRuleTarget & { categoryId: string };

/** A rule as the settings screen shows it. */
export type CategoryRuleView = PluggyCategoryRuleValues & {
  id: string;
  matchType: CategoryRuleMatchType;
  categoryName: string;
  categoryGroup: CategoryGroup;
  /** False when its category was archived or moved to another kind, which makes imports skip the rule. */
  isUsable: boolean;
  updatedAt: string;
};
export type CategoryRuleUpdate = { id: string; text: string; matchType: CategoryRuleMatchType; categoryId: string };

export type PluggyPendingRecord = PluggyCategoryRuleTarget & {
  id: string;
  table: "transactions" | "credit_card_charges";
  /** The bank's text before normalization. */
  description: string;
  amountCents: number;
  isCancelled: boolean;
};

/** A pending AI suggestion that still points at a usable category. */
export type PluggyCategorySuggestionView = { categoryId: string; reason: string | null };

export type PluggyPendingCategoryGroup = PluggyCategoryRuleTarget & {
  occurrences: number;
  totalCents: number;
  /** Only present when AI categorization suggested a category for this description. */
  suggestion?: PluggyCategorySuggestionView;
};
export type PluggyPendingCategoriesResponse = { pending: PluggyPendingCategoryGroup[] };
