import { and, eq, inArray, isNull, or } from "drizzle-orm";

import { categories, creditCardCharges, pluggyCategoryRules, pluggyCategorySuggestions, transactions } from "@/lib/db/schema";
import type { CategoryGroup } from "@/lib/db/schema";
import type {
  PluggyCategoryRuleDirection,
  PluggyCategoryRuleIndex,
  PluggyCategoryRuleValues,
  PluggyPendingRecord,
} from "@/lib/interfaces/pluggy-category-rules";
import { isBankImported } from "@/lib/category-scope";
import { isPendingCategory } from "@/lib/pending-category";
import { currentTimestamp } from "@/lib/server/finance";
import { findPendingCategory, getOrCreatePendingCategory } from "@/lib/server/pending-category";
import type { TransactionDb } from "@/lib/server/transactions/validation";
import { compareContainsRules, matchRule, resolveRuleCategory, ruleKey } from "./category-rule-matching";
import { normalizeDescription } from "./normalize-description";

export { isBankImported as isPluggyImported };
export { resolveRuleCategory };

export function isRuleDirection(type: string): type is PluggyCategoryRuleDirection {
  return type === "income" || type === "expense";
}

/** A rule's category can be archived or regrouped later; using it then would fail the import. */
export function categoryFitsDirection(category: { name: string; group: CategoryGroup; isArchived: boolean }, direction: PluggyCategoryRuleDirection) {
  if (category.isArchived || isPendingCategory(category)) return false;
  return direction === "income" ? category.group === "income" : category.group === "fixed_expense" || category.group === "variable_expense";
}

export async function loadCategoryRuleIndex(db: TransactionDb): Promise<PluggyCategoryRuleIndex> {
  const [rules, rows] = await Promise.all([db.query.pluggyCategoryRules.findMany(), db.query.categories.findMany()]);
  const byId = new Map(rows.map((category) => [category.id, category]));
  const usable = rules.filter((rule) => {
    const category = byId.get(rule.categoryId);
    return category && categoryFitsDirection(category, rule.direction);
  });
  return {
    exact: new Map(usable.filter((rule) => !rule.matchType).map((rule) => [ruleKey(rule), { ruleId: rule.id, categoryId: rule.categoryId }])),
    contains: usable.filter((rule) => rule.matchType === "contains")
      .map(({ id, normalizedDescription, direction, categoryId }) => ({ ruleId: id, normalizedDescription, direction, categoryId }))
      .sort(compareContainsRules),
  };
}

/** Card purchases cannot be left without a category, unlike bank transactions. */
export async function resolveCardCategoryId(db: TransactionDb, index: PluggyCategoryRuleIndex, description: string) {
  return resolveRuleCategory(index, description, "expense") ?? (await getOrCreatePendingCategory(db)).id;
}

/** Keeps one `exact` rule per description and returns its id. */
export async function upsertCategoryRule(db: TransactionDb, { normalizedDescription, direction, categoryId }: PluggyCategoryRuleValues) {
  const existing = await db.query.pluggyCategoryRules.findFirst({
    where: and(eq(pluggyCategoryRules.normalizedDescription, normalizedDescription), eq(pluggyCategoryRules.direction, direction), isNull(pluggyCategoryRules.matchType)),
  });
  const id = existing?.id ?? crypto.randomUUID();
  const updatedAt = currentTimestamp();
  if (existing) await db.update(pluggyCategoryRules).set({ categoryId, updatedAt }).where(eq(pluggyCategoryRules.id, id));
  else await db.insert(pluggyCategoryRules).values({ id, normalizedDescription, direction, categoryId, updatedAt });
  // Once a rule exists the description is no longer pending, so its AI suggestion has nothing left to suggest.
  await db.delete(pluggyCategorySuggestions).where(and(eq(pluggyCategorySuggestions.normalizedDescription, normalizedDescription), eq(pluggyCategorySuggestions.direction, direction)));
  return id;
}

/** Imported records still waiting for a category. Manually created records are never included. */
export async function findPendingRecords(db: TransactionDb): Promise<PluggyPendingRecord[]> {
  const pending = await findPendingCategory(db);
  const [bankRows, cardRows] = await Promise.all([
    db.query.transactions.findMany({ where: pending ? or(isNull(transactions.categoryId), eq(transactions.categoryId, pending.id)) : isNull(transactions.categoryId) }),
    pending ? db.query.creditCardCharges.findMany({ where: eq(creditCardCharges.categoryId, pending.id) }) : [],
  ]);
  const records: PluggyPendingRecord[] = [];
  for (const row of bankRows) {
    if (!isBankImported(row.importFingerprint) || !isRuleDirection(row.type) || row.refundCategoryId) continue;
    records.push({ table: "transactions", id: row.id, direction: row.type, description: row.description, normalizedDescription: normalizeDescription(row.description), amountCents: row.amountCents, isCancelled: row.status === "cancelled" });
  }
  for (const row of cardRows) {
    if (!isBankImported(row.importFingerprint)) continue;
    records.push({ table: "credit_card_charges", id: row.id, direction: "expense", description: row.description, normalizedDescription: normalizeDescription(row.description), amountCents: row.totalAmountCents, isCancelled: false });
  }
  return records;
}

/** Writes the category directly: a paid card bill blocks edits to amounts, not to how a purchase is classified. */
export async function categorizePendingRecords(db: TransactionDb, records: PluggyPendingRecord[], categoryId: string) {
  const idsOf = (table: PluggyPendingRecord["table"]) => records.filter((record) => record.table === table).map((record) => record.id);
  const patch = { categoryId, updatedAt: currentTimestamp() };
  const [bankIds, cardIds] = [idsOf("transactions"), idsOf("credit_card_charges")];
  if (bankIds.length) await db.update(transactions).set(patch).where(inArray(transactions.id, bankIds));
  if (cardIds.length) await db.update(creditCardCharges).set(patch).where(inArray(creditCardCharges.id, cardIds));
  return records.length;
}

/** Only the records that a sync would give to this rule: a more specific one keeps its own. */
export async function applyRuleToPendingRecords(db: TransactionDb, ruleId: string) {
  const [index, records] = await Promise.all([loadCategoryRuleIndex(db), findPendingRecords(db)]);
  const matches = records.flatMap((record) => {
    const match = matchRule(index, record);
    return match?.ruleId === ruleId ? [{ record, categoryId: match.categoryId }] : [];
  });
  return matches.length ? categorizePendingRecords(db, matches.map(({ record }) => record), matches[0].categoryId) : 0;
}

export async function usableRuleCategory(db: TransactionDb, categoryId: string, direction: PluggyCategoryRuleDirection) {
  const category = await db.query.categories.findFirst({ where: eq(categories.id, categoryId) });
  return category && categoryFitsDirection(category, direction) ? category : null;
}
