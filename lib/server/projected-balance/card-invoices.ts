import type { AppDb } from "@/lib/db";
import { creditCardBills } from "@/lib/db/schema";
import type { ProjectionEvent } from "@/lib/interfaces/projected-balance";
import type {
  ProjectedBalanceAccountRow,
  ProjectedBalanceCardBillRow,
  ProjectedInvoice,
} from "@/lib/interfaces/projected-balance-server";
import { listCreditCardExpenseEntries } from "@/lib/server/credit-card";
import { buildDateInMonth } from "@/lib/utils/finance-month";
import { inArray } from "drizzle-orm";
import { addMonths, endOfMonth, listMonths } from "./filters";

const invoiceKey = (accountId: string, month: string) => `${accountId}:${month}`;

/**
 * What still has to leave the bank for this bill. A settlement counts when the projection sees its transaction:
 * posted ones are in the initial balance or in the events, pending ones only from `startDate` onwards.
 * A paid bill without recorded payments is taken as settled.
 */
function outstandingCents(bill: ProjectedBalanceCardBillRow, startDate: string) {
  const settlements = bill.payments.filter((payment) => payment.kind === "settlement");
  const seen = settlements.filter(
    ({ transaction }) =>
      transaction.status === "posted" ||
      (transaction.status === "pending" && transaction.transactionDate >= startDate)
  );
  const total = (payments: typeof settlements) =>
    payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  const unpaid =
    bill.status === "paid"
      ? total(settlements) - total(seen)
      : bill.statementTotalCents - total(seen);

  return Math.min(Math.max(unpaid, 0), bill.statementTotalCents);
}

async function estimateInvoices(
  db: AppDb,
  startDate: string,
  endDate: string,
  creditAccountsById: ReadonlyMap<string, ProjectedBalanceAccountRow>,
  billedKeys: ReadonlySet<string>
) {
  const invoices: ProjectedInvoice[] = [];

  for (const month of listMonths(startDate, endDate)) {
    const totals = new Map<string, { amountCents: number; entryCount: number }>();

    for (const entry of await listCreditCardExpenseEntries(month, db)) {
      const accountId = entry.account?.id;

      if (accountId && creditAccountsById.has(accountId) && !billedKeys.has(invoiceKey(accountId, month))) {
        const current = totals.get(accountId) ?? { amountCents: 0, entryCount: 0 };
        current.amountCents += entry.amountCents;
        current.entryCount += 1;
        totals.set(accountId, current);
      }
    }

    for (const [accountId, total] of totals) {
      const dueDate = buildDateInMonth(month, creditAccountsById.get(accountId)!.creditDueDay);
      invoices.push({ accountId, month, dueDate, ...total });
    }
  }

  return invoices;
}

/**
 * Card invoices due in the period: the stored bill when there is one, otherwise an estimate from the purchases.
 *
 * By default an invoice is worth what is still unpaid, because its payments already are in the balance.
 * With `fullCost` it is worth everything the bill costs, paid or not, for a budget that leaves bill payments out.
 */
export async function listCreditCardEvents(
  db: AppDb,
  startDate: string,
  endDate: string,
  selectedCreditAccounts: ProjectedBalanceAccountRow[],
  options: { fullCost?: boolean } = {}
): Promise<ProjectionEvent[]> {
  if (!selectedCreditAccounts.length) {
    return [];
  }

  const creditAccountsById = new Map(selectedCreditAccounts.map((account) => [account.id, account]));
  // Read without a date filter: a bill can be due in a month other than its invoice month.
  const bills: ProjectedBalanceCardBillRow[] = await db.query.creditCardBills.findMany({
    where: inArray(creditCardBills.accountId, [...creditAccountsById.keys()]),
    with: { payments: { with: { transaction: true } } },
  });
  const billedKeys = new Set(bills.map((bill) => invoiceKey(bill.accountId, bill.invoiceMonth)));
  const invoices: ProjectedInvoice[] = [
    ...bills.map((bill) => ({
      accountId: bill.accountId,
      month: bill.invoiceMonth,
      dueDate: bill.dueDate,
      amountCents: options.fullCost
        ? bill.statementTotalCents + bill.preStatementPaymentsCents
        : outstandingCents(bill, startDate),
    })),
    ...(await estimateInvoices(db, startDate, endDate, creditAccountsById, billedKeys)),
  ];

  // A card credit reduces the next invoice and never enters the bank account.
  return invoices
    .filter((invoice) => invoice.amountCents > 0 && invoice.dueDate >= startDate && invoice.dueDate <= endDate)
    .map(({ accountId, month, dueDate, amountCents, entryCount }) => {
      const { name } = creditAccountsById.get(accountId)!;

      return {
        id: `credit-card:${invoiceKey(accountId, month)}`,
        source: "credit_card",
        type: "credit_card",
        description: `Fatura ${name} ${month}`,
        amountCents,
        netImpactCents: -amountCents,
        date: dueDate,
        accountId,
        metadata: {
          accountName: name,
          invoiceMonth: month,
          dueDay: Number(dueDate.slice(8)),
          ...(entryCount === undefined ? {} : { entryCount }),
        },
      };
    });
}

/** What is still unpaid of the invoices of one month, whatever their due date. A bill can be due in the following months. */
export async function listOpenInvoices(db: AppDb, invoiceMonth: string, creditAccounts: ProjectedBalanceAccountRow[]) {
  const startDate = `${invoiceMonth}-01`;
  const events = await listCreditCardEvents(db, startDate, endOfMonth(`${addMonths(invoiceMonth, 2)}-01`), creditAccounts);
  return events.filter((event) => event.metadata?.invoiceMonth === invoiceMonth);
}
