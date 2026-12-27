import type { CategoryGroup } from "@/lib/db/schema";

/** Fixed and variable expenses are two groups of the same kind: both hold expense records. */
function categoryKind(group: CategoryGroup) {
  return group === "income" || group === "investment" ? group : "expense";
}

/** Moving to another kind leaves existing records in a category they cannot belong to. */
export function changesCategoryKind(from: CategoryGroup, to: CategoryGroup) {
  return categoryKind(from) !== categoryKind(to);
}

/** Moving between fixed and variable is valid, but past months are split by the current group. */
export function changesExpenseSplit(from: CategoryGroup, to: CategoryGroup) {
  return from !== to && !changesCategoryKind(from, to);
}
