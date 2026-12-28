import type { AppDb } from "@/lib/db";
import { pluggyAccountLinks, recurringTemplates, transactions } from "@/lib/db/schema";
import { invariant } from "@/lib/server/errors";
import { normalizeCompetenceMonth } from "@/lib/server/finance";
import { getFinanceToday } from "@/lib/server/runtime";
import { createTransaction, updateTransaction } from "@/lib/server/transactions";
import { buildDateInMonth } from "@/lib/utils/finance-month";
import { and, eq } from "drizzle-orm";
import { markTemplateGenerated } from "./generation";
import { listRecordedOccurrenceKeys } from "./occurrences";
import { addPaidMark, clearPaidMarks } from "./paid-marks";
import { resolveDb } from "./validation";

async function readExpenseOccurrence(templateId: string, competenceMonth: string, db: AppDb) {
  const [template, existing] = await Promise.all([
    db.query.recurringTemplates.findFirst({ where: eq(recurringTemplates.id, templateId) }),
    db.query.transactions.findFirst({
      where: and(eq(transactions.recurringTemplateId, templateId), eq(transactions.competenceMonth, competenceMonth)),
    }),
  ]);
  invariant(template && template.type === "expense", "RECURRING_NOT_FOUND", "Recorrência de despesa não encontrada.", 404);
  return { template, existing };
}

async function isBankOwned(accountId: string, db: AppDb) {
  const links = await db.query.pluggyAccountLinks.findMany({ where: eq(pluggyAccountLinks.accountId, accountId) });
  return links.some((link) => link.isEnabled);
}

/** A bill paid before its due date left the account today, so its entry cannot keep a future date. */
function paymentDate(dueDate: string) {
  const today = getFinanceToday();
  return dueDate < today ? dueDate : today;
}

/**
 * Marks the occurrence of a recurring expense in `month` as paid. The bank writes the entries of a linked account, so there only
 * the mark is stored and the real entry takes its place when it arrives. In the other accounts the app is the ledger, and the
 * payment is an entry, created when it was not generated yet.
 */
export async function markRecurringExpensePaid(templateId: string, month: string, database?: AppDb) {
  const db = await resolveDb(database);
  const competenceMonth = normalizeCompetenceMonth(month);
  const { template, existing } = await readExpenseOccurrence(templateId, competenceMonth, db);
  if (existing) {
    invariant(existing.status !== "cancelled", "RECURRING_CANCELLED", "Esta ocorrência foi cancelada.");
    return existing.status === "posted" ? existing : updateTransaction({ id: existing.id, status: "posted", transactionDate: paymentDate(existing.transactionDate) }, db);
  }
  const recorded = await listRecordedOccurrenceKeys(db, [templateId], { startMonth: competenceMonth, endMonth: competenceMonth });
  if (recorded.size) return null;
  if (await isBankOwned(template.accountId, db)) {
    await addPaidMark(db, templateId, competenceMonth);
    return null;
  }
  const created = await createTransaction({
    accountId: template.accountId,
    categoryId: template.categoryId,
    type: "expense",
    amountCents: template.amountCents,
    competenceMonth,
    transactionDate: paymentDate(buildDateInMonth(competenceMonth, template.dayOfMonth)),
    description: template.description,
    status: "posted",
    recurringTemplateId: template.id,
  }, db, { recurringOccurrence: true });
  await markTemplateGenerated(template, competenceMonth, db);
  return created;
}

/** A mark can always be taken back. An entry only before its due date, because after it the app would post it again at once. */
export async function canUndoRecurringPayment(templateId: string, month: string, database?: AppDb) {
  const { template, existing } = await readExpenseOccurrence(templateId, month, await resolveDb(database));
  return !existing || buildDateInMonth(month, template.dayOfMonth) > getFinanceToday();
}

/** Undoes the above: the mark goes away, and an entry paid before its due date waits for it again. */
export async function unmarkRecurringExpensePaid(templateId: string, month: string, database?: AppDb) {
  const db = await resolveDb(database);
  const competenceMonth = normalizeCompetenceMonth(month);
  const { template, existing } = await readExpenseOccurrence(templateId, competenceMonth, db);
  await clearPaidMarks(db, [templateId], competenceMonth);
  const dueDate = buildDateInMonth(competenceMonth, template.dayOfMonth);
  if (existing?.status === "posted" && dueDate > getFinanceToday()) await updateTransaction({ id: existing.id, status: "pending", transactionDate: dueDate }, db);
}
