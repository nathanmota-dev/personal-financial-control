import { and, eq } from "drizzle-orm";

import type { AppDb } from "@/lib/db";
import { accounts, recurringTemplates } from "@/lib/db/schema";
import type { OverdueBill, OverdueBillsData } from "@/lib/interfaces/overdue-bills";
import { listCreditCardEvents } from "@/lib/server/projected-balance/card-invoices";
import { addDays, listMonths } from "@/lib/server/projected-balance/filters";
import { recurringOccurrences } from "@/lib/server/recurring-occurrences";
import { buildDateInMonth } from "@/lib/utils/finance-month";

/** Early in the month, bills of the last days of the previous one are still worth a warning. */
const PREVIOUS_MONTH_DAYS = 10;

/**
 * Only accounts the bank writes to: in the others the app records each bill on its due date. A bill on a credit card is not
 * here either, because what gets paid is the invoice.
 */
async function readBankTemplates(db: AppDb) {
  const [templates, links] = await Promise.all([
    db.query.recurringTemplates.findMany({
      where: and(eq(recurringTemplates.status, "active"), eq(recurringTemplates.type, "expense")),
      with: { account: true },
    }),
    db.query.pluggyAccountLinks.findMany(),
  ]);
  const bankAccountIds = new Set(links.filter((link) => link.isEnabled && link.kind === "bank").map((link) => link.accountId));
  return templates.filter((template) => bankAccountIds.has(template.accountId) && !template.account?.isArchived);
}

async function readOverdueInvoices(startDate: string, endDate: string, db: AppDb) {
  const cards = await db.query.accounts.findMany({ where: and(eq(accounts.type, "credit"), eq(accounts.isArchived, false)) });
  const events = await listCreditCardEvents(db, startDate, endDate, cards);
  // Without a stored bill there is no way to know whether the invoice was paid.
  return events.filter((event) => event.metadata?.entryCount === undefined).map((event) => ({
    id: event.id,
    accountName: String(event.metadata?.accountName ?? ""),
    invoiceMonth: String(event.metadata?.invoiceMonth ?? ""),
    dueDate: event.date,
    amountCents: event.amountCents,
  }));
}

/** Bills and invoices due before `today` without a recognised payment. The bank can take about two days to report one. */
export async function readOverdueBills(today: string, db: AppDb): Promise<OverdueBillsData> {
  const monthStart = `${today.slice(0, 7)}-01`;
  const recentStart = addDays(today, -PREVIOUS_MONTH_DAYS);
  const startDate = recentStart < monthStart ? recentStart : monthStart;
  const yesterday = addDays(today, -1);
  const [templates, invoices] = await Promise.all([readBankTemplates(db), readOverdueInvoices(startDate, yesterday, db)]);
  const months = listMonths(startDate, yesterday);
  const recorded = await recurringOccurrences(db, months[0], today.slice(0, 7), templates.map((template) => template.id));
  const bills = templates.flatMap((template) => months.flatMap((month): OverdueBill[] => {
    const dueDate = buildDateInMonth(month, template.dayOfMonth);
    const isScheduled = month >= template.startMonth && (!template.endMonth || month <= template.endMonth);
    if (!isScheduled || dueDate < startDate || dueDate > yesterday || recorded.has(`${template.id}:${month}`)) return [];
    return [{ templateId: template.id, month, description: template.description, amountCents: template.amountCents, dueDate }];
  }));
  return { bills: bills.sort((left, right) => left.dueDate.localeCompare(right.dueDate) || right.amountCents - left.amountCents), invoices };
}
