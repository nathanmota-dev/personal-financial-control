import type { AppDb } from "@/lib/db";
import {
transfers
} from "@/lib/db/schema";
import type { ProjectionEvent } from "@/lib/interfaces/projected-balance";
import type {
ProjectedBalanceAccountRow,
ProjectedBalanceTransferRow
} from "@/lib/interfaces/projected-balance-server";
import { and,gte,inArray,lte,or } from "drizzle-orm";
import { accountIdSet } from "./accounts";

export async function listTransferEvents(
  db: AppDb,
  startDate: string,
  endDate: string,
  selectedAccounts: ProjectedBalanceAccountRow[]
) {
  const ids = selectedAccounts.map((account) => account.id);

  if (!ids.length) {
    return [];
  }

  const selectedAccountIds = accountIdSet(selectedAccounts);
  const rows = await db.query.transfers.findMany({
    where: and(
      or(inArray(transfers.fromAccountId, ids), inArray(transfers.toAccountId, ids)),
      gte(transfers.transferDate, startDate),
      lte(transfers.transferDate, endDate)
    ),
    with: {
      fromAccount: true,
      toAccount: true,
    },
  });
  const events: ProjectionEvent[] = [];

  for (const transfer of rows as ProjectedBalanceTransferRow[]) {
    const fromIncluded = selectedAccountIds.has(transfer.fromAccountId);
    const toIncluded = selectedAccountIds.has(transfer.toAccountId);

    if (fromIncluded === toIncluded) {
      continue;
    }

    const isIncoming = toIncluded;

    events.push({
      id: transfer.id,
      source: "transfer",
      type: "transfer",
      description: transfer.description,
      amountCents: transfer.amountCents,
      netImpactCents: isIncoming ? transfer.amountCents : -transfer.amountCents,
      date: transfer.transferDate,
      accountId: isIncoming ? transfer.toAccountId : transfer.fromAccountId,
      metadata: {
        fromAccountId: transfer.fromAccountId,
        toAccountId: transfer.toAccountId,
        fromAccountName: transfer.fromAccount?.name ?? null,
        toAccountName: transfer.toAccount?.name ?? null,
        competenceMonth: transfer.competenceMonth,
      },
    });
  }

  return events;
}
