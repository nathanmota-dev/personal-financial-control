import { and, eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db";
import { recurringTemplates } from "@/lib/db/schema";
import { summarizeDashboardBills } from "@/lib/dashboard-bills";
import type { DashboardBillsData, DashboardBillSource } from "@/lib/interfaces/dashboard-bills";
import type { ProjectedBalanceAccountRow } from "@/lib/interfaces/projected-balance-server";
import { getOtherOwnAccountId } from "@/lib/server/balances/own-accounts";
import { defaultProjectionAccounts } from "@/lib/server/projected-balance/accounts";
import { listPaidRecurringTemplateIds } from "@/lib/server/recurring/occurrences";
import { readOpenOccurrences } from "@/lib/server/recurring/open-occurrences";

/** Recurring expenses of the current month still unpaid from `today` onwards. The ones marked `balance` add up to the forecast. */
export async function readDashboardBills(today: string, db: AppDb, accountRows?: ProjectedBalanceAccountRow[]): Promise<DashboardBillsData> {
  const month = today.slice(0, 7);
  const [templates, accounts, otherOwnAccountId] = await Promise.all([
    db.query.recurringTemplates.findMany({
      where: and(eq(recurringTemplates.status, "active"), eq(recurringTemplates.type, "expense")),
      with: { account: true },
    }),
    accountRows ?? db.query.accounts.findMany(),
    getOtherOwnAccountId(db),
  ]);
  const templateIds = templates.map((template) => template.id);
  const forecastIds = new Set(defaultProjectionAccounts(accounts, otherOwnAccountId).map((account) => account.id));
  const sourceOf = (template: (typeof templates)[number]): DashboardBillSource =>
    template.account?.type === "credit" ? "card" : forecastIds.has(template.accountId) ? "balance" : "other";
  // A pending or cancelled occurrence is not a payment; a posted or card entry linked to the rule is.
  const [paidTemplateIds, open] = await Promise.all([
    listPaidRecurringTemplateIds(db, month, templateIds),
    readOpenOccurrences(db, month, templateIds),
  ]);
  return summarizeDashboardBills({
    today,
    templates: templates.filter((template) => !open.cancelled.has(template.id)).map((template) => ({ ...template, source: sourceOf(template) })),
    paidTemplateIds,
    // The bank may post a pending entry of an earlier day at any moment, so it is due today.
    pendingEntries: new Map([...open.pending].map(([id, entry]) => [id, { ...entry, date: entry.date < today ? today : entry.date }])),
  });
}
