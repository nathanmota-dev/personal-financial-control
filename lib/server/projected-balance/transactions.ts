import { isInvestmentType,signedAmountCents } from "@/lib/account-balance";
import type { AppDb } from "@/lib/db";
import {
transactions
} from "@/lib/db/schema";
import type { ProjectionEvent } from "@/lib/interfaces/projected-balance";
import type {
ProjectedBalanceAccountRow,
ProjectedBalanceTransactionRow
} from "@/lib/interfaces/projected-balance-server";
import { readLinkedTemplateIds } from "@/lib/server/recurring/open-occurrences";
import { and,eq,gte,inArray,lte,or } from "drizzle-orm";

export function mapTransactionToEvent(
  transaction: ProjectedBalanceTransactionRow
): ProjectionEvent | null {
  if (transaction.account?.type === "credit") {
    return null;
  }

  const isInvestment = isInvestmentType(transaction.type);

  return {
    id: transaction.id,
    source: isInvestment ? "investment" : "transaction",
    type: isInvestment ? "investment" : transaction.type === "income" ? "income" : "expense",
    description: transaction.description,
    amountCents: transaction.amountCents,
    netImpactCents: signedAmountCents(transaction.type, transaction.amountCents),
    date: transaction.transactionDate,
    accountId: transaction.accountId,
    ...(transaction.categoryId ? { categoryId: transaction.categoryId } : {}),
    metadata: {
      status: transaction.status,
      ...(isInvestment ? { direction: transaction.type === "investment_withdrawal" ? "withdrawal" : "contribution" } : {}),
      ...(transaction.recurringTemplateId ? { templateId: transaction.recurringTemplateId } : {}),
      competenceMonth: transaction.competenceMonth,
      accountName: transaction.account?.name ?? null,
      categoryName: transaction.category?.name ?? null,
    },
  };
}

/**
 * Entries of the period. One the bank still shows as pending from an earlier day is not in the balance yet and will leave it
 * at any moment, so it counts today.
 */
export async function listTransactionEvents(
  db: AppDb,
  startDate: string,
  endDate: string,
  selectedAccounts: ProjectedBalanceAccountRow[],
  today: string
) {
  const ids = selectedAccounts.map((account) => account.id);

  if (!ids.length) {
    return [];
  }

  const isWaitingAtBank = (row: ProjectedBalanceTransactionRow) =>
    row.status === "pending" && row.transactionDate < today && row.importFingerprint?.startsWith("pluggy:");
  const rows: ProjectedBalanceTransactionRow[] = await db.query.transactions.findMany({
    where: and(
      inArray(transactions.accountId, ids),
      inArray(transactions.status, ["pending", "posted"]),
      or(gte(transactions.transactionDate, startDate), eq(transactions.status, "pending")),
      lte(transactions.transactionDate, endDate)
    ),
    with: {
      account: true,
      category: true,
    },
  });

  // A pending entry linked to a recurring rule is that bill, whoever created it.
  const linked = await readLinkedTemplateIds(db, rows.filter((row) => row.status === "pending").map((row) => row.id));

  return rows
    .map((row) => (linked.has(row.id) ? { ...row, recurringTemplateId: linked.get(row.id)! } : row))
    .map((row) => (isWaitingAtBank(row) ? { ...row, transactionDate: today } : row))
    .filter((row) => row.transactionDate >= startDate && row.transactionDate <= endDate)
    .map((row) => mapTransactionToEvent(row))
    .filter((event): event is ProjectionEvent => Boolean(event));
}

export { recurringOccurrences as listExistingRecurringOccurrences } from "@/lib/server/recurring-occurrences";
