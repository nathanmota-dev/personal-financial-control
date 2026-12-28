import type { AccountType } from "@/lib/db/schema";
import type { RecurringTemplateRow } from "@/lib/interfaces/recurring";
import type { RecurringOccurrencesData } from "@/lib/interfaces/recurring-occurrences";

export function emptyRecurringOccurrences(month: string): RecurringOccurrencesData {
  return { month, byTemplate: {}, recordedKeys: [] };
}

/** The rule already happened in `month`: the app generated it or a real entry is linked to it. */
export function isRecurringRecorded(occurrences: Pick<RecurringOccurrencesData, "recordedKeys">, templateId: string, month: string) {
  return occurrences.recordedKeys.includes(`${templateId}:${month}`);
}

/** Paid according to the user's own mark, with no entry yet. */
export function isRecurringMarkedPaid(occurrences: Pick<RecurringOccurrencesData, "markedKeys">, templateId: string, month: string) {
  return occurrences.markedKeys?.includes(`${templateId}:${month}`) ?? false;
}

/** Whether the user may mark the bill of `month` as paid. A card bill is paid through its invoice. */
export function canMarkRecurringPaid(template: Pick<RecurringTemplateRow, "type" | "status" | "startMonth" | "endMonth">, accountType: AccountType | undefined, month: string) {
  const isScheduled = template.startMonth <= month && (!template.endMonth || template.endMonth >= month);
  return template.type === "expense" && template.status === "active" && isScheduled && accountType !== undefined && accountType !== "credit";
}
