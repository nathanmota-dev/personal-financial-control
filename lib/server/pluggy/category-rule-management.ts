import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { z } from "zod";

import type { AppDb } from "@/lib/db";
import { getFinanceDatabase } from "@/lib/db";
import { categoryRuleMatchTypes, pluggyCategoryRules } from "@/lib/db/schema";
import type { CategoryRuleUpdate, CategoryRuleView } from "@/lib/interfaces/pluggy-category-rules";
import { invariant } from "@/lib/server/errors";
import { currentTimestamp } from "@/lib/server/finance";
import type { TransactionDb } from "@/lib/server/transactions/validation";
import { assertContainsText } from "./category-rule-matching";
import { applyRuleToPendingRecords, categoryFitsDirection, usableRuleCategory } from "./category-rules";
import { normalizeDescription } from "./normalize-description";

const ruleUpdateSchema = z.object({
  id: z.string().uuid(),
  text: z.string().trim().min(1, "Informe o texto da regra.").max(500),
  matchType: z.enum(categoryRuleMatchTypes),
  categoryId: z.string().uuid(),
});

export async function listCategoryRules(database?: AppDb): Promise<CategoryRuleView[]> {
  const db = database ?? await getFinanceDatabase();
  const [rules, categories] = await Promise.all([db.query.pluggyCategoryRules.findMany(), db.query.categories.findMany()]);
  const byId = new Map(categories.map((category) => [category.id, category]));
  return rules.flatMap((rule) => {
    const category = byId.get(rule.categoryId);
    if (!category) return [];
    return [{
      id: rule.id,
      normalizedDescription: rule.normalizedDescription,
      direction: rule.direction,
      matchType: rule.matchType ?? "exact",
      categoryId: category.id,
      categoryName: category.name,
      categoryGroup: category.group,
      isUsable: categoryFitsDirection(category, rule.direction),
      updatedAt: rule.updatedAt.toISOString(),
    }];
  }).sort((left, right) => left.normalizedDescription.localeCompare(right.normalizedDescription) || left.direction.localeCompare(right.direction));
}

async function findRule(db: TransactionDb, id: string) {
  const rule = await db.query.pluggyCategoryRules.findFirst({ where: eq(pluggyCategoryRules.id, id) });
  invariant(rule, "CATEGORY_RULE_NOT_FOUND", "Esta regra não existe mais.", 404);
  return rule;
}

/** The direction never changes: a rule learned from an expense must not start to categorize income. */
export async function updateCategoryRule(input: CategoryRuleUpdate, database?: AppDb) {
  const db = database ?? await getFinanceDatabase();
  const { id, text, matchType, categoryId } = ruleUpdateSchema.parse(input);
  // Entries are compared after this same cleaning, so a rule kept as typed could never match.
  const normalizedDescription = normalizeDescription(text);
  if (matchType === "contains") assertContainsText(normalizedDescription);
  return db.transaction(async (tx) => {
    const { direction } = await findRule(tx, id);
    invariant(await usableRuleCategory(tx, categoryId, direction), "PLUGGY_CATEGORY_RULE_INVALID", "Escolha uma categoria ativa compatível com este lançamento.");
    const duplicate = await tx.query.pluggyCategoryRules.findFirst({
      where: and(
        ne(pluggyCategoryRules.id, id),
        eq(pluggyCategoryRules.normalizedDescription, normalizedDescription),
        eq(pluggyCategoryRules.direction, direction),
        matchType === "contains" ? isNotNull(pluggyCategoryRules.matchType) : isNull(pluggyCategoryRules.matchType),
      ),
    });
    invariant(!duplicate, "CATEGORY_RULE_DUPLICATE", "Já existe uma regra com este texto e este tipo.");
    await tx.update(pluggyCategoryRules)
      .set({ normalizedDescription, matchType: matchType === "contains" ? matchType : null, categoryId, updatedAt: currentTimestamp() })
      .where(eq(pluggyCategoryRules.id, id));
    return { id, applied: await applyRuleToPendingRecords(tx, id) };
  });
}

/** Entries that the rule already categorized keep their category. */
export async function deleteCategoryRule(id: string, database?: AppDb) {
  const db = database ?? await getFinanceDatabase();
  await db.transaction(async (tx) => {
    await findRule(tx, id);
    await tx.delete(pluggyCategoryRules).where(eq(pluggyCategoryRules.id, id));
  });
  return { id };
}
