import type { AppDb } from "@/lib/db";
import type { BankDataStatus } from "@/lib/interfaces/bank-data-status";
import { getLatestCompletedPluggyRun, MAX_ATTENTION_ITEMS } from "@/lib/server/pluggy/sync-runs";
import { addDays } from "@/lib/server/projected-balance/filters";
import { financeDayOf } from "@/lib/utils/finance-date";

/** The bank data is collected once a day, so yesterday's is still current. */
const FRESH_DAYS = 1;

export async function readBankDataStatus(today: string, db: AppDb): Promise<BankDataStatus | null> {
  const [items, links, run] = await Promise.all([
    db.query.pluggyItems.findMany(),
    db.query.pluggyAccountLinks.findMany(),
    getLatestCompletedPluggyRun(db),
  ]);
  const activeItemIds = new Set(links.filter((link) => link.isEnabled).map((link) => link.itemId));
  const active = items.filter((item) => activeItemIds.has(item.id));
  if (!active.length) return null;
  // A bank never read makes the whole picture undated, not dated by the others.
  const dates = active.map((item) => item.collectedAt);
  const oldest = dates.some((date) => !date) ? null : new Date(Math.min(...dates.map((date) => date!.getTime())));
  const attentionCount = run?.summary?.attention?.length ?? 0;
  return {
    collectedAt: oldest?.toISOString() ?? null,
    isStale: !oldest || financeDayOf(oldest) < addDays(today, -FRESH_DAYS),
    attentionCount,
    isAttentionCapped: attentionCount >= MAX_ATTENTION_ITEMS,
  };
}
