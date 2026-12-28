/** `balance`: subtracted from the forecast. `card`: already inside the invoice. `other`: paid from an account outside the forecast. */
export type DashboardBillSource = "balance" | "card" | "other";

export type DashboardBill = {
  id: string;
  description: string;
  amountCents: number;
  /** ISO date (yyyy-mm-dd) of the due day inside the current month. */
  dueDate: string;
  source: DashboardBillSource;
};

export type DashboardBillDay = {
  dueDate: string;
  day: number;
  bills: DashboardBill[];
};

export type DashboardBillsData = {
  today: string;
  /** Days left in the month after today. */
  daysLeft: number;
  /** Recurring expenses of the month already paid, out of `totalCount`. */
  paidCount: number;
  totalCount: number;
  /** Unpaid bills due from today to the end of the month. */
  bills: DashboardBill[];
};

export type DashboardBillsProps = { data: DashboardBillsData };

export type DashboardBillsDayTabsProps = {
  days: DashboardBillDay[];
  selected: string;
  onSelect: (dueDate: string) => void;
};

export type DashboardBillsListProps = {
  bills: DashboardBill[];
  disabled?: boolean;
  onPay: (bill: DashboardBill) => void;
};

export type DashboardBillTemplate = {
  id: string;
  description: string;
  amountCents: number;
  dayOfMonth: number;
  startMonth: string;
  endMonth?: string | null;
  source?: DashboardBillSource;
};

export type BuildDashboardBillsInput = {
  today: string;
  templates: DashboardBillTemplate[];
  /** Template ids already paid in the month of `today`: a posted or card entry, or the user's own mark. */
  paidTemplateIds: Set<string>;
  /** Entries still pending, whose amount and date replace the ones of the rule. */
  pendingEntries?: ReadonlyMap<string, { amountCents: number; date: string }>;
};
