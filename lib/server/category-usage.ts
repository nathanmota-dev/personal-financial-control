import { eq } from "drizzle-orm";

import { changesCategoryKind } from "@/lib/category-groups";
import { categories, creditCardCharges, monthlyBudgets, pluggyCategoryRules, recurringTemplates, transactions } from "@/lib/db/schema";
import { isPendingCategory, PENDING_CATEGORY_NAME } from "@/lib/pending-category";
import { DomainError } from "@/lib/server/errors";
import type { TransactionDb } from "@/lib/server/transactions/validation";

/**
 * Any record counts, including cancelled ones, which can be reactivated later.
 * AI suggestions do not: they are guesses, removed with the category and shown only while it still fits.
 */
export async function isCategoryInUse(db: TransactionDb, id: string) {
  const columns = { id: true } as const;
  const usages = await Promise.all([
    db.query.transactions.findFirst({ columns, where: eq(transactions.categoryId, id) }),
    db.query.transactions.findFirst({ columns, where: eq(transactions.refundCategoryId, id) }),
    db.query.recurringTemplates.findFirst({ columns, where: eq(recurringTemplates.categoryId, id) }),
    db.query.creditCardCharges.findFirst({ columns, where: eq(creditCardCharges.categoryId, id) }),
    db.query.monthlyBudgets.findFirst({ columns, where: eq(monthlyBudgets.categoryId, id) }),
    db.query.pluggyCategoryRules.findFirst({ columns, where: eq(pluggyCategoryRules.categoryId, id) }),
  ]);
  return usages.some(Boolean);
}

type CategoryIdentity = Pick<typeof categories.$inferSelect, "id" | "name" | "group">;

/** Call it in the transaction that updates the category, so no record is added between the check and the write. */
export async function assertCategoryGroupChange(db: TransactionDb, category: CategoryIdentity, next: Partial<Omit<CategoryIdentity, "id">>) {
  const group = next.group ?? category.group;
  if (group === category.group) return;

  const changesKind = changesCategoryKind(category.group, group);
  // The placeholder is recognized by its name and group, so keeping the name in another group would orphan its records.
  const breaksPending = isPendingCategory(category) && (next.name ?? category.name) === PENDING_CATEGORY_NAME;
  if (!(changesKind || breaksPending) || !(await isCategoryInUse(db, category.id))) return;

  if (breaksPending) {
    throw new DomainError("PENDING_CATEGORY_GROUP_LOCKED", `A categoria "${PENDING_CATEGORY_NAME}" guarda lançamentos ainda sem classificação e precisa continuar em Gastos variáveis.`);
  }
  throw new DomainError("CATEGORY_GROUP_IN_USE", "Esta categoria já está em uso, então não pode mudar entre receita, gasto e investimento. Crie outra categoria para o novo tipo.");
}
