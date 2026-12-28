import type { CategoryRuleView } from "@/lib/interfaces/pluggy-category-rules";
import type { TransactionCategoryOption } from "@/lib/interfaces/transactions";

export type CategoryRulesViewProps = { rules: CategoryRuleView[]; categories: TransactionCategoryOption[]; loadError: boolean };
export type CategoryRuleRowProps = { rule: CategoryRuleView; categories: TransactionCategoryOption[] };
export type CategoryRuleFormProps = CategoryRuleRowProps & { onSaved: () => void };
