import { and, eq, inArray } from "drizzle-orm";

import { recurringPaidMarks } from "@/lib/db/schema";
import type { FinanceDatabase } from "@/lib/interfaces/database";
import { currentTimestamp } from "@/lib/server/finance";

function paidMarkKey(mark: { recurringTemplateId: string; competenceMonth: string }) {
  return `${mark.recurringTemplateId}:${mark.competenceMonth}`;
}

/** `templateId:month` of the bills the user marked as paid by hand and that still have no entry. */
export async function listPaidMarkKeys(db: FinanceDatabase, templateIds: string[]) {
  if (!templateIds.length) return new Set<string>();
  const marks = await db.query.recurringPaidMarks.findMany({ where: inArray(recurringPaidMarks.recurringTemplateId, templateIds) });
  return new Set(marks.map(paidMarkKey));
}

/** Marking twice keeps a single mark. */
export async function addPaidMark(db: FinanceDatabase, templateId: string, month: string) {
  await db.insert(recurringPaidMarks)
    .values({ recurringTemplateId: templateId, competenceMonth: month, updatedAt: currentTimestamp() })
    .onConflictDoNothing({ target: [recurringPaidMarks.recurringTemplateId, recurringPaidMarks.competenceMonth] });
}

/** The real entry says the same thing as the mark, with a date and an amount, so it takes its place. */
export async function clearPaidMarks(db: FinanceDatabase, templateIds: string[], month: string) {
  if (!templateIds.length) return;
  await db.delete(recurringPaidMarks).where(and(eq(recurringPaidMarks.competenceMonth, month), inArray(recurringPaidMarks.recurringTemplateId, templateIds)));
}
