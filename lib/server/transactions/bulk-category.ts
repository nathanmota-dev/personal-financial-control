import type { AppDb } from "@/lib/db";
import { categoryScopes, isBankImported } from "@/lib/category-scope";
import { transactions } from "@/lib/db/schema";
import { invariant } from "@/lib/server/errors";
import { currentTimestamp } from "@/lib/server/finance";
import { learnFromTransactionUpdate } from "@/lib/server/pluggy/category-learning";
import { isRuleDirection, usableRuleCategory } from "@/lib/server/pluggy/category-rules";
import { normalizeDescription } from "@/lib/server/pluggy/normalize-description";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import { resolveDb, type TransactionDbTransaction } from "./validation";

export const MAX_BULK_TRANSACTIONS = 200;

const bulkCategorySchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Selecione ao menos um lançamento.").max(MAX_BULK_TRANSACTIONS, `Selecione no máximo ${MAX_BULK_TRANSACTIONS} lançamentos por vez.`),
  categoryId: z.string().uuid(),
  categoryScope: z.enum(categoryScopes).default("single"),
});

type SelectedRow = typeof transactions.$inferSelect & { account: { isArchived: boolean } | null };

/** The same limits as editing one entry, checked once for the whole selection. */
async function assertSelection(tx: TransactionDbTransaction, rows: SelectedRow[], categoryId: string) {
  const [type, ...otherTypes] = new Set(rows.map((row) => row.type));
  invariant(isRuleDirection(type) && !otherTypes.length, "BULK_CATEGORY_TYPES", "Selecione só receitas ou só despesas.");
  invariant(rows.every((row) => !row.refundCategoryId), "BULK_CATEGORY_REFUND", "Um estorno já conta na categoria do gasto. Tire-o da seleção.");
  invariant(rows.every((row) => !row.account?.isArchived), "ACCOUNT_ARCHIVED", "Um dos lançamentos está em uma conta arquivada. Tire-o da seleção.");
  invariant(await usableRuleCategory(tx, categoryId, type), "CATEGORY_TYPE_MISMATCH", "Escolha uma categoria ativa compatível com os lançamentos selecionados.");
}

/** All or nothing: one entry that cannot take the category leaves the others as they were. */
export async function updateTransactionsCategory(input: z.input<typeof bulkCategorySchema>, database?: AppDb) {
  const db = await resolveDb(database);
  const { categoryId, categoryScope, ...rest } = bulkCategorySchema.parse(input);
  const ids = [...new Set(rest.ids)];
  return db.transaction(async (tx) => {
    const rows = await tx.query.transactions.findMany({ where: inArray(transactions.id, ids), with: { account: true } });
    invariant(rows.length === ids.length, "TRANSACTION_NOT_FOUND", "Um dos lançamentos não existe mais. Atualize a página e selecione de novo.", 404);
    await assertSelection(tx, rows, categoryId);
    await tx.update(transactions).set({ categoryId, updatedAt: currentTimestamp() }).where(inArray(transactions.id, ids));
    // One entry of each description is enough to teach it.
    const samples = new Map(rows.filter((row) => isBankImported(row.importFingerprint)).map((row) => [normalizeDescription(row.description), row]));
    for (const row of samples.values()) await learnFromTransactionUpdate(tx, row, { ...row, categoryId }, { categoryId, categoryScope });
    return { updated: ids.length };
  });
}
