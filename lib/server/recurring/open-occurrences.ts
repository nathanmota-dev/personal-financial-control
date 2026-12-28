import { and, eq, inArray, ne } from "drizzle-orm";

import { recurringOccurrenceLinks, transactions } from "@/lib/db/schema";
import type { FinanceDatabase } from "@/lib/interfaces/database";

/** `transactionId -> templateId` of the entries linked to a rule. */
export async function readLinkedTemplateIds(db: FinanceDatabase, transactionIds: string[]) {
  if (!transactionIds.length) return new Map<string, string>();
  const links = await db.query.recurringOccurrenceLinks.findMany({
    where: and(inArray(recurringOccurrenceLinks.transactionId, transactionIds), ne(recurringOccurrenceLinks.kind, "dismissed")),
  });
  return new Map(links.map((link) => [link.transactionId as string, link.recurringTemplateId]));
}

/** What the entries of `month` say about the rules not paid yet: pending ones carry the real amount and date, cancelled ones close the month. */
export async function readOpenOccurrences(db: FinanceDatabase, month: string, templateIds: string[]) {
  const pending = new Map<string, { amountCents: number; date: string }>();
  const cancelled = new Set<string>();
  if (!templateIds.length) return { pending, cancelled };
  const [generated, links] = await Promise.all([
    db.query.transactions.findMany({ where: and(eq(transactions.competenceMonth, month), inArray(transactions.recurringTemplateId, templateIds)) }),
    db.query.recurringOccurrenceLinks.findMany({
      where: and(eq(recurringOccurrenceLinks.competenceMonth, month), inArray(recurringOccurrenceLinks.recurringTemplateId, templateIds), ne(recurringOccurrenceLinks.kind, "dismissed")),
      with: { transaction: true },
    }),
  ]);
  const entries = [
    ...generated.map((row) => ({ templateId: row.recurringTemplateId as string, row })),
    ...links.flatMap((link) => link.transaction ? [{ templateId: link.recurringTemplateId, row: link.transaction }] : []),
  ];
  for (const { templateId, row } of entries) {
    if (row.status === "pending") pending.set(templateId, { amountCents: row.amountCents, date: row.transactionDate });
    if (row.status === "cancelled" && row.recurringTemplateId) cancelled.add(templateId);
  }
  return { pending, cancelled };
}
