import type { AppDb } from "@/lib/db";
import { pluggyAccountLinks, pluggyItems } from "@/lib/db/schema";

type Reading = { balanceCents: number; collectedAt: string; savedAt?: string };

/** Connects an app account to a fake bank account, with or without a balance reading. */
export async function linkBankAccount(db: AppDb, accountId: string, reading?: Reading, options: { isEnabled?: boolean; external?: string } = {}) {
  const external = options.external ?? accountId;
  const [item] = await db.insert(pluggyItems).values({
    externalItemId: `item-${external}`, label: "Banco", connectorName: "MeuPluggy", status: "UPDATED", collectedAt: reading ? new Date(reading.collectedAt) : null,
  }).returning();
  const [link] = await db.insert(pluggyAccountLinks).values({
    itemId: item.id, externalAccountId: external, accountId, remoteName: external, kind: "bank", cutoffDate: "2026-01-01", isEnabled: options.isEnabled ?? true,
    ...(reading ? { balanceCents: reading.balanceCents, balanceCollectedAt: new Date(reading.collectedAt), balanceSavedAt: new Date(reading.savedAt ?? reading.collectedAt) } : {}),
  }).returning();
  return { item, link };
}
