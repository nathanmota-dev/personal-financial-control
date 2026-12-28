import { eq } from "drizzle-orm";

import { pluggyAccountLinks, pluggyItems } from "@/lib/db/schema";
import type { PluggyAccountSyncStep, PluggyBankBalance, PluggySyncStepResult } from "@/lib/interfaces/pluggy";
import type { AppDb } from "@/lib/db";
import { remoteBankBalance } from "../remote";

/**
 * Reading the same collection again keeps the moment it was first stored: an entry typed since then is still later than the
 * reading, even when a new sync finds nothing new.
 */
async function saveReading(db: AppDb, linkId: string, reading: PluggyBankBalance) {
  const current = await db.query.pluggyAccountLinks.findFirst({ where: eq(pluggyAccountLinks.id, linkId) });
  const isSameReading = current?.balanceCents === reading.balanceCents && current.balanceCollectedAt?.getTime() === reading.collectedAt.getTime();
  if (isSameReading) return;
  await db.update(pluggyAccountLinks)
    .set({ balanceCents: reading.balanceCents, balanceCollectedAt: reading.collectedAt, balanceSavedAt: new Date(), updatedAt: new Date() })
    .where(eq(pluggyAccountLinks.id, linkId));
}

/**
 * Keeps the last balance the bank reported, only to compare it with the app: nothing is adjusted. It runs after the imports,
 * so the entries of the same collection are already stored. Without a balance the previous reading stays.
 */
export const syncBankBalanceStep: PluggyAccountSyncStep = {
  name: "bank-balance",
  scope: "account",
  runsAfterFailure: true,
  async run(context, link, item): Promise<PluggySyncStepResult> {
    if (link.kind !== "bank") return;
    const remote = (await context.remoteAccounts(item)).find((account) => account.id === link.externalAccountId);
    // An account that disappeared was already reported by its own check.
    if (!remote) return;
    const collection = await context.db.query.pluggyItems.findFirst({ where: eq(pluggyItems.id, item.id) });
    const reading = remoteBankBalance(remote, collection?.collectedAt ?? null, context.now);
    if (!reading) return { counts: { bankBalancesMissing: 1 } };
    await context.write((db) => saveReading(db, link.id, reading));
    return { counts: { bankBalances: 1 } };
  },
};
