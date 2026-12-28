import type {
  BuildDashboardBillsInput,
  DashboardBill,
  DashboardBillDay,
  DashboardBillTemplate,
  DashboardBillsData,
} from "@/lib/interfaces/dashboard-bills";
import { buildDateInMonth } from "@/lib/utils/finance-month";

export const DASHBOARD_BILLS_VISIBLE_DAYS = 5;

function isScheduledIn(template: DashboardBillTemplate, month: string) {
  return template.startMonth <= month && (!template.endMonth || template.endMonth >= month);
}

/** Unpaid recurring expenses due from `today` until the end of its month, soonest first. Earlier ones are overdue, a separate notice. */
export function buildDashboardBills({ today, templates, paidTemplateIds, pendingEntries }: BuildDashboardBillsInput): DashboardBill[] {
  const month = today.slice(0, 7);
  return templates
    .filter((template) => isScheduledIn(template, month) && !paidTemplateIds.has(template.id))
    .map((template) => {
      const pending = pendingEntries?.get(template.id);
      return {
        id: template.id,
        description: template.description,
        amountCents: pending?.amountCents ?? template.amountCents,
        dueDate: pending?.date ?? buildDateInMonth(month, template.dayOfMonth),
        source: template.source ?? "balance",
      };
    })
    .filter((bill) => bill.dueDate >= today)
    .sort((left, right) => left.dueDate.localeCompare(right.dueDate) || right.amountCents - left.amountCents);
}

/** Days after `today` until the last day of its month. */
export function daysLeftInMonth(today: string) {
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate() - day;
}

export function summarizeDashboardBills(input: BuildDashboardBillsInput): DashboardBillsData {
  const month = input.today.slice(0, 7);
  const monthly = input.templates.filter((template) => isScheduledIn(template, month));
  return {
    today: input.today,
    daysLeft: daysLeftInMonth(input.today),
    totalCount: monthly.length,
    paidCount: monthly.filter((template) => input.paidTemplateIds.has(template.id)).length,
    bills: buildDashboardBills(input),
  };
}

export function groupBillsByDay(bills: DashboardBill[]): DashboardBillDay[] {
  const days = new Map<string, DashboardBill[]>();
  for (const bill of bills) days.set(bill.dueDate, [...(days.get(bill.dueDate) ?? []), bill]);
  return [...days].map(([dueDate, dayBills]) => ({ dueDate, day: Number(dueDate.slice(8, 10)), bills: dayBills }));
}


export function formatBillDay(day: number) {
  return String(day).padStart(2, "0");
}

export function describeBillsDistance(days: number) {
  if (days <= 0) return "hoje";
  return days === 1 ? "amanhã" : `em ${days} dias`;
}
