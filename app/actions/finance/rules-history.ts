"use server";

import { requireActionSession } from "@/lib/auth/server";
import { undoChange } from "@/lib/server/change-history/undo";
import { deleteCategoryRule, updateCategoryRule } from "@/lib/server/pluggy/category-rule-management";
import { runFinanceAction } from "./action-runtime";

export async function updateCategoryRuleAction(input: Parameters<typeof updateCategoryRule>[0]) {
  await requireActionSession();
  return runFinanceAction(() => updateCategoryRule(input));
}

export async function deleteCategoryRuleAction(id: string) {
  await requireActionSession();
  return runFinanceAction(() => deleteCategoryRule(id));
}

export async function undoChangeAction(id: string) {
  await requireActionSession();
  return runFinanceAction(() => undoChange(id));
}
