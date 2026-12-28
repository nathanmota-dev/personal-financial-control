import type { creditCardCharges, transactions } from "@/lib/db/schema";
import type { CategoryScope } from "@/lib/interfaces/category-scope";
import type { PluggyCategoryRuleDirection } from "@/lib/interfaces/pluggy-category-rules";
import type { TransactionDb } from "@/lib/server/transactions/validation";
import { applyRuleToPendingRecords, isPluggyImported, isRuleDirection, upsertCategoryRule, usableRuleCategory } from "./category-rules";
import { normalizeDescription } from "./normalize-description";

type LearnableRecord = { importFingerprint: string | null; description: string };
type TransactionRow = typeof transactions.$inferSelect;
type ChargeRow = typeof creditCardCharges.$inferSelect;
/** `scope` is what the person chose. Without a choice nothing is learned, whoever made the change. */
type CategoryChoice = { categoryId?: string | null; categoryScope?: CategoryScope };

/** Keys on the previous description because a later sync brings the bank's text, not an edit made alongside the category. */
async function learn(db: TransactionDb, previous: LearnableRecord, direction: PluggyCategoryRuleDirection, { categoryId, categoryScope }: CategoryChoice) {
  if (categoryScope !== "future" || !categoryId || !isPluggyImported(previous.importFingerprint)) return;
  if (!await usableRuleCategory(db, categoryId, direction)) return;
  const ruleId = await upsertCategoryRule(db, { normalizedDescription: normalizeDescription(previous.description), direction, categoryId });
  await applyRuleToPendingRecords(db, ruleId);
}

/** Runs inside the caller's database transaction, so a failed rule write also undoes the category change. */
export async function learnFromTransactionUpdate(db: TransactionDb, previous: TransactionRow, updated: TransactionRow, choice: CategoryChoice) {
  if (isRuleDirection(updated.type) && !updated.refundCategoryId) await learn(db, previous, updated.type, choice);
}

export async function learnFromChargeUpdate(db: TransactionDb, previous: ChargeRow, choice: CategoryChoice) {
  await learn(db, previous, "expense", choice);
}
