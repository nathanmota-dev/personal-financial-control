import type { CategoryScope } from "@/lib/interfaces/category-scope";

export type CategoryScopeFieldProps = {
  /** Texts of the entries as the bank sent them. They decide the preselected option. */
  descriptions: string[];
  /** Entries that the choice changes. More than one uses the plural. */
  count?: number;
  value: CategoryScope;
  onChange: (scope: CategoryScope) => void;
  disabled?: boolean;
};
