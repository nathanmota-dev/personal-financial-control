import type { AppDb } from "@/lib/db";

/** "Outras contas próprias" only receives transfers to accounts the app does not follow, so its balance is not real money to count. */
export async function getOtherOwnAccountId(db: AppDb) {
  return (await db.query.pluggySettings.findFirst())?.otherOwnAccountId ?? null;
}
