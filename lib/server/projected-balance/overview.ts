import type { AppDb } from "@/lib/db";
import {
transactions
} from "@/lib/db/schema";
import type {
ProjectedBalanceAccountRow,
ProjectedBalanceRequest,
ProjectedBalanceResult
} from "@/lib/interfaces/projected-balance-server";
import type { ProjectionEvent } from "@/lib/interfaces/projected-balance";
import {
calculateDailyProjection,
isSettledEvent
} from "@/lib/projected-balance";
import { and,eq,gte,inArray,isNull } from "drizzle-orm";
import { readProjectionBalances,resolveProjectionAccounts } from "./accounts";
import { listCreditCardEvents } from "./card-invoices";
import { listTransferEvents } from "./commitments";
import { addDays,endOfMonth,resolveDb,validateDateRange } from "./filters";
import { listRecurringEvents } from "./recurring";
import { listTransactionEvents } from "./transactions";

export async function findNextTransactionIncomeDate(
  db: AppDb,
  startDate: string,
  selectedAccounts: ProjectedBalanceAccountRow[]
) {
  const ids = selectedAccounts.map((account) => account.id);

  if (!ids.length) {
    return null;
  }

  const row = await db.query.transactions.findFirst({
    where: and(
      inArray(transactions.accountId, ids),
      eq(transactions.type, "income"),
      isNull(transactions.refundCategoryId),
      inArray(transactions.status, ["pending", "posted"]),
      gte(transactions.transactionDate, startDate)
    ),
    orderBy: (table, { asc }) => [asc(table.transactionDate)],
  });

  return row?.transactionDate ?? null;
}

export async function findNextRecurringIncomeDate(
  db: AppDb,
  startDate: string,
  selectedAccounts: ProjectedBalanceAccountRow[],
  today = startDate
) {
  const ids = selectedAccounts.map((account) => account.id);

  if (!ids.length) {
    return null;
  }

  const searchEndDate = addDays(startDate, 365);
  const recurringEvents = await listRecurringEvents(
    db,
    startDate,
    searchEndDate,
    selectedAccounts,
    { today }
  );

  return (
    recurringEvents
      .filter((event) => event.type === "income")
      .sort((left, right) => left.date.localeCompare(right.date))[0]?.date ?? null
  );
}

export async function resolveEndDate(
  db: AppDb,
  request: ProjectedBalanceRequest,
  selectedAccounts: ProjectedBalanceAccountRow[]
) {
  if (request.endDate) {
    return request.endDate;
  }

  const [transactionIncomeDate, recurringIncomeDate] = await Promise.all([
    findNextTransactionIncomeDate(db, request.startDate, selectedAccounts),
    findNextRecurringIncomeDate(db, request.startDate, selectedAccounts, request.today),
  ]);
  const candidates = [transactionIncomeDate, recurringIncomeDate].filter(
    (date): date is string => Boolean(date)
  );

  return candidates.sort()[0] ?? endOfMonth(request.startDate);
}

/** Everything expected in the period, plus what was left out by the investments filter. */
async function listProjectionEvents(
  db: AppDb,
  request: ProjectedBalanceRequest,
  period: { startDate: string; endDate: string; today: string },
  selected: { accounts: ProjectedBalanceAccountRow[]; creditAccounts: ProjectedBalanceAccountRow[] }
) {
  const { startDate, endDate, today } = period;
  const [transactionEvents, recurringEvents, transferEvents, creditCardEvents] = await Promise.all([
    listTransactionEvents(db, startDate, endDate, selected.accounts, today),
    listRecurringEvents(db, startDate, endDate, selected.accounts, { today }),
    listTransferEvents(db, startDate, endDate, selected.accounts),
    request.includeCreditCard
      ? listCreditCardEvents(db, startDate, endDate, selected.creditAccounts)
      : Promise.resolve([]),
  ]);
  // Money that already moved is a fact whatever the filters say; they only choose which plans to consider.
  const isExcluded = (event: ProjectionEvent) =>
    !isSettledEvent(event, today) &&
    ((event.type === "investment" && !request.includeInvestments) ||
      (event.type === "transfer" && !request.includeTransfers));
  const events = [...transactionEvents, ...recurringEvents, ...transferEvents, ...creditCardEvents];

  return {
    events: events.filter((event) => !isExcluded(event)),
    excludedInvestmentCents: events
      .filter((event) => event.type === "investment" && isExcluded(event))
      .reduce((total, event) => total - event.netImpactCents, 0),
  };
}

export async function getProjectedBalance(
  request: ProjectedBalanceRequest,
  database?: AppDb
): Promise<ProjectedBalanceResult> {
  const db = await resolveDb(database);
  const { selectedAccounts, selectedCreditAccounts } = await resolveProjectionAccounts(
    db,
    request.accountIds,
    request.creditAccountIds,
    { includeSavings: request.includeSavings }
  );
  const { startDate, includeInvestments } = request;
  const today = request.today ?? startDate;
  const endDate = await resolveEndDate(db, request, selectedAccounts);

  validateDateRange(startDate, endDate, request.period);

  const [{ balanceSource, ...balances }, { events, excludedInvestmentCents }] = await Promise.all([
    readProjectionBalances(db, { startDate, today, includeInvestments }, selectedAccounts),
    listProjectionEvents(
      db,
      request,
      { startDate, endDate, today },
      { accounts: selectedAccounts, creditAccounts: selectedCreditAccounts }
    ),
  ]);
  const projection = calculateDailyProjection({
    startDate,
    endDate,
    ...balances,
    minimumReserveCents: request.minimumReserveCents,
    events,
  });

  return {
    filters: {
      period: request.period,
      startDate,
      endDate,
      accountIds: selectedAccounts.map((account) => account.id),
      creditAccountIds: selectedCreditAccounts.map((account) => account.id),
      minimumReserveCents: request.minimumReserveCents,
      includeCreditCard: request.includeCreditCard,
      includeInvestments,
      includeSavings: request.includeSavings ?? false,
      includeTransfers: request.includeTransfers,
    },
    excludedInvestmentCents,
    balanceSource,
    ...projection,
  };
}
