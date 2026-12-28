import type { FinanceDatabase } from "@/lib/interfaces/database";
import { listRecordedOccurrenceKeys } from "@/lib/server/recurring/occurrences";
import { listPaidMarkKeys } from "@/lib/server/recurring/paid-marks";

/** `templateId:month` of the occurrences that already happened: generated, linked to a real entry or marked as paid by hand. */
export async function recurringOccurrences(
  database: FinanceDatabase,
  startMonth: string,
  endMonth: string,
  templateIds: string[],
) {
  const [recorded, marked] = await Promise.all([
    listRecordedOccurrenceKeys(database, templateIds, { startMonth, endMonth }),
    listPaidMarkKeys(database, templateIds),
  ]);

  return new Set([...recorded, ...marked]);
}
